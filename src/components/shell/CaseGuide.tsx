import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useDecisions, useDocuments, useJobs, useLedger } from '@/data/hooks';
import { useRuntime } from '@/store/runtime.store';
import type { Job } from '@/core/types';
import { ArtIcon, type ArtIconName } from '@/components/shared/ArtIcon';

export const openAsk = () => window.dispatchEvent(new Event('innocentra:ask'));

interface Step {
  n: number;
  label: string;
  art: ArtIconName;
  done: boolean;
  go: () => void;
  hint: string;
}

/**
 * "What do I do next?": the review workflow as six steps, ticked from real activity
 * (documents, AI runs recorded in the ledger, reviewer decisions). Click a step to go there.
 */
export function CaseGuide({ caseId }: { caseId: string }) {
  const nav = useNavigate();
  const docs = useDocuments(caseId) ?? [];
  const ledger = useLedger(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const ran = (task: string | RegExp) => ledger.some((l) => l.outcome === 'ok' && (typeof task === 'string' ? l.task === task : task.test(l.task)));
  const go = (p: string) => () => nav(`/case/${caseId}${p}`);
  const steps: Step[] = [
    { n: 1, label: 'Add files', art: 'doc', done: docs.length > 0, go: go('/evidence'), hint: 'Evidence → upload .txt / .pdf' },
    { n: 2, label: 'AI analyse', art: 'evidence', done: docs.some((d) => d.status === 'analyzed') || ran(/^Summarise /), go: go('/evidence'), hint: 'Evidence → ✦ on a card (or ✦ Analyse all)' },
    { n: 3, label: 'AI compare', art: 'alert', done: ran('Compare statements'), go: go('/evidence?view=people'), hint: 'Evidence → People → AI compare' },
    { n: 4, label: 'AI review', art: 'scales', done: ran('Fairness review'), go: go('/fairness'), hint: 'Fairness → AI review' },
    { n: 5, label: 'Ask AI', art: 'star', done: ran('Ask the case'), go: openAsk, hint: 'Ask AI → any question' },
    { n: 6, label: 'Decide & report', art: 'shield', done: decisions.some((d) => ['confirmed', 'rejected', 'needs_review', 'resolved'].includes(d.decision)), go: go('/fairness?view=report'), hint: 'Fairness → open a card → Confirm, then Report' },
  ];
  const next = steps.find((s) => !s.done);
  const jobs = useJobs(caseId) ?? [];
  const live = jobs.find((j) => j.status === 'running');
  const liveStep = live ? KIND_STEP[live.kind] : undefined;
  return (
    <>
    <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[.06] bg-[rgba(14,14,18,.85)] px-5 py-1.5 no-scrollbar" data-testid="case-guide">
      <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-[.14em] text-[var(--muted)]">Steps</span>
      {steps.map((s, i) => {
        const isNext = s === next && !live;
        const isLive = s.n === liveStep;
        return (
          <div key={s.n} className="flex shrink-0 items-center gap-1.5">
            <motion.button
              onClick={s.go}
              title={s.hint}
              animate={isNext ? { boxShadow: ['0 0 0 0 rgba(76,255,58,.0)', '0 0 0 4px rgba(76,255,58,.25)', '0 0 0 0 rgba(76,255,58,.0)'] } : undefined}
              transition={isNext ? { repeat: Infinity, duration: 1.8 } : undefined}
              className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[12.5px] font-medium transition hover:bg-white/10"
              style={
                isLive
                  ? { background: 'linear-gradient(120deg, rgba(34,211,238,.35), rgba(168,85,247,.35))', color: '#fff', boxShadow: 'inset 0 0 0 1.5px #22d3ee' }
                  : s.done
                  ? { background: 'rgba(76,255,58,.12)', color: '#b6ff9e', boxShadow: 'inset 0 0 0 1px rgba(76,255,58,.4)' }
                  : isNext
                    ? { background: 'linear-gradient(120deg, rgba(76,255,58,.3), rgba(59,130,246,.25))', color: '#fff', boxShadow: 'inset 0 0 0 1.5px #4cff3a' }
                    : { background: 'rgba(255,255,255,.04)', color: '#a1a1b0' }
              }
              data-testid={`guide-step-${s.n}`}
              data-done={s.done ? '1' : '0'}
            >
              {s.done ? (
                <ArtIcon name="check" size={22} />
              ) : (
                <span className="relative">
                  <ArtIcon name={s.art} size={22} />
                  <span className="absolute -right-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-black text-[8.5px] font-bold text-white ring-1 ring-white/30">{s.n}</span>
                </span>
              )}
              {s.label}
            </motion.button>
            {i < steps.length - 1 && <span className="text-[11px] text-white/20">›</span>}
          </div>
        );
      })}
      {!live && next && (
        <span className="ml-3 shrink-0 text-[12px] text-[#b6ff9e]" data-testid="guide-next">
          Next: {next.hint}
        </span>
      )}
      {!live && !next && <span className="ml-3 shrink-0 text-[12px] text-[#b6ff9e]">All steps done · export the report</span>}
    </div>
    <LiveRun jobs={jobs} docsTotal={docs.length} docsDone={docs.filter((d) => d.status === 'analyzed').length} />
    </>
  );
}

const KIND_STEP: Partial<Record<Job['kind'], number>> = { analyze: 2, compare: 3, fairness: 4 };
const KIND_LABEL: Partial<Record<Job['kind'], string>> = { analyze: 'AI analyse', compare: 'AI compare', fairness: 'AI review' };

/** Live "what is the AI doing right now" strip: step, task, where it runs, elapsed time, progress. */
function LiveRun({ jobs, docsTotal, docsDone }: { jobs: Job[]; docsTotal: number; docsDone: number }) {
  const running = useRuntime((s) => s.running);
  const gate = useRuntime((s) => s.gate);
  const nano = useRuntime((s) => s.nano);
  const [now, setNow] = useState(Date.now());
  const live = jobs.find((j) => j.status === 'running');
  const last = jobs.find((j) => j.status !== 'running' && j.endedAt && KIND_STEP[j.kind]);
  const recent = !live && last && now - Date.parse(last.endedAt!) < 12000 ? last : undefined;
  useEffect(() => {
    if (!live && !recent) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [live, recent]);
  if (!live && !recent) return null;
  if (recent) {
    const ok = recent.status === 'done';
    return (
      <div className="flex shrink-0 items-center gap-3 border-b border-white/[.06] px-5 py-1.5 text-[12.5px]" style={{ background: ok ? 'rgba(76,255,58,.08)' : 'rgba(239,68,68,.1)' }} data-testid="live-run" data-state={recent.status}>
        <ArtIcon name={ok ? 'check' : 'alert'} size={20} />
        <b className="text-white">Step {KIND_STEP[recent.kind]} · {KIND_LABEL[recent.kind]} {ok ? 'finished' : recent.status === 'queued' ? 'queued' : 'failed'}</b>
        <span className="truncate" style={{ color: ok ? '#b6ff9e' : '#fca5a5' }}>{recent.message}</span>
      </div>
    );
  }
  const j = live!;
  const secs = Math.max(0, Math.round((now - Date.parse(j.startedAt)) / 1000));
  const where = gate
    ? { t: 'Waiting for you: approve the passages in the Privacy Gate', c: '#FBBF24' }
    : running?.mode === 'local'
      ? { t: 'On this device · Gemini Nano', c: '#4CFF3A' }
      : running
        ? { t: nano === 'available' ? 'Hybrid · Nano or Gemini cloud' : 'Cloud · Gemini', c: '#60A5FA' }
        : { t: 'Running local rules', c: '#a1a1b0' };
  const pct = Math.round(Math.max(0.04, Math.min(1, j.progress)) * 100);
  return (
    <div className="relative flex shrink-0 items-center gap-3 overflow-hidden border-b border-white/[.06] bg-[linear-gradient(90deg,rgba(34,211,238,.12),rgba(168,85,247,.12))] px-5 py-1.5 text-[12.5px]" data-testid="live-run" data-state="running">
      <span className="relative grid h-6 w-6 place-items-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#22d3ee] border-r-[#a855f7]" />
        <ArtIcon name="star" size={16} />
      </span>
      <b className="shrink-0 text-white">Step {KIND_STEP[j.kind] ?? ''} · {KIND_LABEL[j.kind] ?? j.kind}</b>
      <span className="truncate text-white/80" data-testid="live-run-msg">{j.message}{j.kind === 'analyze' && docsTotal > 1 ? ` · file ${Math.min(docsDone + 1, docsTotal)} of ${docsTotal}` : ''}</span>
      <span className="shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-medium" style={{ color: where.c, background: `${where.c}1f`, boxShadow: `inset 0 0 0 1px ${where.c}55` }}>{where.t}</span>
      <span className="ml-auto shrink-0 mono text-[11.5px] text-white/60">{secs}s</span>
      <span className="absolute bottom-0 left-0 h-[2px] bg-[linear-gradient(90deg,#22d3ee,#a855f7)] transition-all duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
