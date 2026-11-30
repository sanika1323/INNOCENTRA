import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useCase, useDecisions, usePassages, useReviewQueue } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { useAuth } from '@/services/auth';
import { recomputeCase, runComparison, runFairnessReview } from '@/services/analysis';
import { audit } from '@/services/review';
import { CASE_TYPES } from '@/caseTypes';
import type { Finding, FindingType } from '@/core/types';
import { LabelTag, OriginBadge, ReviewStatus, SourceCitation, TYPE_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { ReviewActions } from './ReviewActions';
import { FindingCard, WidgetBody } from './widgets';

type StatusFilter = 'open' | 'all' | 'decided';

/** Review Board: a focused queue. AI suggestion and human decision live in separate zones. */
export default function ReviewBoard() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const queue = useReviewQueue(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const passages = usePassages(caseId) ?? [];
  const pmap = useMemo(() => new Map(passages.map((p) => [p.id, p])), [passages]);
  const selected = useInvestigation((s) => s.selectedFindingId);
  const select = useInvestigation((s) => s.selectFinding);
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const [typeF, setTypeF] = useState<FindingType | 'all'>('all');
  const [statusF, setStatusF] = useState<StatusFilter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const kit = c ? CASE_TYPES[c.caseType] : null;

  const list = queue
    .filter((q) => typeF === 'all' || q.finding.type === typeF)
    .filter((q) => statusF === 'all' || (statusF === 'open' ? !q.decision || q.decision.decision === 'needs_review' : !!q.decision))
    .sort((a, b) => Number(!!a.decision) - Number(!!b.decision) || (kit ? kit.findingOrder.indexOf(a.finding.type) - kit.findingOrder.indexOf(b.finding.type) : 0));
  const current = queue.find((q) => q.finding.id === selected) ?? list[0];

  const runCloud = async (kind: 'compare' | 'fairness') => {
    if (!c) return;
    setBusy(kind);
    try {
      const r = kind === 'compare' ? await runComparison(c) : await runFairnessReview(c);
      await audit(c.id, reviewer, `run_${kind}`, { status: r.status, added: r.added });
      notify(r.status === 'ok' ? `${r.added} new item(s) from ${kind === 'compare' ? 'statement comparison' : 'fairness review'}` : r.reason, r.status === 'ok' ? 'ok' : 'warn');
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  if (!caseId) return null;
  return (
    <div className="grid h-full min-h-0 grid-cols-[380px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col border-r border-[var(--line)] bg-[rgba(10,18,30,.7)]" aria-label="Review queue">
        <div className="space-y-2 border-b border-[var(--line)] p-4">
          <div className="flex items-center justify-between">
            <div className="font-display text-[18px]">Review queue</div>
            <span className="mono text-[11px] text-[var(--muted)]">
              {queue.filter((q) => q.decision).length}/{queue.length} decided
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {(['all', 'TIME', 'MISSING', 'LEAD', 'DIFF'] as const).map((t) => (
              <button key={t} className="chip" style={typeF === t ? { borderColor: t === 'all' ? 'var(--cyan)' : TYPE_META[t].color, color: t === 'all' ? 'var(--cyan)' : TYPE_META[t].color } : undefined} onClick={() => setTypeF(t)}>
                {t === 'all' ? 'All types' : TYPE_META[t].short}
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {(['all', 'open', 'decided'] as const).map((s) => (
              <button key={s} className="chip" style={statusF === s ? { borderColor: 'var(--cyan)', color: 'var(--cyan)' } : undefined} onClick={() => setStatusF(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-2.5 overflow-auto p-3" data-testid="review-queue">
          <AnimatePresence initial={false}>
            {list.map(({ finding, decision }) => (
              <FindingCard key={finding.id} f={finding} decision={decision} active={current?.finding.id === finding.id} onClick={() => select(finding.id)} passages={pmap} />
            ))}
          </AnimatePresence>
          {list.length === 0 && <p className="p-4 text-center text-[13px] text-[var(--muted)]">Nothing here. Load or analyse documents, or change the filters.</p>}
        </div>
        <div className="space-y-2 border-t border-[var(--line)] p-3">
          <div className="eyebrow">Cross-document analysis · cloud lane</div>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn justify-center" disabled={!!busy} onClick={() => runCloud('compare')} data-testid="run-compare">
              <Icon name="split" size={14} /> {busy === 'compare' ? 'Comparing…' : 'Compare statements'}
            </button>
            <button className="btn justify-center" disabled={!!busy} onClick={() => runCloud('fairness')} data-testid="run-fairness">
              <Icon name="sparkle" size={14} /> {busy === 'fairness' ? 'Reviewing…' : 'Fairness review'}
            </button>
          </div>
          <button className="btn-ghost mono w-full rounded py-1 text-[11px] text-[var(--muted)]" onClick={async () => (await recomputeCase(caseId), notify('Deterministic rules re-run'))}>
            ↻ re-run deterministic rules
          </button>
        </div>
      </aside>

      <section className="min-h-0 overflow-auto" aria-label="Review surface">
        {current ? <FocusSurface key={current.finding.id} f={current.finding} decisionsAll={decisions} pmap={pmap} /> : <div className="grid h-full place-items-center text-[var(--muted)]">Select a finding</div>}
      </section>
    </div>
  );
}

function FocusSurface({ f, decisionsAll, pmap }: { f: Finding; decisionsAll: import('@/core/types').Decision[]; pmap: Map<string, import('@/core/types').Passage> }) {
  const m = TYPE_META[f.type];
  const decision = decisionsAll.filter((d) => d.targetId === f.id).at(-1);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.36, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto max-w-5xl p-8">
      <div className="flex items-center gap-3">
        <span className="eyebrow inline-flex items-center gap-1.5" style={{ color: m.color }}>
          <Icon name={m.icon} size={14} /> {m.label}
        </span>
        <ReviewStatus decision={decision && decision.decision !== 'undo' ? decision : null} />
      </div>
      <h1 className="font-display mt-2 text-[32px] font-medium leading-tight">{f.title}</h1>
      <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="ai-surface rounded-2xl p-5" data-testid="ai-zone">
          <div className="flex items-center justify-between">
            <span className="eyebrow" style={{ color: 'var(--violet)' }}>
              {f.origin === 'rules' ? 'Suggestion · deterministic rule' : 'Suggestion · AI'}
            </span>
            <OriginBadge origin={f.origin} />
          </div>
          <WidgetBody f={f} big passages={pmap} />
          <p className="text-[14px] leading-relaxed text-[#d4dfeb]">{f.explanation}</p>
          {f.question && <p className="mt-3 text-[14px] text-[var(--violet)]">? {f.question}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <LabelTag label={f.label} />
            {f.label === 'UNVERIFIED' && <span className="text-[12px] text-[var(--red)]">No supporting passage was verified. Treat as a question only.</span>}
          </div>
          <div className="eyebrow mb-2 mt-6">Cited passages · {f.refs.length}</div>
          <div className="space-y-2.5">
            {f.refs.map((r, i) => {
              const p = pmap.get(r.passageId);
              return (
                <div key={r.passageId + i} className="rounded-xl border border-white/5 bg-black/30 p-3.5">
                  <div className="flex items-center justify-between">
                    <SourceCitation refData={r} />
                    <span className="mono text-[10px] text-[var(--muted)]">{f.refs.length > 1 ? (i === 0 ? 'account A' : 'account B') : 'source'}</span>
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-[#e3ebf3]">
                    {p && r.startOffset != null && r.endOffset != null ? (
                      <>
                        {p.text.slice(0, r.startOffset)}
                        <mark className="hl-amber text-inherit">{p.text.slice(r.startOffset, r.endOffset)}</mark>
                        {p.text.slice(r.endOffset)}
                      </>
                    ) : (
                      <span className={r.verified === false ? 'text-[var(--red)]' : ''}>“{r.quote}”{r.verified === false ? ' (not found in source)' : ''}</span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <ReviewActions finding={f} decisions={decisionsAll} compact />
        </div>
      </div>
    </motion.div>
  );
}
