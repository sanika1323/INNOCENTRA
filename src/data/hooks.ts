import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from './db';
import { currentDecision } from '@/services/review';
import type { Decision, Finding } from '@/core/types';

export const useCases = () => useLiveQuery(() => db.cases.orderBy('updatedAt').reverse().toArray(), [], undefined);
export const useCase = (id?: string) => useLiveQuery(() => (id ? db.cases.get(id) : undefined), [id]);
export const useDocuments = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.documents.where('caseId').equals(caseId).sortBy('code') : []), [caseId], undefined);
export const usePassages = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.passages.where('caseId').equals(caseId).toArray() : []), [caseId], undefined);
export const useDocPassages = (docId?: string | null) =>
  useLiveQuery(
    async () => {
      if (!docId) return [];
      const ps = await db.passages.where('documentId').equals(docId).toArray();
      return ps.sort((a, b) => a.page - b.page || a.para - b.para);
    },
    [docId],
    undefined,
  );
export const useEvents = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.events.where('caseId').equals(caseId).toArray() : []), [caseId], undefined);
export const useFindings = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.findings.where('caseId').equals(caseId).toArray() : []), [caseId], undefined);
export const useDecisions = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.decisions.where('caseId').equals(caseId).sortBy('createdAt') : []), [caseId], undefined);
export const useEntities = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.entities.where('caseId').equals(caseId).toArray() : []), [caseId], undefined);
export const useSummary = (docId?: string | null) => useLiveQuery(() => (docId ? db.summaries.get(docId) : undefined), [docId]);
export const useJobs = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.jobs.where('caseId').equals(caseId).reverse().sortBy('startedAt') : []), [caseId], undefined);
export const useLedger = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.ledger.where('caseId').equals(caseId).reverse().sortBy('at') : []), [caseId], undefined);

const TYPE_ORDER: Record<Finding['type'], number> = { TIME: 0, MISSING: 1, LEAD: 2, DIFF: 3 };

/** Findings joined with their current human decision, ordered for review (unreviewed conflicts first). */
export function useReviewQueue(caseId?: string) {
  const findings = useFindings(caseId);
  const decisions = useDecisions(caseId);
  return useMemo(() => {
    if (!findings || !decisions) return undefined;
    return findings
      .map((f) => ({ finding: f, decision: currentDecision(decisions as Decision[], f.id) }))
      .sort(
        (a, b) =>
          Number(!!a.decision) - Number(!!b.decision) ||
          TYPE_ORDER[a.finding.type] - TYPE_ORDER[b.finding.type] ||
          a.finding.title.localeCompare(b.finding.title),
      );
  }, [findings, decisions]);
}

export interface CaseStats {
  docs: number;
  people: number;
  events: number;
  findings: number;
  reviewed: number;
  contradictions: number;
  overlooked: number;
  supports: number;
  contradicts: number;
}

/** Compact metrics for every case (cards, landing, discovery). */
export function useAllCaseStats() {
  return useLiveQuery(async () => {
    const { categoryOf } = await import('@/core/categories');
    const [docs, findings, decisions, entities, events, relations] = await Promise.all([
      db.documents.toArray(),
      db.findings.toArray(),
      db.decisions.toArray(),
      db.entities.toArray(),
      db.events.toArray(),
      db.relations.toArray(),
    ]);
    const out: Record<string, CaseStats> = {};
    const get = (id: string) => (out[id] ??= { docs: 0, people: 0, events: 0, findings: 0, reviewed: 0, contradictions: 0, overlooked: 0, supports: 0, contradicts: 0 });
    docs.forEach((d) => get(d.caseId).docs++);
    entities.forEach((e) => e.type === 'person' && get(e.caseId).people++);
    events.forEach((e) => get(e.caseId).events++);
    relations.forEach((r) => (r.kind === 'supports' ? get(r.caseId).supports++ : r.kind === 'contradicts' ? get(r.caseId).contradicts++ : 0));
    for (const f of findings) {
      const s = get(f.caseId);
      s.findings++;
      if (currentDecision(decisions as Decision[], f.id)) s.reviewed++;
      const c = categoryOf(f);
      if (c === 'contradiction') s.contradictions++;
      if (c === 'overlooked') s.overlooked++;
    }
    return out;
  }, []);
}

export const useRelations = (caseId?: string) =>
  useLiveQuery(() => (caseId ? db.relations.where('caseId').equals(caseId).toArray() : []), [caseId], undefined);
