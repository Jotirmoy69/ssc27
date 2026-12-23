import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const DOUBLE_TAP_SCALE = 2.5;
const SWIPE_DISTANCE = 60;

type View = { scale: number; x: number; y: number };
const RESET: View = { scale: 1, x: 0, y: 0 };

type PhotoStageProps = {
  src: string;
  alt: string;
  /** 1-based position shown in the counter. */
  position: number;
  total: number;
  /** Used to build the downloaded file name. */
  fileLabel: string;
  /** Deep link to this photo; falls back to the raw image URL. */
  shareUrl?: string;
  playing: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
};

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

type DownloadFormat = 'jpeg' | 'png';

const UPSCALE = 2;
const MAX_SIDE = 8192;
const MAX_PIXELS = 16_000_000; // iOS Safari canvas limit

/** Re-encode as JPEG/PNG at up to 2× size (smoothed — no new detail is invented). */
async function downloadImage(url: string, label: string, format: DownloadFormat): Promise<void> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('fetch failed');
    const bitmap = await createImageBitmap(await response.blob());

    let scale = UPSCALE;
    scale = Math.min(scale, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    scale = Math.min(scale, Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)));
    scale = Math.max(scale, 1);

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    if (format === 'jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, `image/${format}`, 0.95),
    );
    if (!blob) throw new Error('encode failed');

    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = `${label}.${format === 'jpeg' ? 'jpg' : 'png'}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 2000);
  } catch {
    // Cross-origin without CORS or canvas unavailable: open the original instead.
    window.open(url, '_blank', 'noopener');
  }
}

export function PhotoStage({
  src,
  alt,
  position,
  total,
  fileLabel,
  shareUrl,
  playing,
  onPrev,
  onNext,
  onTogglePlay,
}: PhotoStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [view, setViewState] = useState<View>(RESET);
  const viewRef = useRef<View>(RESET);
  const [interacting, setInteracting] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; scale: number } | null>(null);
  const drag = useRef<{ startX: number; startY: number; originX: number; originY: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);
  const noticeTimer = useRef<number | undefined>(undefined);

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
  }, []);

  const clamp = useCallback((next: View): View => {
    const rect = stageRef.current?.getBoundingClientRect();
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next.scale));
    if (!rect || scale === 1) return { scale, x: 0, y: 0 };
    const maxX = (rect.width * (scale - 1)) / 2;
    const maxY = (rect.height * (scale - 1)) / 2;
    return {
      scale,
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }, []);

  /** Zoom keeping the point under (clientX, clientY) fixed. Defaults to centre. */
  const zoomTo = useCallback(
    (nextScale: number, clientX?: number, clientY?: number) => {
      const rect = stageRef.current?.getBoundingClientRect();
      const current = viewRef.current;
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
      if (!rect) return;
      const cx = clientX === undefined ? 0 : clientX - (rect.left + rect.width / 2);
      const cy = clientY === undefined ? 0 : clientY - (rect.top + rect.height / 2);
      const ratio = scale / current.scale;
      setView(clamp({ scale, x: cx - (cx - current.x) * ratio, y: cy - (cy - current.y) * ratio }));
    },
    [clamp, setView],
  );

  const flash = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 1800);
  }, []);

  useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

  // New photo → start from a clean view.
  useEffect(() => {
    setView(RESET);
    setLoaded(false);
    setMenuOpen(false);
    pointers.current.clear();
    pinch.current = null;
    drag.current = null;
  }, [src, setView]);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setInteracting(false);
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0018));
      zoomTo(viewRef.current.scale * factor, event.clientX, event.clientY);
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [zoomTo]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest?.('.photo-stage__download')) setMenuOpen(false);
    };
    window.addEventListener('pointerdown', close, true);
    return () => window.removeEventListener('pointerdown', close, true);
  }, [menuOpen]);

  const download = async (format: DownloadFormat) => {
    setMenuOpen(false);
    setBusy(true);
    flash('Preparing download…');
    await downloadImage(src, fileLabel, format);
    setBusy(false);
  };

  // Keyboard: ← → navigate, + − 0 zoom, F fullscreen, Space slideshow.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          onPrev();
          break;
        case 'ArrowRight':
          event.preventDefault();
          onNext();
          break;
        case '+':
        case '=':
          setInteracting(false);
          zoomTo(viewRef.current.scale * 1.4);
          break;
        case '-':
        case '_':
          setInteracting(false);
          zoomTo(viewRef.current.scale / 1.4);
          break;
        case '0':
          setInteracting(false);
          setView(RESET);
          break;
        case 'f':
        case 'F':
          void toggleFullscreen();
          break;
        case ' ':
          event.preventDefault();
          onTogglePlay();
          break;
        default:
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPrev, onNext, onTogglePlay, zoomTo, setView]);

  const toggleFullscreen = async () => {
    const stage = stageRef.current;
    if (!stage || !document.fullscreenEnabled) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      flash('Fullscreen not available');
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setInteracting(true);

    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: viewRef.current.scale };
      drag.current = null;
    } else {
      drag.current = {
        startX: event.clientX,
        startY: event.clientY,
        originX: viewRef.current.x,
        originY: viewRef.current.y,
        moved: false,
      };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      zoomTo(pinch.current.scale * (distance / pinch.current.distance), (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }

    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (Math.hypot(dx, dy) > 6) state.moved = true;
    if (viewRef.current.scale > 1) {
      setView(clamp({ ...viewRef.current, x: state.originX + dx, y: state.originY + dy }));
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size > 0) return;

    setInteracting(false);
    drag.current = null;
    if (!state) return;

    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;

    // Swipe to change photo (only when not zoomed in).
    if (viewRef.current.scale === 1 && Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) onNext();
      else onPrev();
      return;
    }

    // Double tap / double click toggles zoom.
    if (!state.moved) {
      const now = Date.now();
      if (now - lastTap.current < 300) {
        lastTap.current = 0;
        if (viewRef.current.scale > 1) setView(RESET);
        else zoomTo(DOUBLE_TAP_SCALE, event.clientX, event.clientY);
      } else {
        lastTap.current = now;
      }
    }
  };

  const onPointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    pinch.current = null;
    drag.current = null;
    setInteracting(false);
  };

  const share = async () => {
    const url = shareUrl ?? new URL(src, window.location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: alt, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      flash('Link copied');
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') flash('Could not share');
    }
  };

  const swallow = (event: React.PointerEvent) => event.stopPropagation();
  const zoomed = view.scale > 1;
  const multiple = total > 1;
  const percent = Math.round(view.scale * 100);

  return (
    <div
      ref={stageRef}
      className={`photo-preview__image photo-stage${zoomed ? ' is-zoomed' : ''}${fullscreen ? ' is-fullscreen' : ''}`}
      data-lenis-prevent
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <img className="photo-preview__image-blur" src={src} alt="" aria-hidden="true" draggable={false} />

      <div
        className="photo-stage__zoom"
        style={{
          transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
          transition: interacting ? 'none' : 'transform 0.18s ease-out',
        }}
      >
        <img
          key={src}
          className={`photo-preview__image-full photo-stage__img${loaded ? ' is-loaded' : ''}`}
          src={src}
          alt={alt}
          draggable={false}
          onLoad={() => setLoaded(true)}
        />
      </div>

      {!loaded ? <span className="photo-stage__spinner" aria-hidden="true" /> : null}

      <span className="photo-stage__counter" aria-live="polite">
        {position} / {total}
      </span>

      {multiple ? (
        <>
          <button type="button" className="photo-stage__nav photo-stage__nav--prev" aria-label="Previous photo" onPointerDown={swallow} onClick={onPrev}>
            <Icon><path d="M14.5 5 8 12l6.5 7" /></Icon>
          </button>
          <button type="button" className="photo-stage__nav photo-stage__nav--next" aria-label="Next photo" onPointerDown={swallow} onClick={onNext}>
            <Icon><path d="M9.5 5 16 12l-6.5 7" /></Icon>
          </button>
        </>
      ) : null}

      {notice ? <span className="photo-stage__notice" role="status">{notice}</span> : null}

      <div className="photo-stage__toolbar" onPointerDown={swallow} role="toolbar" aria-label="Photo tools">
        <button type="button" aria-label="Zoom out" title="Zoom out (−)" disabled={view.scale <= MIN_SCALE} onClick={() => { setInteracting(false); zoomTo(view.scale / 1.5); }}>
          <Icon><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2M8.5 11h5" /></Icon>
        </button>
        <button type="button" className="photo-stage__zoom-level" aria-label="Reset zoom" title="Reset zoom (0)" disabled={!zoomed} onClick={() => { setInteracting(false); setView(RESET); }}>
          {percent}%
        </button>
        <button type="button" aria-label="Zoom in" title="Zoom in (+)" disabled={view.scale >= MAX_SCALE} onClick={() => { setInteracting(false); zoomTo(view.scale * 1.5); }}>
          <Icon><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2M8.5 11h5M11 8.5v5" /></Icon>
        </button>

        <span className="photo-stage__divider" aria-hidden="true" />

        {multiple ? (
          <button type="button" aria-label={playing ? 'Pause slideshow' : 'Play slideshow'} title="Slideshow (space)" aria-pressed={playing} className={playing ? 'is-active' : ''} onClick={onTogglePlay}>
            {playing ? (
              <Icon><path d="M9 6v12M15 6v12" /></Icon>
            ) : (
              <Icon><path d="M8 5.5v13l10.5-6.5z" /></Icon>
            )}
          </button>
        ) : null}
        {typeof document !== 'undefined' && document.fullscreenEnabled ? (
          <button type="button" aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} title="Fullscreen (F)" onClick={() => void toggleFullscreen()}>
            {fullscreen ? (
              <Icon><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></Icon>
            ) : (
              <Icon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Icon>
            )}
          </button>
        ) : null}
        <div className="photo-stage__download">
          <button type="button" aria-label="Download photo" aria-haspopup="menu" aria-expanded={menuOpen} title="Download" disabled={busy} className={menuOpen ? 'is-active' : ''} onClick={() => setMenuOpen((open) => !open)}>
            <Icon><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14" /></Icon>
          </button>
          {menuOpen ? (
            <div className="photo-stage__menu" role="menu">
              <button type="button" role="menuitem" onClick={() => void download('jpeg')}>
                JPEG <small>2× upscaled</small>
              </button>
              <button type="button" role="menuitem" onClick={() => void download('png')}>
                PNG <small>2× upscaled</small>
              </button>
            </div>
          ) : null}
        </div>
        <button type="button" aria-label="Share photo" title="Share / copy link" onClick={() => void share()}>
          <Icon><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></Icon>
        </button>
      </div>
    </div>
  );
}
