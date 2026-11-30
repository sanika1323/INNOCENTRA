import { db, nowIso, uid } from '@/data/db';
import { canConfirm } from '@/core/verifier';
import type { AuxDecision, Decision, DecisionTarget, DecisionValue, Finding } from '@/core/types';
import type { Reviewer } from './auth';
import { appendAudit, appendDecision, fetchDecisions } from './firestore';
import { firebase } from './firebase';

/** Current state of a target = latest append-only entry; an 'undo' entry clears it. */
const STATUS = new Set(['confirmed', 'rejected', 'needs_review', 'resolved', 'undo']);

export function currentDecision(entries: Decision[], targetId: string): Decision | null {
  const list = entries.filter((d) => d.targetId === targetId && STATUS.has(d.decision)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const last = list[list.length - 1];
  return last && last.decision !== 'undo' ? last : null;
}

/** Flag state = latest flagged/unflagged entry. */
export function isFlagged(entries: Decision[], targetId: string): boolean {
  const last = entries.filter((d) => d.targetId === targetId && (d.decision === 'flagged' || d.decision === 'unflagged')).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  return last?.decision === 'flagged';
}

export const notesFor = (entries: Decision[], targetId: string) =>
  entries.filter((d) => d.targetId === targetId && d.decision === 'note').sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export class DecisionError extends Error {}

/**
 * Records a reviewer decision. With Firebase, resolves only after Firestore acknowledges the write
 * (server-confirmed state, per the UI spec); otherwise after the IndexedDB transaction commits.
 */
export async function decide(args: {
  caseId: string;
  targetType: DecisionTarget;
  targetId: string;
  decision: DecisionValue | 'undo' | AuxDecision;
  rationale?: string;
  reviewer: Reviewer;
  finding?: Finding;
}): Promise<Decision> {
  if (args.decision === 'confirmed' && args.finding && !canConfirm(args.finding))
    throw new DecisionError('Unverified findings cannot be confirmed until a source passage is attached.');
  if (args.decision === 'note' && !args.rationale?.trim()) throw new DecisionError('Write a note first.');
  if ((args.decision === 'rejected' || args.decision === 'needs_review') && !args.rationale?.trim() && args.targetType === 'finding')
    throw new DecisionError('Add a short rationale for Reject / Needs review.');
  const d: Decision = {
    id: uid(),
    caseId: args.caseId,
    targetType: args.targetType,
    targetId: args.targetId,
    decision: args.decision,
    rationale: args.rationale?.trim() || undefined,
    reviewerId: args.reviewer.uid,
    reviewerName: args.reviewer.name,
    createdAt: nowIso(),
    syncedTo: 'local',
  };
  if (firebase() && args.reviewer.mode === 'firebase') {
    // Resolves only on server acknowledgement; throws on rejection or after 15 s without an ack.
    d.id = await Promise.race([
      appendDecision(d),
      new Promise<never>((_, rej) =>
        setTimeout(() => rej(new DecisionError('Firestore did not confirm the write within 15 s (offline?). It is NOT shown as saved; it will sync if the connection returns.')), 15000),
      ),
    ]);
    d.syncedTo = 'firestore';
  }
  await db.decisions.add(d);
  return d;
}

/** Pulls decisions made on other devices (Firestore) into the local mirror. */
export async function syncDecisions(caseId: string): Promise<number> {
  if (!firebase()) return 0;
  const remote = await fetchDecisions(caseId);
  const local = new Set((await db.decisions.where('caseId').equals(caseId).primaryKeys()) as string[]);
  const fresh = remote.filter((r) => !local.has(r.id));
  await db.decisions.bulkPut(fresh);
  return fresh.length;
}

/** Non-decision actions (uploads, exports, AI runs). Best-effort and non-blocking: Firestore acks can be slow or offline. */
export async function audit(caseId: string, reviewer: Reviewer | null, action: string, detail: Record<string, unknown> = {}) {
  if (reviewer?.mode === 'firebase') void appendAudit(caseId, reviewer.uid, action, detail).catch(() => undefined);
}

/** Attaches a reviewer-selected source passage to a finding (turns UNVERIFIED into a reviewable item). */
export async function attachSource(finding: Finding, ref: Finding['refs'][number], reviewer: Reviewer) {
  const { groundFinding } = await import('@/core/verifier');
  const passages = await db.passages.where('caseId').equals(finding.caseId).toArray();
  const updated = groundFinding({ ...finding, refs: [...finding.refs, ref], origin: finding.origin }, passages);
  if (!updated.refs.at(-1)?.verified) throw new DecisionError('Selected text could not be verified against the passage.');
  await db.findings.put(updated);
  await audit(finding.caseId, reviewer, 'attach_source', { findingId: finding.id, passageId: ref.passageId });
  return updated;
}
