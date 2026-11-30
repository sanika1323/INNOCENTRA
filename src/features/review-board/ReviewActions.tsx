import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import type { Decision, DecisionValue, Finding } from '@/core/types';
import { decide, currentDecision } from '@/services/review';
import { useAuth } from '@/services/auth';
import { canConfirm } from '@/core/verifier';
import { useInvestigation } from '@/store/investigation.store';
import { Icon } from '@/components/shared/Icon';

const ACTIONS: { v: DecisionValue; label: string; sub: string; icon: string; color: string }[] = [
  { v: 'confirmed', label: 'Confirm', sub: 'relevant', icon: 'check', color: 'var(--green)' },
  { v: 'rejected', label: 'Reject', sub: 'not relevant', icon: 'x', color: '#ff9aa2' },
  { v: 'needs_review', label: 'Needs review', sub: 'follow-up', icon: 'flag', color: 'var(--amber)' },
  { v: 'resolved', label: 'Resolved', sub: 'answered', icon: 'check', color: '#9ad7ff' },
];

/** Human zone. Decisions are shown as saved only after the store (Firestore or IndexedDB) confirms. */
export function ReviewActions({ finding, decisions, compact }: { finding: Finding; decisions: Decision[]; compact?: boolean }) {
  const reviewer = useAuth((s) => s.reviewer);
  const setAttach = useInvestigation((s) => s.setAttachMode);
  const attachMode = useInvestigation((s) => s.attachMode);
  const [rationale, setRationale] = useState('');
  const [justSaved, setJustSaved] = useState<string | null>(null);
  const current = currentDecision(decisions, finding.id);
  const history = decisions.filter((d) => d.targetId === finding.id).slice().reverse();
  const m = useMutation({
    mutationFn: (v: DecisionValue | 'undo') => decide({ caseId: finding.caseId, targetType: 'finding', targetId: finding.id, decision: v, rationale, reviewer: reviewer!, finding }),
    onSuccess: (d) => {
      setRationale('');
      setJustSaved(d.id);
      setTimeout(() => setJustSaved(null), 1600);
    },
  });
  const confirmable = canConfirm(finding);
  return (
    <div className="human-surface rounded-2xl p-4" data-testid="human-zone">
      <div className="flex items-center justify-between">
        <span className="eyebrow" style={{ color: 'var(--green)' }}>
          Human decision
        </span>
        <AnimatePresence>
          {justSaved && (
            <motion.span initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="mono text-[11px] text-[var(--green)]" data-testid="saved">
              ✓ saved{current?.syncedTo === 'firestore' ? ' to Firestore' : ' on device'}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      {current ? (
        <div className="mt-2 text-[13px]">
          <b>{ACTIONS.find((a) => a.v === current.decision)?.label}</b> by {current.reviewerName}
          <span className="mono text-[11px] text-[var(--muted)]"> · {current.createdAt.slice(0, 16).replace('T', ' ')}</span>
          {current.rationale && <div className="mt-1 text-[12.5px] text-[var(--muted)]">“{current.rationale}”</div>}
        </div>
      ) : (
        <div className="mt-1 text-[12.5px] text-[var(--muted)]">Review required. The AI suggestion above is not a decision.</div>
      )}
      <textarea
        className="field mt-3 min-h-[56px] text-[13px]"
        placeholder="Rationale (required for Reject / Needs review)"
        value={rationale}
        onChange={(e) => setRationale(e.target.value)}
        aria-label="Rationale"
      />
      <div className={`mt-2 grid gap-1.5 ${compact ? 'grid-cols-2' : 'grid-cols-4'}`}>
        {ACTIONS.map((a) => {
          const disabled = m.isPending || !reviewer || (a.v === 'confirmed' && !confirmable);
          return (
            <button
              key={a.v}
              className="btn flex-col items-start gap-0.5 py-2"
              disabled={disabled}
              style={current?.decision === a.v ? { borderColor: a.color, background: 'rgba(255,255,255,.04)' } : undefined}
              onClick={() => m.mutate(a.v)}
              title={a.v === 'confirmed' && !confirmable ? 'Attach a verified source first' : undefined}
              data-testid={`decide-${a.v}`}
            >
              <span className="inline-flex items-center gap-1.5" style={{ color: a.color }}>
                <Icon name={a.icon} size={13} /> {a.label}
              </span>
              <span className="mono text-[10px] text-[var(--muted)]">{a.sub}</span>
            </button>
          );
        })}
      </div>
      {!confirmable && (
        <button className="btn mt-2 w-full justify-center text-[12px]" onClick={() => setAttach(attachMode === finding.id ? null : finding.id)}>
          <Icon name="link" size={13} /> {attachMode === finding.id ? 'Cancel: select text in the document' : 'Attach a source passage'}
        </button>
      )}
      {m.isPending && <div className="mono mt-2 text-[11px] text-[var(--cyan)]">saving…</div>}
      {m.error && <div className="mt-2 text-[12px] text-[var(--red)]">{(m.error as Error).message}</div>}
      {current && (
        <button className="btn-ghost mono mt-2 inline-flex items-center gap-1 rounded px-1 text-[11px] text-[var(--muted)]" disabled={m.isPending} onClick={() => m.mutate('undo')}>
          <Icon name="undo" size={12} /> undo
        </button>
      )}
      {history.length > 0 && (
        <details className="mt-3">
          <summary className="eyebrow cursor-pointer">Audit history · {history.length} (append-only)</summary>
          <ol className="mt-2 space-y-1">
            {history.map((h) => (
              <li key={h.id} className="mono text-[10.5px] text-[var(--muted)]">
                {h.createdAt.slice(0, 19).replace('T', ' ')} · {h.reviewerName} · {h.decision}
                {h.rationale ? ` · “${h.rationale}”` : ''} · {h.syncedTo}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
