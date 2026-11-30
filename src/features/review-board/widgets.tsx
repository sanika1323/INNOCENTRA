import { motion } from 'framer-motion';
import type { Decision, Finding, Passage } from '@/core/types';
import { Icon } from '@/components/shared/Icon';
import { LabelTag, ReviewStatus, SourceCitation, TYPE_META } from '@/components/shared/Evidence';

interface Pt {
  code: string;
  time: string;
  text: string;
  certainty?: string;
  assumption?: string;
}

/** Time conflict: both times stay on the ruler; the hatched band is the disagreement, never a merged guess. */
export function ClockSplit({ f, big }: { f: Finding; big?: boolean }) {
  const d = f.data as { a: Pt; b: Pt; diffMin: number; kind: 'pair' | 'sequence' } | undefined;
  if (!d) return null;
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const a = toMin(d.a.time);
  const b = toMin(d.b.time);
  const lo = Math.min(a, b) - 15;
  const hi = Math.max(a, b) + 15;
  const pct = (m: number) => ((m - lo) / (hi - lo)) * 100;
  return (
    <div className={big ? 'py-4' : 'py-2'}>
      <div className="relative" style={{ height: big ? 104 : 86 }}>
        <div className="absolute left-0 right-0 h-px bg-white/15" style={{ top: '50%' }} />
        <div className="absolute hatch-amber rounded" style={{ left: `${pct(Math.min(a, b))}%`, width: `${pct(Math.max(a, b)) - pct(Math.min(a, b))}%`, top: 'calc(50% - 8px)', height: 16 }} />
        {[
          { p: d.a, m: a, top: true },
          { p: d.b, m: b, top: false },
        ].map(({ p, m, top }) => (
          <div
            key={p.code + p.time}
            className="absolute flex -translate-x-1/2 flex-col items-center"
            style={top ? { left: `${pct(m)}%`, bottom: 'calc(50% - 5px)' } : { left: `${pct(m)}%`, top: 'calc(50% - 5px)' }}
          >
            {!top && <div className="h-2.5 w-2.5 rounded-full ring-2 ring-[#0b1422]" style={{ background: 'var(--amber)' }} />}
            {!top && <div className="h-2" />}
            <div className="mono whitespace-nowrap text-[12px] font-semibold leading-tight text-white">
              {p.certainty === 'approx' ? '~' : ''}
              {p.time}
              <span className="ml-1.5 text-[10px] font-normal text-[var(--muted)]">{p.code}</span>
            </div>
            {top && <div className="h-2" />}
            {top && <div className="h-2.5 w-2.5 rounded-full ring-2 ring-[#0b1422]" style={{ background: 'var(--amber)' }} />}
          </div>
        ))}
      </div>
      {big && (
        <div className="mt-3 grid grid-cols-2 gap-3 text-[12.5px] text-[var(--muted)]">
          {[d.a, d.b].map((p) => (
            <div key={p.code + p.time}>
              <span className="mono text-white">{p.code}</span> wrote <span className="text-white">“{p.text}”</span>
              {p.assumption && <div className="mono mt-1 text-[10.5px] text-[var(--amber)]">note: {p.assumption}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function GhostRecord({ f }: { f: Finding }) {
  const d = f.data as { record: string; citedIn: string; logs: string[] } | undefined;
  return (
    <div className="my-2 flex items-center gap-3 rounded-xl border border-dashed border-white/25 p-3" style={{ background: 'repeating-linear-gradient(-45deg, transparent 0 8px, rgba(158,176,196,.06) 8px 16px)' }}>
      <div className="grid h-10 w-10 place-items-center rounded-lg border border-dashed border-white/30 text-[var(--muted)]">
        <Icon name="ghost" />
      </div>
      <div className="min-w-0">
        <div className="truncate font-medium">{d?.record ?? 'Referenced record'}</div>
        <div className="mono text-[11px] text-[var(--muted)]">
          cited in {d?.citedIn} · absent from {d?.logs?.join(', ')}
        </div>
      </div>
    </div>
  );
}

export function LeadCard({ f }: { f: Finding }) {
  const vehicle = /pickup|truck|car|van|sedan|suv/i.test(f.title);
  return (
    <div className="my-2 flex items-center gap-3">
      <div className="grid h-11 w-14 shrink-0 place-items-center rounded-lg" style={{ background: 'rgba(167,139,250,.12)', color: 'var(--violet)' }}>
        <Icon name={vehicle ? 'car' : 'question'} size={22} />
      </div>
      <div className="text-[13px] text-[#cdd8e6]">{f.question ?? f.explanation}</div>
    </div>
  );
}

export function SplitLens({ f, passages }: { f: Finding; passages?: Map<string, Passage> }) {
  const [a, b] = f.refs;
  if (!a || !b) return <p className="text-[13px] text-[var(--muted)]">{f.explanation}</p>;
  const ctx = (r: typeof a) => {
    const p = passages?.get(r.passageId);
    if (!p || r.startOffset == null || r.endOffset == null) return <mark className="hl-amber px-0.5 text-inherit">{r.quote}</mark>;
    const s = Math.max(0, r.startOffset - 40);
    return (
      <>
        {s > 0 ? '…' : ''}
        {p.text.slice(s, r.startOffset)}
        <mark className="hl-amber px-0.5 text-inherit">{p.text.slice(r.startOffset, r.endOffset)}</mark>
        {p.text.slice(r.endOffset, r.endOffset + 40)}
        {r.endOffset + 40 < p.text.length ? '…' : ''}
      </>
    );
  };
  return (
    <div className="my-2 grid grid-cols-2 gap-2">
      {[a, b].map((r) => (
        <div key={r.passageId + r.quote} className="rounded-lg border border-white/10 bg-black/20 p-2.5">
          <div className="mono mb-1 text-[10px] text-[var(--muted)]">{r.passageId}</div>
          <div className="text-[12.5px] leading-relaxed text-[#dfe8f2]">{ctx(r)}</div>
        </div>
      ))}
    </div>
  );
}

export function WidgetBody({ f, big, passages }: { f: Finding; big?: boolean; passages?: Map<string, Passage> }) {
  if (f.type === 'TIME') return <ClockSplit f={f} big={big} />;
  if (f.type === 'MISSING') return <GhostRecord f={f} />;
  if (f.type === 'LEAD') return <LeadCard f={f} />;
  return <SplitLens f={f} passages={passages} />;
}

/** One card per finding: headline, one visual, ≤2 source chips, one label. Details live in the inspector. */
export function FindingCard({
  f,
  decision,
  active,
  onClick,
  passages,
}: {
  f: Finding;
  decision: Decision | null;
  active?: boolean;
  onClick?: () => void;
  passages?: Map<string, Passage>;
}) {
  const m = TYPE_META[f.type];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick?.()}
      className={`relative cursor-pointer rounded-2xl p-4 text-left transition ${active ? 'neon-edge glass-panel' : 'solid-panel hover:border-[rgba(88,216,255,.35)]'}`}
      style={{ borderLeft: `3px solid ${m.color}` }}
      data-finding={f.id}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow inline-flex items-center gap-1.5" style={{ color: m.color }}>
          <Icon name={m.icon} size={13} /> {m.short}
        </span>
        <ReviewStatus decision={decision} />
      </div>
      <div className="font-display mt-2 text-[16.5px] font-medium leading-snug">{f.title}</div>
      <WidgetBody f={f} passages={passages} />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <LabelTag label={f.label} />
        {f.refs.slice(0, 2).map((r) => (
          <SourceCitation key={r.passageId + r.quote} refData={r} compact />
        ))}
        {f.refs.length > 2 && <span className="mono text-[10.5px] text-[var(--muted)]">+{f.refs.length - 2}</span>}
      </div>
    </motion.div>
  );
}
