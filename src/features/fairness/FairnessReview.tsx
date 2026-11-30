import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { useCase, useDecisions, useDocuments, useEntities, usePassages, useRelations, useReviewQueue } from '@/data/hooks';
import { useAuth } from '@/services/auth';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { recomputeCase, runFairnessReview } from '@/services/analysis';
import { audit, decide, isFlagged, notesFor } from '@/services/review';
import { categoryOf, CATEGORY_META, priorityOf } from '@/core/categories';
import type { Decision, Finding, FindingCategory, Passage, Priority } from '@/core/types';
import { LabelTag, OriginBadge, ReviewStatus, SourceCitation, TYPE_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { WidgetBody } from '@/features/review-board/widgets';
import { ReviewActions } from '@/features/review-board/ReviewActions';
import { ArtIcon, CATEGORY_ART } from '@/components/shared/ArtIcon';
import Reports from '@/features/reports/Reports';

const CATS: FindingCategory[] = ['overlooked', 'contradiction', 'alternative', 'unresolved'];
const PRIO_ORDER = { high: 0, medium: 1, low: 2 };
const PRIO_COLOR: Record<Priority, string> = { high: '#ff5c7a', medium: '#ffb86b', low: '#7f93b5' };

type Item = { finding: Finding; decision: Decision | null; cat: FindingCategory; prio: Priority; flagged: boolean };

/** Fairness Review: Original investigation theory vs an independent review, as a visual board of insights. */
export default function FairnessReview() {
  const { caseId } = useParams();
  const loc = useLocation();
  const c = useCase(caseId);
  const queue = useReviewQueue(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const relations = useRelations(caseId) ?? [];
  const passages = usePassages(caseId) ?? [];
  const ents = useEntities(caseId);
  const docsQ = useDocuments(caseId);
  const pmap = useMemo(() => new Map(passages.map((p) => [p.id, p])), [passages]);
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const [cat, setCat] = useState<FindingCategory | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'open' | 'flagged' | 'reviewed'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'report' ? 'report' : 'insights';

  useEffect(() => {
    const id = decodeURIComponent(loc.hash.slice(1));
    if (id) setOpen(id);
  }, [loc.hash]);

  const items: Item[] = useMemo(
    () =>
      queue
        .map((q) => ({ ...q, cat: categoryOf(q.finding), prio: priorityOf(q.finding), flagged: isFlagged(decisions, q.finding.id) }))
        .sort((a, b) => Number(!!a.decision) - Number(!!b.decision) || PRIO_ORDER[a.prio] - PRIO_ORDER[b.prio] || a.finding.title.localeCompare(b.finding.title)),
    [queue, decisions],
  );
  const shown = items.filter((i) => (cat === 'all' || i.cat === cat) && (status === 'all' || (status === 'open' ? !i.decision : status === 'flagged' ? i.flagged : !!i.decision)));
  const count = (k: FindingCategory) => items.filter((i) => i.cat === k).length;
  const supports = relations.filter((r) => r.kind === 'supports');
  const contradicting = relations.filter((r) => r.kind === 'contradicts');
  const challenges = contradicting.length + count('contradiction') + count('overlooked');
  const reviewed = items.filter((i) => i.decision).length;
  const names = new Map<string, string>([...(ents ?? []).map((e) => [e.id, e.name] as [string, string]), ...(docsQ ?? []).map((d) => [d.id, d.code] as [string, string])]);
  const nameOf = (id: string) => names.get(id) ?? (id.split(':').slice(2).join(':') || id.split(':')[1] || id).replace(/^./, (x) => x.toUpperCase());
  const current = items.find((i) => i.finding.id === open) ?? null;
  const cols = cat === 'all' ? CATS : [cat];

  if (!caseId || !c) return null;
  const tilt = supports.length + challenges ? challenges / (supports.length + challenges) : 0.5;
  const switcher = (
    <div className="flex items-center gap-2" role="tablist">
      {(
        [
          ['insights', 'Insights', 'scales', '#FBBF24'],
          ['report', 'Report', 'shield', '#2DD4BF'],
        ] as const
      ).map(([k, l, art, col]) => (
        <button
          key={k}
          role="tab"
          aria-pressed={view === k}
          onClick={() => setParams(k === 'report' ? { view: 'report' } : {})}
          className={`inline-flex items-center gap-2.5 rounded-2xl py-1.5 pl-1.5 pr-4 text-[14px] font-semibold transition ${view === k ? 'text-white' : 'text-[#b4b4c2] hover:bg-white/5'}`}
          style={view === k ? { background: `linear-gradient(120deg, ${col}55, ${col}14)`, boxShadow: `inset 0 0 0 1.5px ${col}` } : undefined}
          data-testid={`view-${k}`}
        >
          <ArtIcon name={art} size={30} /> {l}
        </button>
      ))}
    </div>
  );
  if (view === 'report')
    return (
      <div className="flex h-full flex-col" data-testid="fairness-review">
        <div className="flex shrink-0 items-center border-b border-white/5 px-6 py-2.5">{switcher}</div>
        <div className="min-h-0 flex-1">
          <Reports />
        </div>
      </div>
    );
  return (
    <div className="relative h-full overflow-y-auto" data-testid="fairness-review">
      {/* versus hero */}
      <section className="relative overflow-hidden">
        <img src="/brand/art/versus.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.16]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(800px_420px_at_18%_40%,rgba(42,111,255,.30),transparent_70%),radial-gradient(800px_420px_at_82%_40%,rgba(255,59,78,.24),transparent_70%)]" />
        <div className="relative mx-auto max-w-[1560px] px-6 pt-4">{switcher}</div>
        <div className="relative mx-auto grid max-w-[1560px] grid-cols-1 items-stretch gap-0 px-6 pt-6 lg:grid-cols-[1fr_96px_1fr]">
          <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="relative overflow-hidden rounded-[30px] p-6" style={{ background: 'linear-gradient(150deg, rgba(42,111,255,.28), rgba(10,18,40,.85) 60%)', boxShadow: 'inset 0 0 0 1px rgba(88,160,255,.35), 0 30px 80px rgba(0,0,0,.4)' }} data-testid="theory-panel">
            <div className="flex items-center gap-3">
              <ArtIcon name="shield" size={48} />
              <div className="font-display text-[22px] font-semibold text-[#8fc2ff]">Original theory</div>
            </div>
            <p className="font-display mt-4 line-clamp-3 text-[clamp(16px,1.3vw,20px)] leading-snug text-white">“{c.workingTheory || 'No working theory recorded.'}”</p>
            <div className="mt-4 flex items-end gap-3">
              <span className="font-display text-[46px] font-semibold leading-none text-[#7fc4ff]">{supports.length}</span>
              <span className="pb-2 text-[13px] text-[#bcd2ff]">✓ supporting links</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {supports.slice(0, 4).map((r) => (
                <span key={r.id} className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-[rgba(88,216,255,.12)] px-3 py-1.5 text-[12px] text-[#d6ecff] ring-1 ring-[rgba(88,216,255,.35)]">
                  ✓ {nameOf(r.source)} <span className="text-[#8fc2ff]">{r.label}</span> {nameOf(r.target)}
                </span>
              ))}
              {supports.length === 0 && <span className="text-[12.5px] text-[#8fa6c8]">No documented support links yet.</span>}
            </div>
          </motion.div>

          <div className="relative flex items-center justify-center py-4 lg:py-0">
            <div className="absolute inset-y-6 left-1/2 hidden w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-white/25 to-transparent lg:block" />
            <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.35, type: 'spring', stiffness: 200 }} className="relative grid h-[72px] w-[72px] place-items-center rounded-full bg-[#121216] text-[15px] font-bold tracking-[.2em] ring-1 ring-white/20" style={{ boxShadow: '0 0 0 6px rgba(10,13,28,.8), 0 0 50px rgba(124,92,255,.6), 0 0 80px rgba(42,111,255,.35)' }}>
              <span className="grad-text-cool">VS</span>
            </motion.div>
          </div>

          <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="relative overflow-hidden rounded-[30px] p-6" style={{ background: 'linear-gradient(210deg, rgba(167,92,255,.30), rgba(18,10,40,.85) 60%)', boxShadow: 'inset 0 0 0 1px rgba(192,139,255,.4), 0 30px 80px rgba(0,0,0,.4)' }} data-testid="review-panel">
            <div className="flex items-center gap-3">
              <ArtIcon name="scales" size={48} />
              <div className="font-display text-[22px] font-semibold text-[#ffd666]">Second look</div>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {CATS.map((k, i) => {
                const m = CATEGORY_META[k];
                const on = cat === k;
                return (
                  <motion.button
                    key={k}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.25 + i * 0.07 }}
                    onClick={() => setCat(on ? 'all' : k)}
                    className="shine flex items-center gap-3 rounded-2xl p-3.5 text-left transition"
                    style={{ background: on ? `${m.color}30` : 'rgba(0,0,0,.28)', boxShadow: `inset 0 0 0 1px ${on ? m.color : m.color + '40'}` }}
                    data-testid={`cat-${k}`}
                  >
                    <ArtIcon name={CATEGORY_ART[k]} size={46} />
                    <div className="min-w-0">
                      <div className="font-display text-[30px] font-semibold leading-none" style={{ color: m.color }}>
                        {count(k)}
                      </div>
                      <div className="mt-1 truncate text-[12px] text-[#e3d9ff]">{m.label}</div>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* balance */}
        <div className="relative mx-auto max-w-[1560px] px-6 pb-6 pt-5">
          <div className="flex items-center gap-4">
            <span className="mono shrink-0 text-[11px] text-[#7fc4ff]">{supports.length} support</span>
            <div className="relative flex h-3 flex-1 overflow-hidden rounded-full bg-white/5">
              <motion.div initial={{ width: '50%' }} animate={{ width: `${(1 - tilt) * 100}%` }} transition={{ duration: 1.2, delay: 0.4 }} className="h-full bg-gradient-to-r from-[#2a6fff] to-[#58d8ff]" />
              <motion.div initial={{ width: '50%' }} animate={{ width: `${tilt * 100}%` }} transition={{ duration: 1.2, delay: 0.4 }} className="h-full bg-gradient-to-r from-[#c08bff] via-[#ff5c7a] to-[#ff8a3d]" />
            </div>
            <span className="mono shrink-0 text-[11px] text-[#ff9a8a]">{challenges} challenge</span>
            <span className="mono shrink-0 text-[11px] text-[var(--muted)]">
              · {reviewed}/{items.length} reviewed
            </span>
          </div>
        </div>
      </section>

      {/* controls */}
      <div className="sticky top-0 z-10 border-y border-white/5 bg-[rgba(11,11,15,.86)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center gap-2 px-6 py-3">
          <button className="chip" style={cat === 'all' ? { borderColor: 'var(--cyan)', color: 'var(--cyan)' } : undefined} onClick={() => setCat('all')}>
            All · {items.length}
          </button>
          <span className="mx-1 h-5 w-px bg-white/10" />
          {(['all', 'open', 'flagged', 'reviewed'] as const).map((st) => (
            <button key={st} className="chip" style={status === st ? { borderColor: 'var(--cyan)', color: 'var(--cyan)' } : undefined} onClick={() => setStatus(st)}>
              {st}
            </button>
          ))}
          <div className="flex-1" />
          <button className="btn-ghost mono rounded px-2 text-[11px] text-[var(--muted)]" onClick={async () => (await recomputeCase(caseId), notify('Deterministic checks re-run'))}>
            ↻ re-check
          </button>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await runFairnessReview(c);
                await audit(c.id, reviewer, 'run_fairness', { status: r.status, added: r.added });
                notify(r.status === 'ok' ? `${r.added} new item(s) from fairness review` : r.reason, r.status === 'ok' ? 'ok' : 'warn');
              } finally {
                setBusy(false);
              }
            }}
            data-testid="run-fairness"
          >
            <Icon name="sparkle" size={14} /> {busy ? 'Reviewing…' : 'AI review'}
          </button>
        </div>
      </div>

      {/* insight board */}
      <div className="mx-auto max-w-[1560px] p-6" data-testid="fairness-list">
        <div className={`grid gap-5 ${cols.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-4'}`}>
          {cols.map((k) => {
            const m = CATEGORY_META[k];
            const list = shown.filter((i) => i.cat === k);
            return (
              <div key={k} className="min-w-0">
                <div className="mb-3 flex items-center gap-2.5">
                  <ArtIcon name={CATEGORY_ART[k]} size={34} />
                  <span className="font-display text-[16px]">{m.label}</span>
                  <span className="mono text-[12px]" style={{ color: m.color }}>
                    {list.length}
                  </span>
                  <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, ${m.color}66, transparent)` }} />
                </div>
                <div className={`grid gap-3 ${cols.length === 1 ? 'grid-cols-[repeat(auto-fill,minmax(320px,1fr))]' : 'grid-cols-1'}`}>
                  <AnimatePresence initial={false}>
                    {list.map((i, n) => (
                      <InsightCard key={i.finding.id} i={i} n={n} onOpen={() => setOpen(i.finding.id)} active={open === i.finding.id} notes={notesFor(decisions, i.finding.id).length} />
                    ))}
                  </AnimatePresence>
                  {list.length === 0 && <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-[12.5px] text-[var(--muted)]">{m.blurb}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {current && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]" onClick={() => setOpen(null)} />
            <motion.aside
              initial={{ x: 60, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 60, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
              className="glass-panel fixed bottom-3 right-3 top-3 z-50 w-[min(620px,94vw)] overflow-y-auto rounded-[28px]"
              data-testid="fairness-detail"
              role="dialog"
              aria-label={current.finding.title}
            >
              <FindingCard f={current.finding} decision={current.decision} decisions={decisions} prio={current.prio} cat={current.cat} flagged={current.flagged} onClose={() => setOpen(null)} pmap={pmap} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function InsightCard({ i, n, onOpen, active, notes }: { i: Item; n: number; onOpen: () => void; active: boolean; notes: number }) {
  const m = CATEGORY_META[i.cat];
  const f = i.finding;
  const docs = [...new Set(f.refs.map((r) => r.passageId.split('·')[0]))];
  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ delay: Math.min(n, 8) * 0.04 }}
      onClick={onOpen}
      className="shine card-lift relative w-full overflow-hidden rounded-[22px] p-4 text-left"
      style={{
        background: `radial-gradient(130% 100% at 0% 0%, ${m.color}55, transparent 62%), linear-gradient(165deg, ${m.color}1c, #131318 75%)`,
        boxShadow: active ? `0 0 0 1.5px ${m.color}, 0 20px 60px ${m.color}40` : `inset 0 0 0 1px ${m.color}38`,
      }}
      data-card={f.id}
      data-testid="fairness-card"
      aria-expanded={active}
    >
      <div className="flex items-center justify-between gap-2">
        <LabelTag label={f.label} />
        <span className="mono inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[.12em]" style={{ color: PRIO_COLOR[i.prio] }}>
          <span className="h-2 w-2 rounded-full" style={{ background: PRIO_COLOR[i.prio], boxShadow: `0 0 8px ${PRIO_COLOR[i.prio]}` }} />
          {i.prio}
        </span>
      </div>
      <div className="font-display mt-3 line-clamp-3 text-[16px] leading-snug text-white">{f.title}</div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {docs.slice(0, 4).map((d) => (
          <span key={d} className="mono rounded-md bg-black/35 px-1.5 py-0.5 text-[10px] text-[#9ad7ff]">
            {d}
          </span>
        ))}
        {f.refs.length === 0 && <span className="mono text-[10px] text-[var(--red)]">no source</span>}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/5 pt-3">
        <ReviewStatus decision={i.decision} />
        <span className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
          {i.flagged && (
            <span className="inline-flex items-center gap-1 text-[#ff8a95]">
              <Icon name="flag" size={11} /> Flagged
            </span>
          )}
          {notes > 0 && <span>✎ {notes}</span>}
        </span>
      </div>
    </motion.button>
  );
}

function FindingCard({
  f,
  decision,
  decisions,
  prio,
  cat,
  flagged,
  onClose,
  pmap,
}: {
  f: Finding;
  decision: Decision | null;
  decisions: Decision[];
  prio: 'high' | 'medium' | 'low';
  cat: FindingCategory;
  flagged: boolean;
  onClose: () => void;
  pmap: Map<string, Passage>;
}) {
  const reviewer = useAuth((s) => s.reviewer);
  const nav = useNavigate();
  const { caseId } = useParams();
  const selectSource = useInvestigation((s) => s.selectSource);
  const [note, setNote] = useState('');
  const notes = notesFor(decisions, f.id);
  const aux = useMutation({
    mutationFn: (v: 'flagged' | 'unflagged' | 'note') => decide({ caseId: f.caseId, targetType: 'finding', targetId: f.id, decision: v, rationale: v === 'note' ? note : undefined, reviewer: reviewer!, finding: f }),
    onSuccess: (_, v) => v === 'note' && setNote(''),
  });
  const cm = CATEGORY_META[cat];
  return (
    <div className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium" style={{ background: `${cm.color}22`, color: cm.color, boxShadow: `inset 0 0 0 1px ${cm.color}55` }}>
              {cm.label}
            </span>
            <LabelTag label={f.label} />
            <span className={`mono text-[10.5px] font-semibold uppercase tracking-[.12em] prio-${prio}`}>{prio} priority</span>
            {flagged && (
              <span className="tag" style={{ color: '#ff8a95' }}>
                <Icon name="flag" size={10} /> Flagged
              </span>
            )}
          </div>
          <h3 className="font-display mt-3 text-[24px] leading-tight">{f.title}</h3>
          <div className="mt-2">
            <ReviewStatus decision={decision} />
          </div>
        </div>
        <button className="btn-ghost rounded-lg p-1.5" onClick={onClose} aria-label="Close" data-testid="detail-close">
          <Icon name="close" size={18} />
        </button>
      </div>
            <div className="mt-5 space-y-4">

              <div className="ai-surface rounded-2xl p-5" data-testid="ai-zone">
                <div className="flex items-center justify-between">
                  <span className="eyebrow" style={{ color: 'var(--violet)' }}>
                    {f.origin === 'rules' ? 'Deterministic check' : f.origin === 'curated' ? 'Illustrative analysis' : 'AI finding'} · {TYPE_META[f.type].short}
                  </span>
                  <OriginBadge origin={f.origin} />
                </div>
                <p className="mt-3 text-[14px] leading-relaxed text-[#dbe5f2]">{f.explanation}</p>
                {f.question && <p className="mt-2 text-[14px] text-[var(--violet)]">? {f.question}</p>}
                {(f.type === 'TIME' || (f.type === 'DIFF' && f.refs.length >= 2)) && <WidgetBody f={f} big passages={pmap} />}
                <div className="eyebrow mb-2 mt-5">Source evidence</div>
                <div className="space-y-2">
                  {f.refs.map((r, i) => (
                    <div key={r.passageId + i} className="rounded-xl border border-white/5 bg-black/30 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <SourceCitation refData={r} />
                        <button className="btn-ghost mono rounded px-1.5 text-[10.5px] text-[var(--cyan)]" onClick={() => (selectSource(r), nav(`/case/${caseId}/evidence`))} title="Open original evidence" data-testid="open-original">
                          open original →
                        </button>
                      </div>
                      <p className={`mt-2 text-[13px] leading-relaxed ${r.verified === false ? 'text-[var(--red)]' : 'text-[#e3ebf3]'}`}>
                        “{r.quote}”{r.verified === false ? ' (not found in source)' : ''}
                      </p>
                    </div>
                  ))}
                  {f.refs.length === 0 && <p className="text-[12.5px] text-[var(--red)]">No source was found in the provided materials. Treat this as an unverified question.</p>}
                </div>
              </div>
              <div className="space-y-3">
                <ReviewActions finding={f} decisions={decisions} compact />
                <div className="glass rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow">Attorney notes</span>
                    <button className="btn py-1 text-[12px]" disabled={aux.isPending} onClick={() => aux.mutate(flagged ? 'unflagged' : 'flagged')} data-testid="flag-toggle">
                      <Icon name="flag" size={12} /> {flagged ? 'Unflag' : 'Flag'}
                    </button>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input className="field py-1.5 text-[13px]" placeholder="Add a note…" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && note.trim() && aux.mutate('note')} data-testid="note-input" />
                    <button className="btn py-1.5" disabled={!note.trim() || aux.isPending} onClick={() => aux.mutate('note')} data-testid="note-add">
                      Add
                    </button>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {notes.map((n) => (
                      <div key={n.id} className="rounded-lg bg-black/25 px-3 py-2 text-[12.5px]" data-testid="note">
                        {n.rationale}
                        <div className="mono mt-0.5 text-[10px] text-[var(--muted)]">
                          {n.reviewerName} · {n.createdAt.slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                  {aux.error && <p className="mt-2 text-[12px] text-[var(--red)]">{(aux.error as Error).message}</p>}
                </div>
              </div>
            </div>
    </div>
  );
}
