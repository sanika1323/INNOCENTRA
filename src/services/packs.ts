import { db, nowIso, type EntityRecord } from '@/data/db';
import { parseFrontMatter, segment, sha256 } from '@/core/segmenter';
import { groundFinding, verifyRefs } from '@/core/verifier';
import { slug } from '@/core/ids';
import type {
  CaseEvent,
  CaseKind,
  CaseRecord,
  CaseSource,
  CaseType,
  DocBasis,
  DocumentRecord,
  Finding,
  FindingCategory,
  FindingLabel,
  FindingType,
  Passage,
  PosterTheme,
  Priority,
  Relation,
  RelationKind,
  RelationProvenance,
  SourceRef,
} from '@/core/types';

/**
 * Case packs: the SAME data structures are used for sample cases and for cases created in the app.
 * A pack only adds curated people/objects, relations, dated milestones and illustrative findings,
 * each grounded in a verified quote from the pack's own documents.
 */

export const SAMPLE_PACKS = ['central-park-five', 'norfolk-four', 'pike'] as const;

type Q = { passageId: string; quote: string };
export interface PackManifest {
  version: number;
  id: string;
  title: string;
  caseRef: string;
  caseType: CaseType;
  kind: CaseKind;
  jurisdiction: string;
  year?: string;
  location?: string;
  tagline?: string;
  synopsis?: string;
  outcome?: string;
  theme?: PosterTheme;
  featured?: boolean;
  disclaimer?: string;
  sources?: CaseSource[];
  workingTheory: string;
  documents: string[];
  people?: { name: string; role: string; statementDocs?: string[]; claims: ({ topic: string; value: string } & Q)[] }[];
  objects?: { name: string; type: 'object' | 'record' | 'place'; role: string; refs: Q[] }[];
  events?: ({ date: string; dateText: string; label: string; kind: CaseEvent['kind']; lane?: CaseEvent['lane'] } & Q)[];
  relations?: { source: string; target: string; label: string; kind: RelationKind; provenance: RelationProvenance; directed: boolean; refs: Q[] }[];
  findings?: { type: FindingType; category: FindingCategory; priority: Priority; label: FindingLabel; title: string; explanation: string; question?: string; refs: Q[]; data?: Record<string, unknown> }[];
}

export interface PackRecords {
  caseRecord: CaseRecord;
  documents: DocumentRecord[];
  passages: Passage[];
  entities: EntityRecord[];
  events: CaseEvent[];
  relations: Relation[];
  findings: Finding[];
  dropped: string[]; // anything whose quote failed verification (tests assert this is empty)
}

/** "person:Antron McCray" → entity id; "doc:DL-01" → document id. */
export function nodeId(caseId: string, ref: string): string {
  const i = ref.indexOf(':');
  const type = ref.slice(0, i);
  const name = ref.slice(i + 1);
  if (type === 'doc') return `${caseId}:${name}`;
  return `${caseId}:${type}:${name.toLowerCase()}`;
}

/** Pure: builds every record of a pack from its manifest and raw document texts (unit-tested). */
export async function buildPack(m: PackManifest, texts: Record<string, string>, now = nowIso()): Promise<PackRecords> {
  const caseId = m.id;
  const dropped: string[] = [];
  const documents: DocumentRecord[] = [];
  const passages: Passage[] = [];
  const defaultBasis: DocBasis = m.kind === 'fictional' ? 'synthetic' : m.kind === 'user' ? 'user' : 'established';
  for (const file of m.documents) {
    const parsed = parseFrontMatter(texts[file]);
    const code = parsed.code!;
    const id = `${caseId}:${code}`;
    const ps = segment(caseId, id, code, parsed.body);
    passages.push(...ps);
    documents.push({
      id,
      caseId,
      code,
      title: parsed.title ?? file,
      kind: parsed.kind ?? 'other',
      author: parsed.author,
      date: parsed.date,
      basis: parsed.basis ?? defaultBasis,
      eventDate: parsed.eventDate,
      sha256: await sha256(parsed.body),
      text: parsed.body,
      pageCount: Math.max(1, ...ps.map((p) => p.page)),
      sourceFormat: 'txt',
      status: 'indexed',
      addedAt: now,
    });
  }
  const pmap = new Map(passages.map((p) => [p.id, p]));
  const ground = (q: Q, what: string): SourceRef | null => {
    const p = pmap.get(q.passageId);
    const [ref] = verifyRefs([{ passageId: q.passageId, documentId: p?.documentId ?? '', quote: q.quote, page: p?.page ?? 0, para: p?.para ?? 0 }], passages);
    if (!ref.verified) {
      dropped.push(`${what}: "${q.quote}" not found in ${q.passageId}`);
      return null;
    }
    return ref;
  };

  const entities: EntityRecord[] = [];
  for (const person of m.people ?? []) {
    const claims = person.claims
      .map((c) => {
        const ref = ground(c, `claim ${person.name}/${c.topic}`);
        return ref ? { topic: c.topic, value: c.value, ref } : null;
      })
      .filter((c): c is NonNullable<typeof c> => !!c);
    entities.push({
      id: nodeId(caseId, `person:${person.name}`),
      caseId,
      name: person.name,
      type: 'person',
      role: person.role,
      statementDocs: (person.statementDocs ?? []).map((c) => `${caseId}:${c}`),
      claims,
      refs: claims.map((c) => c.ref),
      origin: 'curated',
    });
  }
  for (const o of m.objects ?? []) {
    const refs = o.refs.map((q) => ground(q, `object ${o.name}`)).filter((r): r is SourceRef => !!r);
    entities.push({ id: nodeId(caseId, `${o.type}:${o.name}`), caseId, name: o.name, type: o.type, role: o.role, refs, origin: 'curated' });
  }

  const events: CaseEvent[] = [];
  for (const e of m.events ?? []) {
    const ref = ground(e, `event ${e.label}`);
    if (!ref) continue;
    events.push({
      id: `cur:${caseId}:${e.date}:${slug(e.label)}`,
      caseId,
      documentId: ref.documentId,
      code: ref.passageId.split('·')[0],
      kind: e.kind,
      label: e.label,
      timeText: e.dateText,
      minutes: null,
      certainty: 'exact',
      date: e.date,
      dateText: e.dateText,
      lane: e.lane,
      refs: [ref],
      origin: 'curated',
    });
  }

  const ids = new Set([...entities.map((e) => e.id), ...documents.map((d) => d.id)]);
  const relations: Relation[] = [];
  for (const r of m.relations ?? []) {
    const source = nodeId(caseId, r.source);
    const target = nodeId(caseId, r.target);
    if (!ids.has(source) || !ids.has(target)) {
      dropped.push(`relation ${r.source} → ${r.target}: unknown node`);
      continue;
    }
    const refs = r.refs.map((q) => ground(q, `relation ${r.label}`)).filter((x): x is SourceRef => !!x);
    if (!refs.length && r.provenance !== 'illustrative') continue; // ungrounded links are never drawn as documented
    relations.push({
      id: `rel:${slug(r.source)}>${slug(r.label)}>${slug(r.target)}`,
      caseId,
      source,
      target,
      label: r.label,
      kind: r.kind,
      provenance: r.provenance,
      basis: refs.length ? `quoted in ${refs.map((x) => x.passageId).join(', ')}` : 'illustrative, no direct source',
      refs,
      directed: r.directed,
    });
  }

  const findings: Finding[] = (m.findings ?? []).map((f) =>
    groundFinding(
      {
        id: `CUR:${caseId}:${slug(f.title)}`,
        caseId,
        type: f.type,
        label: f.label,
        title: f.title,
        explanation: f.explanation,
        question: f.question,
        refs: f.refs.map((q) => {
          const p = pmap.get(q.passageId);
          return { passageId: q.passageId, documentId: p?.documentId ?? '', quote: q.quote, page: p?.page ?? 0, para: p?.para ?? 0 };
        }),
        origin: 'curated',
        category: f.category,
        priority: f.priority,
        data: f.data,
        createdAt: now,
      },
      passages,
    ),
  );
  findings.forEach((f) => f.refs.forEach((r) => !r.verified && dropped.push(`finding ${f.title}: "${r.quote}"`)));

  const caseRecord: CaseRecord = {
    id: caseId,
    title: m.title,
    caseRef: m.caseRef,
    caseType: m.caseType,
    jurisdiction: m.jurisdiction,
    workingTheory: m.workingTheory,
    isSynthetic: m.kind !== 'user',
    privacyMode: 'ask',
    createdAt: now,
    updatedAt: now,
    kind: m.kind,
    year: m.year,
    location: m.location,
    tagline: m.tagline,
    synopsis: m.synopsis,
    outcome: m.outcome,
    theme: m.theme,
    featured: m.featured,
    sources: m.sources,
    disclaimer: m.disclaimer,
    packVersion: m.version,
  };
  return { caseRecord, documents, passages, entities, events, relations, findings, dropped };
}

async function fetchPack(id: string): Promise<{ m: PackManifest; texts: Record<string, string> }> {
  const m = (await (await fetch(`/cases/${id}/manifest.json`)).json()) as PackManifest;
  const texts: Record<string, string> = {};
  await Promise.all(m.documents.map(async (f) => (texts[f] = await (await fetch(`/cases/${id}/${f}`)).text())));
  return { m, texts };
}

/** Installs (or upgrades) a sample pack. Reviewer decisions and the audit trail are always preserved. */
export async function installPack(id: string): Promise<CaseRecord> {
  const { m, texts } = await fetchPack(id);
  const existing = await db.cases.get(m.id);
  if (existing && existing.packVersion === m.version) return existing;
  const rec = await buildPack(m, texts);
  if (rec.dropped.length) console.warn(`[INNOCENTRA] pack ${id}: ungrounded items skipped`, rec.dropped);
  const tables = [db.cases, db.documents, db.passages, db.events, db.findings, db.entities, db.relations, db.summaries];
  await db.transaction('rw', tables, async () => {
    if (existing) {
      for (const t of [db.documents, db.passages, db.events, db.findings, db.entities, db.relations] as const)
        await (t as typeof db.documents).where('caseId').equals(m.id).delete();
    }
    await db.cases.put({ ...rec.caseRecord, privacyMode: existing?.privacyMode ?? (m.kind === 'historical' ? 'auto' : 'ask'), createdAt: existing?.createdAt ?? rec.caseRecord.createdAt, lastOpenedAt: existing?.lastOpenedAt });
    await db.documents.bulkPut(rec.documents);
    await db.passages.bulkPut(rec.passages);
    await db.entities.bulkPut(rec.entities);
    await db.events.bulkPut(rec.events);
    await db.relations.bulkPut(rec.relations);
    await db.findings.bulkPut(rec.findings);
  });
  const { recomputeCase } = await import('./analysis');
  await recomputeCase(m.id);
  return (await db.cases.get(m.id))!;
}

let seeding: Promise<void> | null = null;
/** Preloads every sample case once per app start (no-op when already current). */
export function seedSamples(): Promise<void> {
  seeding ??= (async () => {
    // public-record samples default to SDK hybrid inference (PREFER_ON_DEVICE); synthetic Pike keeps the Privacy Gate demo
    if (!(await db.settings.get('privacy-auto-v1'))) {
      await db.cases.where('id').anyOf('central-park-five', 'norfolk-four').modify((c) => {
        if (c.privacyMode === 'ask') c.privacyMode = 'auto';
      });
      await db.settings.put({ key: 'privacy-auto-v1', value: true });
    }
    for (const id of SAMPLE_PACKS) {
      try {
        await installPack(id);
      } catch (e) {
        console.warn(`[INNOCENTRA] could not install sample ${id}`, e);
      }
    }
  })();
  return seeding;
}
