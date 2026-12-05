import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { AnimatePresence } from 'motion/react';
import RollingText from '@/components/ui/smoothui/rolling-text';
import { SquiCircleFilterStatic } from '@/components/ui/skiper-ui/skiper63';
import PagePreloader from '@/components/ui/smoothui/page-preloader';
import { AuthChip } from './auth/auth-chip';
import { AuthProvider } from './auth/auth-context';
import { preloadSchoolMemories } from './api/preload-school-memories';
import { Projects } from './projects';

const INTRO_LINES = ['Built by ROBO GANG', 'For SSC 27', 'AKA Somuttoron 27'];
const LINE_MS = 1500;
const MIN_HOLD_MS = INTRO_LINES.length * LINE_MS;

function PreloaderIntro({ visible }: { visible: boolean }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index >= INTRO_LINES.length - 1) return;
    const t = setTimeout(() => setIndex((i) => i + 1), LINE_MS);
    return () => clearTimeout(t);
  }, [index]);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[501] flex items-end justify-end"
      style={{ padding: '24px' }}
    >
      <AnimatePresence mode="wait">
        {visible && (
          <RollingText
            key={index}
            className="justify-end text-right text-2xl font-medium tracking-tight text-white sm:text-4xl"
            text={INTRO_LINES[index]}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export function App() {
  const [preloading, setPreloading] = useState(true);

  useEffect(() => {
    let alive = true;

    Promise.all([
      preloadSchoolMemories().catch(() => [] as string[]),
      new Promise<void>((resolve) => setTimeout(resolve, MIN_HOLD_MS)),
    ]).finally(() => {
      if (alive) setPreloading(false);
    });

    return () => {
      alive = false;
    };
  }, []);

  return (
    <AuthProvider>
      <div className="relative h-full w-full">
        <SquiCircleFilterStatic />
        <PagePreloader
          variant="stairs"
          background="bg-black"
          active={preloading}
          columns={6}
          startCovered
        />
        <PreloaderIntro visible={preloading} />
        <AuthChip />
        <Projects />
        <Analytics />
      </div>
    </AuthProvider>
  );
}
