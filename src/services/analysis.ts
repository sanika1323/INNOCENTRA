import { db, nowIso, uid, type EntityRecord } from '@/data/db';
import { runRules } from '@/core/pipeline';
import { parseClock } from '@/core/timeExtract';
import { groundFinding, verifyRefs } from '@/core/verifier';
import type { RecordMention } from '@/core/missingRefs';
import type { CaseEvent, CaseRecord, DocumentRecord, Finding, Job, Passage, SourceRef } from '@/core/types';
import { chunkPassages, compareTask, extractTask, fairnessTask, summarizeTask } from '@/ai/tasks';
import { runLive } from '@/ai/runtime';
import { sha256 } from '@/core/segmenter';
import { useRuntime } from '@/store/runtime.store';

/* ---------------- jobs: every animation subscribes to these real records ---------------- */
async function startJob(caseId: string, kind: Job['kind'], message: string, documentId?: string): Promise<Job> {
  const j: Job = { id: uid(), caseId, documentId, kind, status: 'running', progress: 0, message, startedAt: nowIso() };
  await db.jobs.put(j);
  return j;
}
async function stepJob(j: Job, progress: number, message: string) {
  Object.assign(j, { progress, message });
  await db.jobs.update(j.id, { progress, message });
}
async function endJob(j: Job, status: 'done' | 'failed' | 'queued', message: string) {
  await db.jobs.update(j.id, { status, message, progress: status === 'done' ? 1 : j.progress, endedAt: nowIso() });
}

const toRef = (p: Map<string, Passage>, passageId: string, quote: string): SourceRef => {
  const ps = p.get(passageId);
  return { passageId, documentId: ps?.documentId ?? '', quote, page: ps?.page ?? 0, para: ps?.para ?? 0 };
};

const BANNED = /\b(guilty|innocent|lying|liar|credib\w*|verdict|convict\w*|acquit\w*|arrest\b)/i;

/* ---------------- deterministic recompute ---------------- */
export async function recomputeCase(caseId: string): Promise<void> {
  const [docs, passages, allEvents, entities] = await Promise.all([
    db.documents.where('caseId').equals(caseId).toArray(),
    db.passages.where('caseId').equals(caseId).toArray(),
    db.events.where('caseId').equals(caseId).toArray(),
    db.entities.where('caseId').equals(caseId).toArray(),
  ]);
  const aiEvents = allEvents.filter((e) => e.origin !== 'rules');
  const aiMentions: RecordMention[] = entities
    .filter((e) => e.type === 'record' && (e.origin === 'on_device' || e.origin === 'in_cloud') && e.refs[0]?.verified)
    .map((e) => {
      const name = e.name.toLowerCase();
      const key = /dash/.test(name) ? 'dashcam' : /body/.test(name) ? 'bodycam' : /cctv/.test(name) ? 'cctv' : /photo/.test(name) ? 'photographs' : /footage/.test(name) ? 'footage' : /video/.test(name) ? 'video' : /audio/.test(name) ? 'audio' : 'recording';
      const q = name.match(/\b(unit|car|camera|exhibit|item|badge)\s*#?\s*([0-9]+[a-z]?)\b/);
      return { key, qualifier: q ? `${q[1]} ${q[2]}` : undefined, name: e.name, ref: e.refs[0], negated: false };
    });
  const { events, findings } = runRules(caseId, docs, passages, aiEvents, aiMentions);
  const existing = await db.findings.where('caseId').equals(caseId).toArray();
  const ruleIds = new Set(findings.map((f) => f.id));
  const staleRule = existing.filter((f) => f.origin === 'rules' && !ruleIds.has(f.id)).map((f) => [caseId, f.id] as [string, string]);
  const aiFindings = existing.filter((f) => f.origin !== 'rules').map((f) => groundFinding(f, passages));
  const keep = new Map(existing.map((f) => [f.id, f.createdAt]));
  await db.transaction('rw', db.events, db.findings, async () => {
    await db.events.where('caseId').equals(caseId).filter((e) => e.origin === 'rules').delete();
    await db.events.bulkPut(events.filter((e) => e.origin === 'rules'));
    await db.findings.bulkDelete(staleRule);
    await db.findings.bulkPut([...findings.map((f) => ({ ...f, createdAt: keep.get(f.id) ?? f.createdAt })), ...aiFindings]);
  });
  // Rules-derived people: document authors (from document metadata, not inferred).
  const people: EntityRecord[] = docs
    .filter((d) => d.author && (d.kind === 'witness_statement' || d.kind === 'incident_report'))
    .map((d) => {
      const name = d.author!.split(',')[0].trim();
      return { id: `${caseId}:person:${name.toLowerCase()}`, caseId, name, type: 'person', refs: [], origin: 'rules' };
    });
  await db.entities.bulkPut(people.filter((p) => !entities.some((e) => e.id === p.id && e.origin !== 'rules')));
}

/* ---------------- per-document analysis (local lane) ---------------- */
export async function analyzeDocument(c: CaseRecord, doc: DocumentRecord): Promise<{ notes: string[] }> {
  const rt = useRuntime.getState();
  const notes: string[] = [];
  const passages = await db.passages.where('documentId').equals(doc.id).sortBy('para');
  passages.sort((a, b) => a.page - b.page || a.para - b.para);
  const map = new Map(passages.map((p) => [p.id, p]));
  const job = await startJob(c.id, 'analyze', `Analysing ${doc.code}`, doc.id);
  await db.documents.update(doc.id, { status: 'analyzing' });
  try {
    await stepJob(job, 0.05, 'Deterministic extraction');
    await recomputeCase(c.id);
    const chunks = chunkPassages(passages);
    const total = 1 + chunks.length;
    // 1) summary
    await stepJob(job, 0.1, `Summarising ${doc.code}`);
    const sum = await runLive(c.id, c.privacyMode, summarizeTask(doc, passages));
    if (sum.status === 'ok') {
      const claims = sum.value.claims.map((cl) => ({ text: cl.text, ref: verifyRefs([toRef(map, cl.passageId, cl.quote)], passages)[0] }));
      const verified = claims.filter((cl) => cl.ref.verified);
      if (verified.length < claims.length) notes.push(`${claims.length - verified.length} summary claim(s) dropped: quote not found in source`);
      await db.summaries.put({ documentId: doc.id, claims: verified, origin: sum.source, createdAt: nowIso() });
    } else notes.push(`Summary: ${sum.reason}`);
    await stepJob(job, 1 / total, `Summary ${sum.status}`);

    // 2) extraction per chunk
    let aiOk = sum.status === 'ok';
    for (let i = 0; i < chunks.length; i++) {
      await stepJob(job, (1 + i) / total, `Extracting events · part ${i + 1}/${chunks.length}`);
      const ex = await runLive(c.id, c.privacyMode, extractTask(doc, chunks[i], i + 1));
      if (ex.status !== 'ok') {
        notes.push(`Extraction: ${ex.reason}`);
        continue;
      }
      aiOk = true;
      const origin = ex.source;
      const evs: CaseEvent[] = [];
      for (const e of ex.value.events) {
        const ref = verifyRefs([toRef(map, e.passageId, e.quote)], passages)[0];
        if (!ref.verified) continue;
        const t = parseClock(e.timeText, doc.text);
        if (!t) continue;
        evs.push({
          id: `ai:${ref.passageId}:${e.timeText}`,
          caseId: c.id,
          documentId: doc.id,
          code: doc.code,
          kind: e.kind,
          label: e.label.slice(0, 60),
          timeText: e.timeText,
          minutes: t.minutes,
          certainty: t.certainty,
          assumption: t.assumption,
          refs: [ref],
          origin,
        });
      }
      const ents: EntityRecord[] = [];
      for (const en of ex.value.entities) {
        const ref = verifyRefs([toRef(map, en.passageId, en.quote)], passages)[0];
        if (!ref.verified || !ref.quote.toLowerCase().includes(en.name.toLowerCase().split(' ')[0])) continue;
        ents.push({ id: `${c.id}:${en.type}:${en.name.toLowerCase()}`, caseId: c.id, name: en.name, type: en.type, refs: [ref], origin });
      }
      for (const r of ex.value.records) {
        const ref = verifyRefs([toRef(map, r.passageId, r.quote)], passages)[0];
        if (!ref.verified) continue;
        ents.push({ id: `${c.id}:record:${r.name.toLowerCase()}`, caseId: c.id, name: r.name, type: 'record', refs: [ref], origin });
      }
      // merge refs for entities seen in several documents
      for (const en of ents) {
        const prev = await db.entities.get(en.id);
        if (prev) en.refs = dedupeRefs([...prev.refs, ...en.refs]);
      }
      await db.events.bulkPut(evs);
      await db.entities.bulkPut(ents);
    }
    await stepJob(job, 0.95, 'Re-running deterministic rules');
    await recomputeCase(c.id);
    // "analyzed" only when an AI pass actually completed; otherwise the document stays "indexed" (rules ran).
    await db.documents.update(doc.id, { status: aiOk ? 'analyzed' : 'indexed' });
    await endJob(job, aiOk ? 'done' : 'failed', notes.length ? `${doc.code}: ${[...new Set(notes)].join(' · ')}` : `${doc.code} analysed`);
    rt.pulse('analyzed', doc.id);
  } catch (e) {
    await db.documents.update(doc.id, { status: 'failed' });
    await endJob(job, 'failed', (e as Error).message);
    throw e;
  }
  return { notes };
}

const dedupeRefs = (refs: SourceRef[]) => {
  const seen = new Set<string>();
  return refs.filter((r) => (seen.has(r.passageId) ? false : (seen.add(r.passageId), true)));
};

/* ---------------- cross-document tasks (cloud lane) ---------------- */
export async function runComparison(c: CaseRecord): Promise<{ added: number; status: string; reason: string }> {
  const docs = (await db.documents.where('caseId').equals(c.id).toArray()).filter((d) =>
    ['witness_statement', 'incident_report', 'call_transcript'].includes(d.kind),
  );
  const ids = new Set(docs.map((d) => d.id));
  const passages = (await db.passages.where('caseId').equals(c.id).toArray()).filter((p) => ids.has(p.documentId));
  const all = await db.passages.where('caseId').equals(c.id).toArray();
  const map = new Map(all.map((p) => [p.id, p]));
  const job = await startJob(c.id, 'compare', 'Comparing statements');
  const r = await runLive(c.id, c.privacyMode, compareTask(sortPassages(passages), docs));
  if (r.status !== 'ok') {
    await endJob(job, r.status === 'queued' ? 'queued' : 'failed', r.reason);
    return { added: 0, status: r.status, reason: r.reason };
  }
  const findings: Finding[] = [];
  for (const d of r.value.differences) {
    if (BANNED.test(d.topic + d.note)) continue;
    if (d.a.passageId.split('·')[0] === d.b.passageId.split('·')[0]) continue;
    const f: Finding = {
      id: `DIFF:${(await sha256(d.topic.toLowerCase() + d.a.passageId + d.b.passageId)).slice(0, 16)}`,
      caseId: c.id,
      type: 'DIFF',
      label: 'UNVERIFIED',
      title: d.topic.split(/\s+/).slice(0, 8).join(' '),
      explanation: d.note,
      question: 'Do other records resolve this difference?',
      refs: [toRef(map, d.a.passageId, d.a.quote), toRef(map, d.b.passageId, d.b.quote)],
      origin: r.source,
      category: 'contradiction',
      createdAt: nowIso(),
    };
    findings.push(groundFinding(f, all));
  }
  await db.findings.bulkPut(findings);
  await endJob(job, 'done', `${findings.length} statement difference(s) · ${r.source}`);
  useRuntime.getState().pulse('findings');
  return { added: findings.length, status: 'ok', reason: r.reason };
}

export async function runFairnessReview(c: CaseRecord): Promise<{ added: number; status: string; reason: string }> {
  const all = sortPassages(await db.passages.where('caseId').equals(c.id).toArray());
  const map = new Map(all.map((p) => [p.id, p]));
  const job = await startJob(c.id, 'fairness', 'Fairness review');
  const r = await runLive(c.id, c.privacyMode, fairnessTask(c, all));
  if (r.status !== 'ok') {
    await endJob(job, r.status === 'queued' ? 'queued' : 'failed', r.reason);
    return { added: 0, status: r.status, reason: r.reason };
  }
  const findings: Finding[] = [];
  for (const it of r.value.items) {
    if (BANNED.test(it.title + it.question)) continue;
    const f: Finding = {
      id: `FAIR:${(await sha256(it.title.toLowerCase())).slice(0, 16)}`,
      caseId: c.id,
      type: it.kind === 'inconsistency' ? 'DIFF' : 'LEAD',
      label: 'UNVERIFIED',
      title: it.title.split(/\s+/).slice(0, 8).join(' '),
      explanation: it.question,
      question: it.question,
      refs: it.basis.map((b) => toRef(map, b.passageId, b.quote)),
      origin: r.source,
      category: it.kind === 'alternative_lead' ? 'alternative' : it.kind === 'gap' ? 'unresolved' : 'contradiction',
      data: { kind: it.kind },
      createdAt: nowIso(),
    };
    findings.push(groundFinding(f, all));
  }
  await db.findings.bulkPut(findings);
  await endJob(job, 'done', `${findings.length} review question(s) · ${r.source}`);
  useRuntime.getState().pulse('findings');
  return { added: findings.length, status: 'ok', reason: r.reason };
}

export const sortPassages = (ps: Passage[]) =>
  [...ps].sort((a, b) => a.code.localeCompare(b.code) || a.page - b.page || a.para - b.para);
