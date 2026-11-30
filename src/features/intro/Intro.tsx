import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';

const IntroScene = lazy(() => import('./IntroScene'));
const HERO_SRC = '/intro/evidence-field.webp';

export const INTRO_KEY = 'innocentra.introEnabled';

/**
 * Plays on EVERY launch of the app (each full page load), never on in-app navigation.
 * Skipped only when the OS asks for reduced motion, when the reviewer turned the intro or
 * visual effects off in Settings, or with ?nointro.
 */
export function shouldPlayIntro(): boolean {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (new URLSearchParams(location.search).has('nointro')) return false;
  try {
    if (localStorage.getItem(INTRO_KEY) === '0') return false;
    if (localStorage.getItem('innocentra.reduceFx') === '1') return false;
  } catch {
    /* storage unavailable: play */
  }
  return true;
}

/** Skippable launch sequence (Esc / Enter / button). */
export function Intro({ onFinish }: { onFinish: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const finish = useCallback(() => {
    setLeaving(true);
    setTimeout(onFinish, 380);
  }, [onFinish]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && finish();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [finish]);
  return (
    <motion.div className="fixed inset-0 z-[100] bg-[#03070d]" animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.38 }} role="dialog" aria-label="INNOCENTRA intro">
      <link rel="preload" as="image" href={HERO_SRC} />
      <Suspense fallback={null}>
        <IntroScene onDone={finish} />
      </Suspense>
      <button autoFocus className="btn absolute bottom-8 right-8 z-10" onClick={finish} data-testid="skip-intro">
        Skip intro <span className="mono text-[10px] text-[var(--muted)]">Esc</span>
      </button>
    </motion.div>
  );
}
