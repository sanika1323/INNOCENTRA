import * as THREE from 'three';
import type { DocumentRecord, Finding } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { KIND_META, TYPE_META } from '@/components/shared/Evidence';

export interface DocketNode {
  id: string;
  kind: 'case' | 'document' | 'person' | 'finding';
  label: string;
  sub: string;
  color: string;
  pos: THREE.Vector3;
  related: string[];
  status?: string;
  ref?: DocumentRecord | Finding | EntityRecord;
}

export function buildDocketGraph(docs: DocumentRecord[], people: EntityRecord[], findings: Finding[]): DocketNode[] {
  const nodes: DocketNode[] = [{ id: 'case', kind: 'case', label: 'Case', sub: '', color: '#58D8FF', pos: new THREE.Vector3(0, 0, 0), related: [] }];
  const tilt = (r: number, a: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a) * r * 0.18, Math.sin(a) * r);
  docs.forEach((d, i) => {
    const a = (i / Math.max(1, docs.length)) * Math.PI * 2;
    const authors = people.filter((p) => d.author?.startsWith(p.name)).map((p) => p.id);
    const cites = findings.filter((f) => f.refs.some((r) => r.documentId === d.id)).map((f) => f.id);
    nodes.push({
      id: d.id,
      kind: 'document',
      label: d.code,
      sub: `${KIND_META[d.kind].label}${d.date ? ` · ${d.date}` : ''}`,
      color: KIND_META[d.kind].color,
      pos: tilt(4.2, a, 0),
      related: [...authors, ...cites],
      status: d.status,
      ref: d,
    });
  });
  people.forEach((p, i) => {
    const a = (i / Math.max(1, people.length)) * Math.PI * 2 + 0.6;
    const docIds = docs.filter((d) => d.author?.startsWith(p.name)).map((d) => d.id);
    const mentioned = docs.filter((d) => p.refs.some((r) => r.documentId === d.id)).map((d) => d.id);
    nodes.push({ id: p.id, kind: 'person', label: p.name, sub: p.origin === 'rules' ? 'author (document metadata)' : 'mentioned (AI-extracted, verified quote)', color: '#A78BFA', pos: tilt(2.4, a, 1.3), related: [...new Set([...docIds, ...mentioned])], ref: p });
  });
  findings.forEach((f, i) => {
    const a = (i / Math.max(1, findings.length)) * Math.PI * 2 + 0.3;
    const docIds = [...new Set(f.refs.map((r) => r.documentId))];
    nodes.push({ id: f.id, kind: 'finding', label: f.title, sub: TYPE_META[f.type].label, color: TYPE_META[f.type].color === 'var(--amber)' ? '#FFB86B' : TYPE_META[f.type].color === 'var(--violet)' ? '#A78BFA' : TYPE_META[f.type].color === 'var(--cyan)' ? '#58D8FF' : '#9EB0C4', pos: tilt(5.6, a, -1.4), related: docIds, ref: f });
  });
  // symmetric relations
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) for (const r of n.related) byId.get(r)?.related.includes(n.id) || byId.get(r)?.related.push(n.id);
  return nodes;
}

