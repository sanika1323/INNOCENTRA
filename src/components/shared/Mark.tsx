/** INNOCENTRA mark. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="mk" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#58D8FF" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="15" fill="none" stroke="url(#mk)" strokeWidth="1.5" strokeDasharray="5 4" />
      <circle cx="20" cy="20" r="5" fill="#58D8FF" />
      <circle cx="20" cy="5" r="2.2" fill="#A78BFA" />
      <circle cx="33" cy="27.5" r="2.2" fill="#58D8FF" />
      <circle cx="7" cy="27.5" r="2.2" fill="#58D8FF" />
      <path d="M20 5 20 15M33 27.5 24.3 22.5M7 27.5 15.7 22.5" stroke="url(#mk)" strokeWidth="1" />
    </svg>
  );
}

/** Gold scales of justice: sidebar brand mark. */
export function ScalesMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs>
        <linearGradient id="gold-mk" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#FFE58A" />
          <stop offset=".55" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#gold-mk)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M24 6v34M14 42h20M9 13h30M24 9l-2 4h4z" />
        <path d="M11 13 5 27h12zM37 13l-6 14h12z" />
      </g>
      <path d="M5 27a6 4 0 0 0 12 0zM31 27a6 4 0 0 0 12 0z" fill="url(#gold-mk)" />
      <circle cx="24" cy="7" r="2.6" fill="url(#gold-mk)" />
    </svg>
  );
}
