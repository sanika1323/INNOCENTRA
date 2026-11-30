import { useId, useMemo } from 'react';
import type { PosterTheme } from '@/core/types';

/** Deterministic pseudo-random from a string seed. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

/**
 * Procedural cinematic key art for case cards (SVG, no photographs of real people).
 * Themes: park (night park + skyline), harbor (naval silhouettes on water), street (rain + storefront glow),
 * network (abstract evidence graph) for user-created cases.
 */
export function CasePoster({ theme = 'network', seed, className = '', animated = true }: { theme?: PosterTheme; seed: string; className?: string; animated?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const shapes = useMemo(() => {
    const rand = rng(seed);
    const stars = Array.from({ length: 40 }, () => ({ x: rand() * 400, y: rand() * 110, r: rand() * 0.9 + 0.2, o: rand() * 0.6 + 0.2 }));
    const skyline = Array.from({ length: 26 }, (_, i) => ({ x: i * 16 + rand() * 4, w: 10 + rand() * 9, h: 26 + rand() * 62 }));
    const windows = skyline.flatMap((b) => Array.from({ length: Math.floor(b.h / 9) }, (_, j) => ({ x: b.x + 2 + rand() * (b.w - 5), y: 150 - b.h + 4 + j * 8, on: rand() > 0.62 })));
    const trees = Array.from({ length: 14 }, (_, i) => ({ x: i * 31 + rand() * 12 - 8, s: 0.7 + rand() * 0.7 }));
    const rain = Array.from({ length: 70 }, () => ({ x: rand() * 420, y: rand() * 225, l: 6 + rand() * 12 }));
    const nodes = Array.from({ length: 16 }, () => ({ x: 30 + rand() * 340, y: 25 + rand() * 170, r: 2 + rand() * 4 }));
    return { stars, skyline, windows, trees, rain, nodes };
  }, [seed]);
  const g = (n: string) => `${n}-${uid}`;
  return (
    <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id={g('sky')} x1="0" y1="0" x2="0" y2="1">
          {theme === 'park' && (
            <>
              <stop offset="0" stopColor="#0a1030" />
              <stop offset=".55" stopColor="#1d1a4d" />
              <stop offset="1" stopColor="#3a2558" />
            </>
          )}
          {theme === 'harbor' && (
            <>
              <stop offset="0" stopColor="#030b1c" />
              <stop offset=".55" stopColor="#0a2a52" />
              <stop offset="1" stopColor="#0f4a7a" />
            </>
          )}
          {theme === 'street' && (
            <>
              <stop offset="0" stopColor="#090b16" />
              <stop offset=".6" stopColor="#141a33" />
              <stop offset="1" stopColor="#1b1530" />
            </>
          )}
          {theme === 'network' && (
            <>
              <stop offset="0" stopColor="#070b18" />
              <stop offset="1" stopColor="#122045" />
            </>
          )}
        </linearGradient>
        <radialGradient id={g('glow')} cx=".7" cy=".25" r=".5">
          <stop offset="0" stopColor={theme === 'street' ? '#ff4fd8' : theme === 'harbor' ? '#7fd6ff' : '#c9b8ff'} stopOpacity=".55" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d3866" />
          <stop offset="1" stopColor="#020814" />
        </linearGradient>
        <linearGradient id={g('beam')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#bfefff" stopOpacity=".5" />
          <stop offset="1" stopColor="#bfefff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={g('fade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#0b0b0f" stopOpacity=".95" />
        </linearGradient>
      </defs>
      <rect width="400" height="225" fill={`url(#${g('sky')})`} />
      <rect width="400" height="225" fill={`url(#${g('glow')})`} />
      {(theme === 'park' || theme === 'harbor') &&
        shapes.stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />)}

      {theme === 'park' && (
        <g>
          <circle cx="300" cy="48" r="16" fill="#efe9ff" opacity=".9" />
          <circle cx="300" cy="48" r="30" fill="#c9b8ff" opacity=".12" />
          {shapes.skyline.map((b, i) => (
            <rect key={i} x={b.x} y={150 - b.h} width={b.w} height={b.h} fill="#0b0d22" />
          ))}
          {shapes.windows.map((w, i) => w.on && <rect key={i} x={w.x} y={w.y} width="1.6" height="2.2" fill="#ffd98a" opacity=".75" />)}
          <rect y="146" width="400" height="80" fill="#05060f" />
          {shapes.trees.map((t, i) => (
            <g key={i} transform={`translate(${t.x} ${150 - 8 * t.s}) scale(${t.s})`} fill="#03040a">
              <ellipse cx="10" cy="-6" rx="20" ry="24" />
              <ellipse cx="-6" cy="4" rx="14" ry="16" />
              <rect x="7" y="10" width="4" height="22" />
            </g>
          ))}
          {[70, 190, 320].map((x) => (
            <g key={x}>
              <rect x={x} y="160" width="1.6" height="34" fill="#1a1d30" />
              <circle cx={x + 0.8} cy="160" r="2.4" fill="#ffe6a8" />
              <circle cx={x + 0.8} cy="160" r="14" fill="#ffe6a8" opacity=".12" className={animated ? 'poster-flicker' : ''} />
            </g>
          ))}
          <rect y="180" width="400" height="45" fill="#8ab8ff" opacity=".05" className={animated ? 'poster-fog' : ''} />
        </g>
      )}

      {theme === 'harbor' && (
        <g>
          <rect y="140" width="400" height="85" fill={`url(#${g('water')})`} />
          <polygon points="0,30 140,60 140,64 0,46" fill={`url(#${g('beam')})`} className={animated ? 'poster-sweep' : ''} />
          {/* cranes */}
          {[30, 352].map((x) => (
            <g key={x} stroke="#04101f" strokeWidth="3" fill="none">
              <path d={`M${x} 140 V70 H${x + 40}`} />
              <path d={`M${x} 82 L${x + 30} 70`} strokeWidth="1.5" />
            </g>
          ))}
          {/* naval ship silhouette */}
          <g fill="#030a16">
            <path d="M95 138 L330 138 L318 152 L112 152 Z" />
            <rect x="170" y="116" width="70" height="22" />
            <rect x="190" y="100" width="34" height="16" />
            <rect x="205" y="72" width="3" height="28" />
            <path d="M206 72 L230 86" stroke="#030a16" strokeWidth="1.5" />
            <rect x="250" y="126" width="40" height="12" />
            <rect x="130" y="128" width="30" height="10" />
          </g>
          {[180, 196, 214, 232, 262].map((x) => (
            <rect key={x} x={x} y="121" width="3" height="2" fill="#9fdcff" opacity=".8" />
          ))}
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={110 + i * 18} y={156 + (i % 3) * 7} width={10 + (i % 4) * 4} height="1.2" fill="#9fdcff" opacity=".25" className={animated ? 'poster-ripple' : ''} />
          ))}
        </g>
      )}

      {theme === 'street' && (
        <g>
          <rect x="40" y="70" width="320" height="100" fill="#0a0c18" />
          <rect x="95" y="92" width="210" height="58" fill="#1a2240" />
          <rect x="95" y="92" width="210" height="58" fill="#58d8ff" opacity=".08" />
          <rect x="120" y="78" width="160" height="10" rx="3" fill="#ff4fd8" opacity=".85" className={animated ? 'poster-flicker' : ''} />
          <rect x="120" y="78" width="160" height="10" rx="3" fill="#ff4fd8" opacity=".3" filter="blur(4px)" />
          <rect y="170" width="400" height="55" fill="#06070e" />
          <rect x="95" y="175" width="210" height="40" fill="#58d8ff" opacity=".07" />
          <rect x="120" y="176" width="160" height="4" fill="#ff4fd8" opacity=".2" />
          <g stroke="#a9c6ff" strokeWidth=".6" opacity=".35" className={animated ? 'poster-rain' : ''}>
            {shapes.rain.map((d, i) => (
              <line key={i} x1={d.x} y1={d.y} x2={d.x - 3} y2={d.y + d.l} />
            ))}
          </g>
        </g>
      )}

      {theme === 'network' && (
        <g>
          {shapes.nodes.map((a, i) =>
            shapes.nodes.slice(i + 1, i + 3).map((b, j) => <line key={`${i}-${j}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#58d8ff" strokeOpacity=".28" strokeWidth=".8" />),
          )}
          {shapes.nodes.map((n, i) => (
            <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={i % 3 ? '#58d8ff' : '#a78bfa'} opacity=".85" className={animated && i % 4 === 0 ? 'poster-pulse' : ''} />
          ))}
        </g>
      )}
      <rect width="400" height="225" fill={`url(#${g('fade')})`} />
    </svg>
  );
}
