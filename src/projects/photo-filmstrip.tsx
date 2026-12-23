import { useEffect, useRef } from 'react';
import type { PhotoEntry } from '../api/albums';

type PhotoFilmstripProps = {
  photos: PhotoEntry[];
  index: number;
  onSelect: (index: number) => void;
};

export function PhotoFilmstrip({ photos, index, onSelect }: PhotoFilmstripProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  // Keep the active thumbnail centred without scrolling any ancestor.
  useEffect(() => {
    const track = trackRef.current;
    const active = track?.children[index] as HTMLElement | undefined;
    if (!track || !active) return;
    track.scrollTo({
      left: active.offsetLeft - track.clientWidth / 2 + active.clientWidth / 2,
      behavior: 'smooth',
    });
  }, [index]);

  if (photos.length < 2) return null;

  return (
    <div ref={trackRef} className="photo-filmstrip" data-lenis-prevent role="listbox" aria-label="Photos in this album">
      {photos.map((photo, i) => (
        <button
          key={`${photo.url}-${i}`}
          type="button"
          role="option"
          aria-selected={i === index}
          aria-label={`Photo ${i + 1}`}
          className={`photo-filmstrip__thumb${i === index ? ' is-active' : ''}`}
          onClick={() => onSelect(i)}
        >
          <img src={photo.url} alt="" loading="lazy" draggable={false} />
        </button>
      ))}
    </div>
  );
}
