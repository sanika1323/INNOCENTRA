import type { SVGProps } from 'react';

const P: Record<string, string> = {
  docket: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0-5v5m0 8v5M3 12h5m8 0h5',
  desk: 'M4 4h10l6 6v10H4zM14 4v6h6M8 14h8M8 17h5',
  chrono: 'M3 12h18M7 12V8m5 4v6m5-6V7M7 8a1 1 0 1 0 0-.01M12 18a1 1 0 1 0 0-.01M17 7a1 1 0 1 0 0-.01',
  board: 'M5 6a2 2 0 1 0 0-.01M19 6a2 2 0 1 0 0-.01M12 18a2 2 0 1 0 0-.01M5 6l7 12M19 6l-7 12M5 6h14',
  review: 'M9 12l2 2 4-4M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z',
  report: 'M6 3h9l4 4v14H6zM9 9h6M9 13h6M9 17h4',
  home: 'M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5h4v5',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.5 5.5-2 5-5 2 2-5z',
  chart: 'M4 19h16M6 16l4-5 3 3 5-7M18 7h-3M18 7v3',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.3-4.3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zm4 4h4',
  upload: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4',
  close: 'M6 6l12 12M18 6 6 18',
  chip: 'M7 7h10v10H7zM4 10h3M4 14h3M17 10h3M17 14h3M10 4v3M14 4v3M10 17v3M14 17v3',
  cloud: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  play: 'M8 5v14l11-7z',
  doc: 'M6 3h9l4 4v14H6z',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11Zm0-9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  wave: 'M3 12h2l2-5 3 10 3-14 3 12 2-6 3 3',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  ghost: 'M6 20V10a6 6 0 1 1 12 0v10l-2-2-2 2-2-2-2 2-2-2z',
  question: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01',
  split: 'M4 5h7v14H4zM13 5h7v14h-7z',
  car: 'M4 16V12l2-5h12l2 5v4M4 16h16M7 19a1.5 1.5 0 1 0 0-.01M17 19a1.5 1.5 0 1 0 0-.01',
  check: 'M5 12l5 5L20 7',
  x: 'M6 6l12 12M18 6 6 18',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  undo: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  expand: 'M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  reset: 'M4 4v6h6M20 20v-6h-6M5 15a8 8 0 0 0 14 2M19 9A8 8 0 0 0 5 7',
  sparkle: 'M12 3v4m0 10v4M3 12h4m10 0h4M6 6l2.5 2.5m7 7L18 18M6 18l2.5-2.5m7-7L18 6',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm8 3-2 1 .5 2.5-2 2L14 17l-1 2h-2l-1-2-2.5.5-2-2L6 13l-2-1 2-1-.5-2.5 2-2L10 7l1-2h2l1 2 2.5-.5 2 2L18 11z',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  download: 'M12 4v12m0 0-5-5m5 5 5-5M4 20h16',
  print: 'M7 9V4h10v5M6 17H4v-6h16v6h-2M7 14h10v6H7z',
  shield: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
};

export function Icon({ name, size = 18, ...rest }: { name: keyof typeof P | string; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d={P[name] ?? P.doc} />
    </svg>
  );
}
