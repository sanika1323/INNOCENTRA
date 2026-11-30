import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useDecisions, useDocuments, useLedger } from '@/data/hooks';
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
  return (
    <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[.06] bg-[rgba(14,14,18,.85)] px-5 py-1.5 no-scrollbar" data-testid="case-guide">
      <span className="mr-1 shrink-0 text-[11px] font-semibold uppercase tracking-[.14em] text-[var(--muted)]">Steps</span>
      {steps.map((s, i) => {
        const isNext = s === next;
        return (
          <div key={s.n} className="flex shrink-0 items-center gap-1.5">
            <motion.button
              onClick={s.go}
              title={s.hint}
              animate={isNext ? { boxShadow: ['0 0 0 0 rgba(76,255,58,.0)', '0 0 0 4px rgba(76,255,58,.25)', '0 0 0 0 rgba(76,255,58,.0)'] } : undefined}
              transition={isNext ? { repeat: Infinity, duration: 1.8 } : undefined}
              className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[12.5px] font-medium transition hover:bg-white/10"
              style={
                s.done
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
      {next && (
        <span className="ml-3 shrink-0 text-[12px] text-[#b6ff9e]" data-testid="guide-next">
          Next: {next.hint}
        </span>
      )}
      {!next && <span className="ml-3 shrink-0 text-[12px] text-[#b6ff9e]">All steps done · export the report</span>}
    </div>
  );
}
