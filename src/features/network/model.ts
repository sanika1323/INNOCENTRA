import type { CaseEvent, Decision, DocumentRecord, Finding, Passage, Relation, RelationKind, RelationProvenance, SourceRef } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { currentDecision } from '@/services/review';
import { fmtMinutes } from '@/core/timeExtract';
import { titleOf } from '@/features/story/storyModel';

export type NetNodeType = 'person' | 'witness' | 'evidence' | 'location' | 'event';

export interface NetNode {
  id: string;
  type: NetNodeType;
  label: string;
  sub: string; // role / kind / time
  refs: SourceRef[];
  entity?: EntityRecord;
  documentId?: string;
  event?: CaseEvent;
}

export interface NetEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  kind: RelationKind; // relative to the original investigation theory
  provenance: RelationProvenance | 'confirmed';
  basis: string;
  refs: SourceRef[];
  directed: boolean;
  rejected: boolean;
}

const WITNESS_ROLE = /witness|clerk|passer|neighbor|caller/i;

function personType(e: EntityRecord, docs: DocumentRecord[]): NetNodeType {
  if (e.role && WITNESS_ROLE.test(e.role)) return 'witness';
  if (!e.role && docs.some((d) => d.kind === 'witness_statement' && d.author?.split(',')[0].trim() === e.name)) return 'witness';
  return 'person';
}

/**
 * Builds the Evidence Network from the SAME records every case uses. Every edge is grounded in a
 * verified quote (documented), produced by AI with a verified quote (ai_suggested), or explicitly
 * marked illustrative. Reviewer decisions on edges upgrade them to "confirmed" or hide them.
 */
export function buildNetwork(args: {
  docs: DocumentRecord[];
  entities: EntityRecord[];
  events: CaseEvent[];
  relations: Relation[];
  findings: Finding[];
  decisions: Decision[];
  passages?: Passage[];
}): { nodes: NetNode[]; edges: NetEdge[] } {
  const { docs, entities, events, relations, findings, decisions } = args;
  const passageText = new Map((args.passages ?? []).map((p) => [p.id, p.text]));
  const nodes = new Map<string, NetNode>();
  const edges: NetEdge[] = [];
  const docById = new Map(docs.map((d) => [d.id, d]));

  const linked = (a: string, b: string) => edges.some((x) => (x.source === a && x.target === b) || (x.source === b && x.target === a));
  const addEdge = (e: Omit<NetEdge, 'rejected' | 'provenance'> & { provenance: RelationProvenance }, unlessLinked = false) => {
    if (!nodes.has(e.source) || !nodes.has(e.target) || e.source === e.target) return;
    if (unlessLinked && linked(e.source, e.target)) return;
    if (edges.some((x) => x.source === e.source && x.target === e.target && x.label === e.label)) return;
    const d = currentDecision(decisions, e.id);
    edges.push({ ...e, provenance: d?.decision === 'confirmed' ? 'confirmed' : e.provenance, rejected: d?.decision === 'rejected' });
  };
  const ensureDoc = (docId: string) => {
    const d = docById.get(docId);
    if (!d) return null;
    if (!nodes.has(d.id)) nodes.set(d.id, { id: d.id, type: 'evidence', label: d.code, sub: d.title, refs: [], documentId: d.id });
    return d.id;
  };

  // people, witnesses, evidence objects, places
  for (const e of entities) {
    if (e.type === 'person') nodes.set(e.id, { id: e.id, type: personType(e, docs), label: e.name, sub: e.role ?? (e.origin === 'rules' ? 'author of a statement' : 'person (AI-extracted)'), refs: e.refs, entity: e });
    else if (e.type === 'place') nodes.set(e.id, { id: e.id, type: 'location', label: e.name, sub: e.role ?? 'location as written', refs: e.refs, entity: e });
    else nodes.set(e.id, { id: e.id, type: 'evidence', label: e.name, sub: e.role ?? (e.type === 'record' ? 'referenced record' : e.type), refs: e.refs, entity: e });
  }

  // curated / reviewer relations
  for (const r of relations) {
    if (r.source.split(':').length === 2) ensureDoc(r.source);
    if (r.target.split(':').length === 2) ensureDoc(r.target);
    addEdge({ id: r.id, source: r.source, target: r.target, label: r.label, kind: r.kind, provenance: r.provenance, basis: r.basis, refs: r.refs, directed: r.directed });
  }

  // authors of statements (document metadata)
  const authorOf = (docId: string) => {
    const d = docById.get(docId);
    const name = d?.author?.split(',')[0].trim().toLowerCase();
    return entities.find((e) => e.type === 'person' && (e.statementDocs?.includes(docId) || e.name.toLowerCase() === name));
  };

  // events: linked to the people they name, otherwise to the person whose statement records them
  const people = entities.filter((e) => e.type === 'person');
  for (const ev of events) {
    if (ev.minutes == null && !ev.date) continue;
    const id = `ev:${ev.id}`;
    const when = ev.dateText ?? (ev.minutes != null ? `${ev.certainty === 'approx' ? '~' : ''}${fmtMinutes(ev.minutes)}` : ev.timeText);
    nodes.set(id, { id, type: 'event', label: ev.label === 'Event' || ev.label === 'Incident' ? `${titleOf(ev, passageText.get(ev.refs[0]?.passageId) ?? '')} · ${ev.code}` : ev.label, sub: when, refs: ev.refs, event: ev, documentId: ev.documentId });
    // match against the whole cited paragraph (names often sit outside the quoted clause)
    const text = passageText.get(ev.refs[0]?.passageId) ?? ev.refs[0]?.quote ?? '';
    const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const namedPeople = people.filter((p) => {
      const last = p.name.split(' ').filter((w) => w.length > 2 && !/^(jr\.?|officer|r\.)$/i.test(w)).at(-1);
      return last && new RegExp(`\\b${esc(last)}\\b`, 'i').test(text);
    });
    const namedThings = entities.filter((e) => {
      if (e.type === 'person') return false;
      const words = e.name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
      return words.length > 0 && words.every((w) => text.toLowerCase().includes(w));
    });
    const named = [...namedPeople, ...namedThings];
    const prov: RelationProvenance = ev.origin === 'on_device' || ev.origin === 'in_cloud' ? 'ai_suggested' : 'documented';
    if (named.length) named.slice(0, 3).forEach((p) => addEdge({ id: `e:inv:${p.id}:${id}`, source: p.id, target: id, label: 'named in', kind: 'neutral', provenance: prov, basis: `name appears in ${ev.refs[0]?.passageId}`, refs: ev.refs, directed: true }));
    else {
      const author = authorOf(ev.documentId);
      if (author) addEdge({ id: `e:states:${author.id}:${id}`, source: author.id, target: id, label: 'states time', kind: 'neutral', provenance: prov, basis: `recorded in ${ev.refs[0]?.passageId}`, refs: ev.refs, directed: true });
      else {
        const docId = ensureDoc(ev.documentId);
        if (docId) addEdge({ id: `e:rec:${docId}:${id}`, source: docId, target: id, label: 'records', kind: 'neutral', provenance: prov, basis: `recorded in ${ev.refs[0]?.passageId}`, refs: ev.refs, directed: true });
      }
    }
  }

  // findings → conflict edges, leads and missing records
  const evByPassage = (pid: string) => [...nodes.values()].find((n) => n.type === 'event' && n.event?.refs[0]?.passageId === pid);
  for (const f of findings) {
    if (f.type === 'TIME' && f.refs.length >= 2) {
      const a = evByPassage(f.refs[0].passageId);
      const b = evByPassage(f.refs[f.refs.length - 1].passageId);
      if (a && b) addEdge({ id: `e:conflict:${f.id}`, source: a.id, target: b.id, label: f.id.startsWith('SEQ') ? 'out of sequence' : `differs ~${(f.data as { diffMin?: number })?.diffMin ?? '?'} min`, kind: 'contradicts', provenance: 'documented', basis: f.title, refs: f.refs, directed: false });
    }
    if (f.origin === 'rules' && f.type === 'LEAD') {
      const subject = String((f.data as { subject?: string })?.subject ?? f.title);
      const id = `lead:${f.id}`;
      const existing = [...nodes.values()].find((n) => n.type === 'evidence' && n.label.toLowerCase() === subject.toLowerCase());
      const nid = existing?.id ?? id;
      if (!existing) nodes.set(id, { id, type: 'evidence', label: subject.replace(/^./, (c) => c.toUpperCase()), sub: 'single-source mention', refs: f.refs });
      const author = authorOf(f.refs[0]?.documentId ?? '');
      if (author) addEdge({ id: `e:lead:${f.id}`, source: nid, target: author.id, label: 'mentioned only by', kind: 'contradicts', provenance: 'documented', basis: f.explanation, refs: f.refs, directed: true }, true);
    }
    if (f.origin === 'rules' && f.type === 'MISSING') {
      const record = String((f.data as { record?: string })?.record ?? f.title);
      const existing = [...nodes.values()].find((n) => n.type === 'evidence' && n.label.toLowerCase() === record.toLowerCase());
      const nid = existing?.id ?? `missing:${f.id}`;
      if (!existing) nodes.set(nid, { id: nid, type: 'evidence', label: record, sub: 'referenced, not disclosed', refs: f.refs });
      const author = authorOf(f.refs[0]?.documentId ?? '');
      if (author) addEdge({ id: `e:missing:${f.id}`, source: author.id, target: nid, label: 'cites (not disclosed)', kind: 'contradicts', provenance: 'documented', basis: f.explanation, refs: f.refs, directed: true }, true);
    }
  }

  // AI-extracted entities with no curated edge: link to the documents' authors that mention them
  for (const e of entities.filter((x) => x.origin === 'on_device' || x.origin === 'in_cloud')) {
    for (const r of e.refs) {
      const author = authorOf(r.documentId);
      const target = author?.id ?? ensureDoc(r.documentId);
      if (target) addEdge({ id: `e:ai:${e.id}:${r.passageId}`, source: target, target: e.id, label: 'mentions', kind: 'neutral', provenance: 'ai_suggested', basis: `AI-extracted, quote verified in ${r.passageId}`, refs: [r], directed: true });
    }
  }

  // drop isolated documents (keeps the canvas focused); keep everything else
  const touched = new Set(edges.flatMap((e) => [e.source, e.target]));
  const out = [...nodes.values()].filter((n) => touched.has(n.id) || n.type !== 'evidence' || !n.documentId);
  return { nodes: out, edges };
}

/** BFS: nodes within `depth` hops and the edges between them. */
export function neighbourhood(start: string, edges: NetEdge[], depth = 2) {
  const dist = new Map<string, number>([[start, 0]]);
  let frontier = [start];
  for (let d = 1; d <= depth; d++) {
    const next: string[] = [];
    for (const n of frontier)
      for (const e of edges) {
        const o = e.source === n ? e.target : e.target === n ? e.source : null;
        if (o && !dist.has(o)) {
          dist.set(o, d);
          next.push(o);
        }
      }
    frontier = next;
  }
  const edgeIds = new Set(edges.filter((e) => dist.has(e.source) && dist.has(e.target) && Math.min(dist.get(e.source)!, dist.get(e.target)!) < depth).map((e) => e.id));
  return { dist, edgeIds };
}

/** Shortest investigation path between two nodes (undirected). */
export function shortestPath(a: string, b: string, edges: NetEdge[]): { nodes: string[]; edgeIds: string[] } | null {
  const prev = new Map<string, { n: string; e: string }>();
  const seen = new Set([a]);
  const q = [a];
  while (q.length) {
    const n = q.shift()!;
    if (n === b) break;
    for (const e of edges) {
      const o = e.source === n ? e.target : e.target === n ? e.source : null;
      if (o && !seen.has(o)) {
        seen.add(o);
        prev.set(o, { n, e: e.id });
        q.push(o);
      }
    }
  }
  if (!seen.has(b)) return null;
  const nodes = [b];
  const edgeIds: string[] = [];
  let cur = b;
  while (cur !== a) {
    const p = prev.get(cur)!;
    edgeIds.push(p.e);
    cur = p.n;
    nodes.push(cur);
  }
  return { nodes: nodes.reverse(), edgeIds };
}
