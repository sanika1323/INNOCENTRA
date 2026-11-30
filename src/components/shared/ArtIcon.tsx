/** Glossy illustrated icons (public/brand/icons). Decorative: always paired with a label or aria-label nearby. */
export type ArtIconName = 'story' | 'evidence' | 'scales' | 'network' | 'shield' | 'check' | 'alert' | 'warn' | 'star' | 'info' | 'doc' | 'photo' | 'video' | 'audio' | 'map';

export function ArtIcon({ name, size = 40, className = '', glow }: { name: ArtIconName; size?: number; className?: string; glow?: string }) {
  return (
    <img
      src={`/brand/icons/${name}.webp`}
      alt=""
      aria-hidden
      width={size}
      height={size}
      draggable={false}
      className={`shrink-0 select-none object-cover ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.24, boxShadow: glow ? `0 0 ${size * 0.5}px ${glow}` : undefined }}
    />
  );
}

/** Evidence kind → illustrated icon. */
export const KIND_ART: Record<string, ArtIconName> = {
  incident_report: 'doc',
  witness_statement: 'doc',
  call_transcript: 'audio',
  forensic_summary: 'photo',
  disclosure_log: 'doc',
  record_summary: 'doc',
  interrogation_record: 'video',
  court_record: 'scales',
  other: 'doc',
};

/** Finding label → illustrated icon. */
export const LABEL_ART: Record<string, ArtIconName> = { FACT: 'check', DISPUTED: 'warn', HYPOTHESIS: 'star', MISSING: 'alert', UNVERIFIED: 'info' };
/** Fairness category → illustrated icon. */
export const CATEGORY_ART: Record<string, ArtIconName> = { overlooked: 'evidence', contradiction: 'alert', alternative: 'star', unresolved: 'warn' };
