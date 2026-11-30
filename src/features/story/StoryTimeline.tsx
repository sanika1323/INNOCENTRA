import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { SourceRef } from '@/core/types';
import { useInvestigation } from '@/store/investigation.store';
import { KIND_META, LabelTag, SourceCitation } from '@/components/shared/Evidence';
import { Avatar, AvatarStack } from '@/components/shared/Avatar';
import { Icon } from '@/components/shared/Icon';
import { ArtIcon, KIND_ART } from '@/components/shared/ArtIcon';
import { CATEGORY_META, categoryOf } from '@/core/categories';
import { PHASES, type Beat, type Phase } from './storyModel';

/**
 * The case as a visual story: a storyline band (whole case at a glance, coloured by phase, conflicts
 * as lightning marks) and a reel of cinematic beat cards. Conflicting accounts of the same moment are
 * shown as one "versus" card, never merged into a single time.
 */
export function StoryTimeline({ beats, caseId }: { beats: Beat[]; caseId: string }) {
  const firstHot = beats.find((b) => b.conflict) ?? beats[0];
  const [sel, setSel] = useState<string | null>(firstHot?.id ?? null);
  const cards = useRef(new Map<string, HTMLElement>());
  useEffect(() => {
    if (!sel && beats[0]) setSel((beats.find((b) => b.conflict) ?? beats[0]).id);
  }, [beats, sel]);
  const beat = beats.find((b) => b.id === sel) ?? null;
  const pick = (id: string) => {
    setSel(id);
    cards.current.get(id)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  if (!beats.length)
    return (
      <div className="glass grid place-items-center rounded-3xl p-12 text-center" data-testid="story-timeline">
        <div>
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-[#4f8cff] to-[#a78bfa]">
            <Icon name="chrono" size={26} />
          </div>
          <div className="font-display mt-4 text-[20px]">The story appears as evidence arrives</div>
          <div className="mt-1 text-[13px] text-[var(--muted)]">Times and dates written in the documents become story beats.</div>
        </div>
      </div>
    );

  return (
    <div data-testid="story-timeline">
      <Storyline beats={beats} sel={sel} onPick={pick} />
      <div className="no-scrollbar -mx-6 flex snap-x gap-4 overflow-x-auto px-6 pb-4 pt-5">
        {beats.map((b, i) => (
          <Fragment key={b.id}>
            {b.gapBefore && (
              <div className="flex w-12 shrink-0 flex-col items-center justify-center gap-2 text-center">
                <div className="h-16 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
                <span className="mono text-[10px] leading-tight text-[var(--muted)]">{b.gapBefore.replace(' later', '')}</span>
                <span className="mono text-[9px] uppercase tracking-[.2em] text-[#55657c]">later</span>
                <div className="h-16 w-px bg-gradient-to-b from-transparent via-white/30 to-transparent" />
              </div>
            )}
            <div ref={(el) => void (el ? cards.current.set(b.id, el) : cards.current.delete(b.id))} className="snap-center">
              {b.conflict ? <ConflictCard b={b} i={i} n={beats.length} active={b.id === sel} onClick={() => setSel(b.id)} /> : <BeatCard b={b} i={i} n={beats.length} active={b.id === sel} onClick={() => setSel(b.id)} />}
            </div>
          </Fragment>
        ))}
      </div>
      <AnimatePresence mode="wait">{beat && <BeatDetail key={beat.id} b={beat} caseId={caseId} />}</AnimatePresence>
    </div>
  );
}

/** The whole case on one line: phases as coloured spans, beats as dots, conflicts as lightning. */
function Storyline({ beats, sel, onPick }: { beats: Beat[]; sel: string | null; onPick: (id: string) => void }) {
  const n = beats.length;
  const spans = useMemo(() => {
    const out: { phase: Phase; from: number; to: number }[] = [];
    beats.forEach((b, i) => {
      const last = out.at(-1);
      if (last && last.phase === b.phase) last.to = i;
      else out.push({ phase: b.phase, from: i, to: i });
    });
    return out;
  }, [beats]);
  const x = (i: number) => ((i + 0.5) / n) * 100;
  return (
    <div className="glass relative overflow-hidden rounded-3xl px-6 pb-4 pt-4" data-testid="storyline">
      <img src="/brand/art/timeline.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.18]" />
      <div className="relative h-[86px]">
        {spans.map((s) => {
          const left = (s.from / n) * 100;
          const width = ((s.to - s.from + 1) / n) * 100;
          const p = PHASES[s.phase];
          return (
            <div key={s.from} className="absolute top-0 h-full" style={{ left: `${left}%`, width: `${width}%` }}>
              <div className="mono truncate px-1 text-[10px] font-semibold uppercase tracking-[.18em]" style={{ color: p.color }}>
                {p.label}
              </div>
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.8, delay: s.from * 0.04, ease: [0.2, 0.8, 0.2, 1] }}
                className="absolute inset-x-[3px] top-[38px] h-[6px] origin-left rounded-full"
                style={{ background: `linear-gradient(90deg, ${p.color}aa, ${p.color})`, boxShadow: `0 0 18px ${p.glow}` }}
              />
            </div>
          );
        })}
        {beats.map((b, i) => {
          const on = b.id === sel;
          const p = PHASES[b.phase];
          return (
            <button
              key={b.id}
              onClick={() => onPick(b.id)}
              className="group absolute top-[41px] -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${x(i)}%` }}
              aria-label={`${b.when} · ${b.title}`}
              data-testid="storyline-dot"
            >
              {b.conflict || b.flags.length ? (
                <span className={`grid place-items-center rounded-full transition-all ${on ? 'h-9 w-9' : 'h-7 w-7'} ${b.conflict ? 'node-pulse' : ''}`} style={{ background: 'radial-gradient(circle, #ff9a5c, #ff4d6d)', boxShadow: '0 0 0 3px #0d0d11, 0 0 22px rgba(255,77,109,.8)' }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="#fff">
                    <path d="M13 2 4 14h6l-1 8 9-12h-6z" />
                  </svg>
                </span>
              ) : (
                <span className={`block rounded-full transition-all ${on ? 'h-6 w-6' : 'h-4 w-4 group-hover:h-5 group-hover:w-5'}`} style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${p.color} 60%)`, boxShadow: `0 0 0 3px #0d0d11, 0 0 ${on ? 26 : 12}px ${p.glow}` }} />
              )}
              <span className={`mono pointer-events-none absolute left-1/2 top-full mt-2.5 -translate-x-1/2 whitespace-nowrap text-[10px] ${on ? 'text-white' : 'text-[var(--muted)]'}`}>{b.year && n > 10 ? b.year : b.when}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PhaseChip({ phase }: { phase: Phase }) {
  const p = PHASES[phase];
  return (
    <span className="mono inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[.16em]" style={{ color: p.color, background: `${p.color}1f`, boxShadow: `inset 0 0 0 1px ${p.color}55` }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
      {p.label}
    </span>
  );
}

function EvidenceChips({ b, max = 3 }: { b: Beat; max?: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {b.evidence.slice(0, max).map((v) => (
        <span key={v.id} className="inline-flex max-w-[130px] items-center gap-1.5 truncate rounded-xl bg-black/40 py-0.5 pl-0.5 pr-2 text-[11px] text-[#e4e4ec]" title={v.label}>
          <ArtIcon name={v.docKind ? KIND_ART[v.docKind] : 'photo'} size={22} />
          <span className="truncate">{v.label}</span>
        </span>
      ))}
      {b.evidence.length > max && <span className="mono text-[10px] text-[var(--muted)]">+{b.evidence.length - max}</span>}
    </div>
  );
}

function BeatCard({ b, i, n, active, onClick }: { b: Beat; i: number; n: number; active: boolean; onClick: () => void }) {
  const p = PHASES[b.phase];
  return (
    <motion.button
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 10) * 0.05, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      whileHover={{ y: -6 }}
      onClick={onClick}
      className="shine relative flex h-[290px] w-[280px] flex-col overflow-hidden rounded-[26px] p-5 text-left"
      style={{
        background: `radial-gradient(130% 90% at 100% 0%, ${p.color}70, transparent 62%), linear-gradient(165deg, ${p.color}30, #121217 75%)`,
        boxShadow: active ? `0 0 0 1.5px ${p.color}, 0 24px 70px ${p.glow}` : `0 0 0 1px rgba(255,255,255,.07), 0 18px 50px rgba(0,0,0,.4)`,
      }}
      aria-pressed={active}
      data-testid="story-beat"
    >
      <div className="pointer-events-none absolute -right-3 -top-6 font-display text-[120px] font-bold leading-none opacity-[.06]">{String(i + 1).padStart(2, '0')}</div>
      <div className="flex items-center justify-between">
        <PhaseChip phase={b.phase} />
        <span className="mono text-[10px] text-[var(--muted)]">
          {i + 1}/{n}
        </span>
      </div>
      <div className="mono mt-4 h-3.5 text-[11px] text-[#bcd2ff]">{b.dateLabel ?? ''}</div>
      <div className={`font-display mt-1.5 font-semibold leading-[1.05] ${b.when.length > 13 ? 'text-[23px]' : 'text-[30px]'}`} style={{ color: '#fff', textShadow: `0 0 30px ${p.glow}` }}>
        {b.when}
      </div>
      <div className="mt-3 line-clamp-3 text-[15.5px] font-medium leading-snug text-[#e9f0fb]">{b.title}</div>
      <div className="flex-1" />
      {b.people.length > 0 && <AvatarStack people={b.people} max={4} size={30} />}
      <div className="mt-3 flex items-end justify-between gap-2">
        <EvidenceChips b={b} max={2} />
        <div className="flex shrink-0 gap-1">
          {b.disputed && (
            <span className="tag" style={{ color: '#ffb86b' }}>
              disputed
            </span>
          )}
          {b.flags.length > 0 && (
            <span className="tag" style={{ color: '#ff8a8a' }} title={`${b.flags.length} finding(s) question this moment`}>
              ⚡ {b.flags.length}
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
}

function ConflictCard({ b, i, n, active, onClick }: { b: Beat; i: number; n: number; active: boolean; onClick: () => void }) {
  const [a, c] = b.sides;
  const diff = (b.conflict?.data as { diffMin?: number } | undefined)?.diffMin;
  const nav = useNavigate();
  const setCompare = useInvestigation((s) => s.setCompare);
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(i, 10) * 0.05, duration: 0.5 }}
      whileHover={{ y: -6 }}
      onClick={onClick}
      className="relative flex h-[290px] w-[440px] cursor-pointer flex-col overflow-hidden rounded-[26px] p-5"
      style={{
        background: 'radial-gradient(100% 90% at 50% 0%, rgba(255,77,109,.30), transparent 65%), linear-gradient(165deg, #1d1226, #0d0a17 70%)',
        boxShadow: active ? '0 0 0 1.5px #ff6b7a, 0 24px 80px rgba(255,77,109,.45)' : '0 0 0 1px rgba(255,107,122,.35), 0 18px 50px rgba(0,0,0,.4)',
      }}
      data-testid="conflict-beat"
      role="button"
      aria-pressed={active}
    >
      <div className="flex items-center justify-between">
        <span className="mono inline-flex items-center gap-1.5 rounded-full bg-[rgba(255,77,109,.16)] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[.16em] text-[#ff9aa5] ring-1 ring-[rgba(255,107,122,.5)]">
          ⚡ Conflicting accounts
        </span>
        <span className="mono text-[10px] text-[var(--muted)]">
          {i + 1}/{n}
        </span>
      </div>
      <div className="relative mt-5 grid flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        {[a].map((s) => (
          <div key="a" className={`w-full min-w-0 `}>
            <div className={`flex items-center gap-2 `}>
              {s.who ? <Avatar p={s.who} size={34} /> : <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white/10 text-[11px]">{s.doc?.code}</span>}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{s.who?.name ?? s.doc?.title ?? s.event.code}</div>
                <div className="mono text-[10px] text-[var(--muted)]">{s.doc?.code} says</div>
              </div>
            </div>
            <div className="font-display mt-4 text-[34px] font-semibold leading-none" style={{ color: '#ff8a95' }}>
              {s.when}
            </div>
            <div className="mt-1.5 line-clamp-2 text-[11.5px] italic text-[#c9b3c4]">“{s.event.refs[0]?.quote}”</div>
          </div>
        ))}
        <div className="grid h-12 shrink-0 w-12 place-items-center rounded-full bg-[#0b0814] text-[12px] font-bold tracking-[.15em] text-white shadow-[0_0_30px_rgba(255,77,109,.6)] ring-1 ring-[rgba(255,107,122,.6)]">VS</div>
        {[c].map((s) => (
          <div key="c" className={`w-full min-w-0 text-right`}>
            <div className={`flex items-center gap-2 flex-row-reverse`}>
              {s.who ? <Avatar p={s.who} size={34} /> : <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white/10 text-[11px]">{s.doc?.code}</span>}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium">{s.who?.name ?? s.doc?.title ?? s.event.code}</div>
                <div className="mono text-[10px] text-[var(--muted)]">{s.doc?.code} says</div>
              </div>
            </div>
            <div className="font-display mt-4 text-[34px] font-semibold leading-none" style={{ color: '#ffb86b' }}>
              {s.when}
            </div>
            <div className="mt-1.5 line-clamp-2 text-[11.5px] italic text-[#c9b3c4]">“{s.event.refs[0]?.quote}”</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[12.5px] text-[#ffc2c8]">{diff != null ? `~${diff} minutes apart` : 'Accounts disagree'} · never merged</span>
        <button
          className="btn py-1.5 text-[12px]"
          onClick={(e) => {
            e.stopPropagation();
            setCompare([a.event.refs[0], c.event.refs[0]]);
            nav(`/case/${a.event.caseId}/evidence`);
          }}
          data-testid="compare-accounts"
        >
          <Icon name="split" size={13} /> Compare
        </button>
      </div>
    </motion.div>
  );
}

function BeatDetail({ b, caseId }: { b: Beat; caseId: string }) {
  const nav = useNavigate();
  const selectSource = useInvestigation((s) => s.selectSource);
  const selectDoc = useInvestigation((s) => s.selectDoc);
  const open = (r: SourceRef) => (selectSource(r), nav(`/case/${caseId}/evidence`));
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }} className="glass mt-2 grid grid-cols-1 gap-6 rounded-3xl p-6 lg:grid-cols-[1.4fr_1fr_1fr]" data-testid="beat-detail">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <PhaseChip phase={b.phase} />
          <span className="mono text-[11px] text-[var(--muted)]">{[b.dateLabel, b.when].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="font-display mt-2 text-[22px] leading-tight">{b.title}</div>
        <div className="mt-3 space-y-2">
          {b.sides.map((s) => (
            <div key={s.event.id} className="rounded-2xl bg-black/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <SourceCitation refData={s.event.refs[0]} />
                <button className="btn-ghost mono rounded px-1.5 text-[10.5px] text-[var(--cyan)]" onClick={() => open(s.event.refs[0])} data-testid="beat-open-source">
                  open source →
                </button>
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#e3ebf3]">“{s.event.refs[0]?.quote}”</p>
              {s.event.assumption && <p className="mono mt-1.5 text-[10.5px] text-[var(--amber)]">* {s.event.assumption}</p>}
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-3">People in this moment</div>
        <div className="space-y-2.5">
          {b.people.map((p) => (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar p={p} size={36} />
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-medium">{p.name}</div>
                <div className="truncate text-[11.5px] text-[var(--muted)]">{p.role ?? 'named in the source'}</div>
              </div>
            </div>
          ))}
          {b.people.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">No named person in this passage.</p>}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-3">Evidence</div>
        <div className="flex flex-wrap gap-2">
          {b.evidence.map((v) => {
            const meta = v.docKind ? KIND_META[v.docKind] : null;
            return (
              <button
                key={v.id}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] transition hover:brightness-125"
                style={{ background: `${meta?.color ?? '#4f8cff'}1a`, boxShadow: `inset 0 0 0 1px ${meta?.color ?? '#4f8cff'}44`, color: meta?.color ?? '#7fb0ff' }}
                onClick={() => v.docId && (selectDoc(v.docId), nav(`/case/${caseId}/evidence`))}
                disabled={!v.docId}
              >
                <ArtIcon name={v.docKind ? KIND_ART[v.docKind] : 'photo'} size={26} />
                <span className="text-[#e3ebf3]">{v.label}</span>
              </button>
            );
          })}
        </div>
        {(b.flags.length > 0 || b.conflict) && (
          <>
            <div className="eyebrow mb-2 mt-5">Questions raised</div>
            <div className="space-y-1.5">
              {[...(b.conflict ? [b.conflict] : []), ...b.flags].map((f) => (
                <button key={f.id} onClick={() => nav(`/case/${caseId}/fairness#${encodeURIComponent(f.id)}`)} className="block w-full rounded-xl bg-black/30 px-3 py-2 text-left text-[12.5px] transition hover:bg-black/50" style={{ borderLeft: `3px solid ${CATEGORY_META[categoryOf(f)].color}` }}>
                  <div className="line-clamp-2">{f.title}</div>
                  <div className="mt-1">
                    <LabelTag label={f.label} />
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
