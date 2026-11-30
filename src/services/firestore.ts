import { addDoc, collection, doc, getDocs, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import type { CaseRecord, Decision } from '@/core/types';
import { firebase } from './firebase';

/**
 * Firestore holds ONLY case metadata, reviewer decisions and an action audit — never case text.
 * Paths: cases/{caseId}, cases/{caseId}/decisions/{id} (append-only), cases/{caseId}/audit/{id} (append-only).
 */

export const cloudEnabled = () => firebase() !== null;

export async function upsertCaseMeta(c: CaseRecord, ownerId: string, docCount: number): Promise<void> {
  const fb = firebase();
  if (!fb) return;
  await setDoc(
    doc(fb.db, 'cases', c.id),
    {
      ownerId,
      title: c.title,
      caseRef: c.caseRef,
      caseType: c.caseType,
      isSynthetic: c.isSynthetic,
      docCount,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

/** Resolves only after the server acknowledges the write. */
export async function appendDecision(d: Decision): Promise<string> {
  const fb = firebase();
  if (!fb) throw new Error('Firestore not configured');
  const ref = await addDoc(collection(fb.db, 'cases', d.caseId, 'decisions'), {
    targetType: d.targetType,
    targetId: d.targetId,
    decision: d.decision,
    rationale: d.rationale ?? null,
    reviewerId: d.reviewerId,
    reviewerName: d.reviewerName,
    clientCreatedAt: d.createdAt,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function appendAudit(caseId: string, actorId: string, action: string, detail: Record<string, unknown> = {}) {
  const fb = firebase();
  if (!fb) return;
  await addDoc(collection(fb.db, 'cases', caseId, 'audit'), { actorId, action, detail, at: serverTimestamp() });
}

export async function fetchDecisions(caseId: string): Promise<Decision[]> {
  const fb = firebase();
  if (!fb) return [];
  const snap = await getDocs(query(collection(fb.db, 'cases', caseId, 'decisions'), orderBy('createdAt', 'asc')));
  return snap.docs.map((s) => {
    const v = s.data();
    return {
      id: s.id,
      caseId,
      targetType: v.targetType,
      targetId: v.targetId,
      decision: v.decision,
      rationale: v.rationale ?? undefined,
      reviewerId: v.reviewerId,
      reviewerName: v.reviewerName,
      createdAt: v.clientCreatedAt,
      syncedTo: 'firestore',
    } satisfies Decision;
  });
}
