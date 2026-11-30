import type { NetEdge, NetNode, NetNodeType } from './model';

export const CARD_W = 224;
export const CARD_H = 58;
const COL_GAP = 300; // horizontal space between card columns (room for curves and labels)
const ROW_H = 80;

export type Lane = 'people' | 'evidence' | 'events';
const LANE_OF: Record<NetNodeType, Lane> = { person: 'people', witness: 'people', evidence: 'evidence', location: 'evidence', event: 'events' };
export const LANE_META: Record<Lane, { label: string; color: string }> = {
  people: { label: 'People', color: '#C084FC' },
  evidence: { label: 'Evidence', color: '#60A5FA' },
  events: { label: 'Events', color: '#FB923C' },
};

export interface ColumnLayout {
  positions: Map<string, { x: number; y: number }>;
  columns: { lane: Lane; x: number; count: number }[];
  top: number;
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

const chrono = (n: NetNode) => `${n.event?.date ?? ''}|${String(n.event?.minutes ?? 9999).padStart(5, '0')}|${n.id}`;

/**
 * Deterministic link-analysis layout. Entities sit in lanes (people · evidence · events); events keep
 * chronological order; the other lanes are ordered by the barycentre heuristic so links cross as little
 * as possible. Lane order is chosen to keep links between neighbouring lanes.
 */
export function layoutColumns(nodes: NetNode[], edges: NetEdge[]): ColumnLayout {
  const lanes = new Map<Lane, NetNode[]>();
  nodes.forEach((n) => {
    const l = LANE_OF[n.type];
    if (!lanes.has(l)) lanes.set(l, []);
    lanes.get(l)!.push(n);
  });
  const laneOf = new Map(nodes.map((n) => [n.id, LANE_OF[n.type]]));
  const present = (['people', 'evidence', 'events'] as Lane[]).filter((l) => lanes.has(l));

  // lane order: penalise links that skip a lane
  let best = present;
  let bestCost = Infinity;
  for (const order of permutations(present)) {
    const idx = new Map(order.map((l, i) => [l, i]));
    let cost = 0;
    for (const e of edges) {
      const a = idx.get(laneOf.get(e.source)!);
      const b = idx.get(laneOf.get(e.target)!);
      if (a == null || b == null) continue;
      cost += Math.max(0, Math.abs(a - b) - 1) * 3;
    }
    // prefer people on the left and events on the right when tied
    cost += (order.indexOf('people') > 0 ? 0.5 : 0) + (order.includes('events') && order.indexOf('events') !== order.length - 1 ? 0.25 : 0);
    if (cost < bestCost) {
      bestCost = cost;
      best = order;
    }
  }

  // initial order
  const order = new Map<Lane, string[]>();
  const degree = new Map<string, number>();
  edges.forEach((e) => (degree.set(e.source, (degree.get(e.source) ?? 0) + 1), degree.set(e.target, (degree.get(e.target) ?? 0) + 1)));
  for (const l of best) {
    const ns = [...lanes.get(l)!];
    if (l === 'events') ns.sort((a, b) => chrono(a).localeCompare(chrono(b)));
    else ns.sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || a.label.localeCompare(b.label));
    order.set(l, ns.map((n) => n.id));
  }
  const nbrs = new Map<string, string[]>();
  edges.forEach((e) => {
    if (!nbrs.has(e.source)) nbrs.set(e.source, []);
    if (!nbrs.has(e.target)) nbrs.set(e.target, []);
    nbrs.get(e.source)!.push(e.target);
    nbrs.get(e.target)!.push(e.source);
  });
  const rel = () => {
    const m = new Map<string, number>();
    order.forEach((ids) => ids.forEach((id, i) => m.set(id, ids.length === 1 ? 0.5 : i / (ids.length - 1))));
    return m;
  };
  // barycentre sweeps (events stay chronological)
  for (let it = 0; it < 12; it++) {
    const r = rel();
    for (const l of best) {
      if (l === 'events') continue;
      const ids = order.get(l)!;
      const bc = new Map(
        ids.map((id) => {
          const ns = (nbrs.get(id) ?? []).filter((o) => laneOf.get(o) !== l);
          return [id, ns.length ? ns.reduce((s, o) => s + (r.get(o) ?? 0.5), 0) / ns.length : r.get(id) ?? 0.5];
        }),
      );
      order.set(l, [...ids].sort((a, b) => bc.get(a)! - bc.get(b)! || ids.indexOf(a) - ids.indexOf(b)));
    }
  }

  const positions = new Map<string, { x: number; y: number }>();
  const maxLen = Math.max(...best.map((l) => order.get(l)!.length));
  const columns = best.map((l, ci) => {
    const ids = order.get(l)!;
    const x = ci * (CARD_W + COL_GAP);
    ids.forEach((id, i) => positions.set(id, { x, y: (i - (ids.length - 1) / 2) * ROW_H }));
    return { lane: l, x, count: ids.length };
  });
  return { positions, columns, top: -((maxLen - 1) / 2) * ROW_H - 70 };
}
