import type { CaseEvent, Decision, DocumentRecord, Finding, SourceRef } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { currentDecision } from '@/services/review';

export type NodeType = 'person' | 'document' | 'recording' | 'event' | 'location' | 'object';

export interface GNode {
  id: string;
  type: NodeType;
  label: string;
  sub: string;
  refs: SourceRef[];
  minutes?: number | null;
  documentId?: string;
  docKind?: DocumentRecord['kind'];
}

export type Provenance = 'documented' | 'ai_suggested' | 'rule_suggested';

export interface GEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
  basis: string;
  provenance: Provenance;
  refs: SourceRef[];
  review: 'confirmed' | 'rejected' | 'needs_review' | 'resolved' | null;
  solid: boolean; // the explicit confirmation rule
}

/**
 * Confirmation rule (shown in the legend):
 *  solid  = reviewer-confirmed, OR "documented": the link is the document's own metadata or a
 *           verbatim deterministic match (e.g. the event's time is written in that document).
 *  dashed = AI- or rule-suggested and not yet confirmed by a reviewer.
 */
export function buildGraph(
  docs: DocumentRecord[],
  events: CaseEvent[],
  entities: EntityRecord[],
  findings: Finding[],
  decisions: Decision[],
): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const add = (e: Omit<GEdge, 'review' | 'solid'>) => {
    const d = currentDecision(decisions, e.id);
    const review = d ? (d.decision as GEdge['review']) : null;
    edges.push({ ...e, review, solid: review === 'confirmed' || (e.provenance === 'documented' && review !== 'rejected') });
  };
  for (const d of docs) {
    nodes.push({ id: d.id, type: d.kind === 'call_transcript' ? 'recording' : 'document', label: d.code, sub: d.title, refs: [], documentId: d.id, docKind: d.kind });
  }
  for (const en of entities) {
    if (en.type === 'record') continue;
    const type: NodeType = en.type === 'person' ? 'person' : en.type === 'place' ? 'location' : 'object';
    nodes.push({ id: en.id, type, label: en.name, sub: en.origin === 'rules' ? 'from document metadata' : `${en.type} · AI-extracted`, refs: en.refs });
    if (en.origin === 'rules' && en.type === 'person') {
      for (const d of docs.filter((x) => x.author?.split(',')[0].trim() === en.name))
        add({ id: `e:author:${en.id}:${d.id}`, source: en.id, target: d.id, relation: 'authored', basis: `AUTHOR field of ${d.code}`, provenance: 'documented', refs: [] });
    }
    const byDoc = new Map<string, SourceRef[]>();
    for (const r of en.refs) byDoc.set(r.documentId, [...(byDoc.get(r.documentId) ?? []), r]);
    for (const [docId, refs] of byDoc)
      add({ id: `e:mention:${en.id}:${docId}`, source: en.id, target: docId, relation: 'mentioned in', basis: `verified quote in ${refs[0].passageId}`, provenance: en.origin === 'rules' ? 'documented' : 'ai_suggested', refs });
  }
  for (const ev of events) {
    if (ev.minutes == null && ev.kind === 'other') continue;
    const id = `ev:${ev.id}`;
    nodes.push({ id, type: 'event', label: `${ev.timeText}`, sub: `${ev.label} · ${ev.code}`, refs: ev.refs, minutes: ev.minutes, documentId: ev.documentId });
    add({ id: `e:records:${ev.id}`, source: ev.documentId, target: id, relation: 'records', basis: `time written in ${ev.refs[0]?.passageId}`, provenance: ev.origin === 'rules' ? 'documented' : 'ai_suggested', refs: ev.refs });
  }
  for (const f of findings.filter((x) => x.type === 'TIME')) {
    const evs = f.refs.map((r) => events.find((e) => e.refs[0]?.passageId === r.passageId)).filter(Boolean) as CaseEvent[];
    if (evs.length >= 2)
      add({ id: `e:conflict:${f.id}`, source: `ev:${evs[0].id}`, target: `ev:${evs[1].id}`, relation: 'potential time conflict', basis: f.title, provenance: 'rule_suggested', refs: f.refs });
  }
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)) };
}

export const NODE_COLOR: Record<NodeType, string> = {
  person: '#A78BFA',
  document: '#58D8FF',
  recording: '#7FE3C0',
  event: '#FFB86B',
  location: '#FF9AC8',
  object: '#C9D6E3',
};
export const NODE_GLYPH: Record<NodeType, string> = { person: 'person', document: 'doc', recording: 'wave', event: 'clock', location: 'pin', object: 'car' };
