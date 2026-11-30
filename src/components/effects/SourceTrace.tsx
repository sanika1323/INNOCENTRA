import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useInvestigation } from '@/store/investigation.store';

/**
 * Draws a light trail from the citation chip the reviewer clicked to the highlighted passage.
 * Positions are re-measured with ResizeObserver and on scroll so it stays aligned as panels move.
 * Only drawn when BOTH endpoints exist (i.e. the source was actually located).
 */
export function SourceTrace({ container }: { container: React.RefObject<HTMLElement | null> }) {
  const fromId = useInvestigation((s) => s.traceFromId);
  const state = useInvestigation((s) => s.traceState);
  const setState = useInvestigation((s) => s.setTraceState);
  const [d, setD] = useState<string | null>(null);
  const raf = useRef(0);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root || !fromId || state === 'idle') {
      setD(null);
      return;
    }
    const measure = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(() => {
        const a = document.getElementById(fromId);
        const b = root.querySelector('[data-trace-target="1"]');
        if (!a || !b) return setD(null);
        const r = root.getBoundingClientRect();
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        if (ra.width === 0 || rb.width === 0) return setD(null);
        const x1 = ra.left - r.left;
        const y1 = ra.top + ra.height / 2 - r.top;
        const x2 = rb.right - r.left + 4;
        const y2 = rb.top + Math.min(rb.height, 22) / 2 - r.top;
        const mx = (x1 + x2) / 2;
        setD(`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`);
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    root.addEventListener('scroll', measure, true);
    window.addEventListener('resize', measure);
    const t = setInterval(measure, 400); // follows smooth-scrolls and panel animations
    return () => {
      ro.disconnect();
      root.removeEventListener('scroll', measure, true);
      window.removeEventListener('resize', measure);
      clearInterval(t);
      cancelAnimationFrame(raf.current);
    };
  }, [container, fromId, state]);

  useEffect(() => {
    if (state !== 'animating') return;
    const t = setTimeout(() => setState('settled'), 1400);
    return () => clearTimeout(t);
  }, [state, setState]);

  if (!d) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="trace-g" x1="0" x2="1">
          <stop offset="0" stopColor="#A78BFA" />
          <stop offset="1" stopColor="#58D8FF" />
        </linearGradient>
      </defs>
      <path d={d} stroke="url(#trace-g)" strokeWidth={6} fill="none" opacity={0.12} />
      <path d={d} className={state === 'animating' ? 'trace-path' : ''} stroke="url(#trace-g)" strokeWidth={1.6} fill="none" opacity={state === 'animating' ? 1 : 0.55} />
    </svg>
  );
}
