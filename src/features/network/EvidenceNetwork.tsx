import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { Background, Controls, MiniMap, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useDecisions, useDocuments, useEntities, useEvents, useFindings, usePassages, useRelations } from '@/data/hooks';
import { useAuth } from '@/services/auth';
import { decide } from '@/services/review';
import { useInvestigation } from '@/store/investigation.store';
import { SourceCitation } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { buildNetwork, neighbourhood, shortestPath, type NetEdge, type NetNode, type NetNodeType } from './model';
import { CARD_W, layoutColumns } from './layout';
import { CardNode, ColumnHead, EDGE_STYLE, FlowArrowDefs, FlowEdge, NODE_STYLE, type CardData, type FlowEdgeData, type HeadData } from './graphParts';

const nodeTypes = { card: CardNode, head: ColumnHead };
const edgeTypes = { flow: FlowEdge };
const TYPES: NetNodeType[] = ['person', 'witness', 'evidence', 'location', 'event'];
type Prov = NetEdge['provenance'];
type Lens = 'all' | 'theory' | 'challenges';

export default function EvidenceNetwork() {
  return (
    <ReactFlowProvider>
      <NetworkInner />
    </ReactFlowProvider>
  );
}

/**
 * Evidence Network: a link-analysis board. People, evidence and events sit in lanes, links curve between
 * them with arrows and readable labels, and an investigation lens lights up what supports or challenges
 * the original theory. Every link is grounded in a source or labelled illustrative.
 */
function NetworkInner() {
  const { caseId } = useParams();
  const docs = useDocuments(caseId);
  const entities = useEntities(caseId);
  const events = useEvents(caseId);
  const relations = useRelations(caseId);
  const findings = useFindings(caseId);
  const decisions = useDecisions(caseId);
  const passages = usePassages(caseId);
  const rf = useReactFlow();
  const [types, setTypes] = useState<Set<NetNodeType>>(new Set(TYPES));
  const [kinds, setKinds] = useState<Set<NetEdge['kind']>>(new Set(['supports', 'contradicts', 'neutral']));
  const [provs, setProvs] = useState<Set<Prov>>(new Set(['documented', 'confirmed', 'ai_suggested', 'illustrative']));
  const [showRejected, setShowRejected] = useState(false);
  const [labels, setLabels] = useState(false);
  const [lens, setLens] = useState<Lens>('all');
  const [more, setMore] = useState(false);
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState<string | null>(null);
  const [pathEnd, setPathEnd] = useState<string | null>(null);
  const [edgeSel, setEdgeSel] = useState<string | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [layoutKey, setLayoutKey] = useState(0);

  const loaded = docs && entities && events && relations && findings && decisions && passages;
  const full = useMemo(
    () => (loaded ? buildNetwork({ docs: docs!, entities: entities!, events: events!, relations: relations!, findings: findings!, decisions: decisions!, passages: passages! }) : { nodes: [], edges: [] }),
    [loaded, docs, entities, events, relations, findings, decisions, passages],
  );
  const { nodes, edges } = useMemo(() => {
    const ns = full.nodes.filter((n) => types.has(n.type));
    const ids = new Set(ns.map((n) => n.id));
    const es = full.edges.filter((e) => ids.has(e.source) && ids.has(e.target) && kinds.has(e.kind) && provs.has(e.provenance) && (showRejected || !e.rejected));
    return { nodes: ns, edges: es };
  }, [full, types, kinds, provs, showRejected]);

  // layout on the visible graph so lanes stay compact; recomputed only when membership changes
  const layoutSig = nodes.map((n) => n.id).join('|') + '#' + edges.length + '#' + layoutKey;
  const layout = useMemo(() => layoutColumns(nodes, edges), [layoutSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const path = useMemo(() => (focus && pathEnd ? shortestPath(focus, pathEnd, edges) : null), [focus, pathEnd, edges]);
  const hood = useMemo(() => (focus ? neighbourhood(focus, edges, 1) : null), [focus, edges]);
  const lensEdges = useMemo(() => (lens === 'all' ? null : new Set(edges.filter((e) => e.kind === (lens === 'theory' ? 'supports' : 'contradicts')).map((e) => e.id))), [lens, edges]);
  const lensNodes = useMemo(() => (lensEdges ? new Set(edges.filter((e) => lensEdges.has(e.id)).flatMap((e) => [e.source, e.target])) : null), [lensEdges, edges]);
  const challenges = useMemo(() => {
    const d = new Map<string, number>();
    edges.filter((e) => e.kind === 'contradicts').forEach((e) => (d.set(e.source, (d.get(e.source) ?? 0) + 1), d.set(e.target, (d.get(e.target) ?? 0) + 1)));
    return d;
  }, [edges]);
  const qMatch = useMemo(() => (q.trim().length > 1 ? new Set(nodes.filter((n) => `${n.label} ${n.sub}`.toLowerCase().includes(q.toLowerCase())).map((n) => n.id)) : null), [q, nodes]);

  const nodeState = useCallback(
    (id: string): CardData['state'] => {
      if (path) return path.nodes.includes(id) ? 'path' : 'dim';
      if (hood) return hood.dist.get(id) === 0 ? 'focus' : hood.dist.has(id) ? 'near' : 'dim';
      if (qMatch) return qMatch.has(id) ? 'focus' : 'dim';
      if (lensNodes) return lensNodes.has(id) ? 'normal' : 'dim';
      return 'normal';
    },
    [path, hood, qMatch, lensNodes],
  );

  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<Node<CardData | HeadData>>([]);
  useEffect(() => {
    setRfNodes(() => [
      ...layout.columns.map((c) => ({ id: `head:${c.lane}`, type: 'head', position: { x: c.x, y: layout.top }, data: { lane: c.lane, count: c.count }, draggable: false, selectable: false })),
      ...nodes.map((n) => ({ id: n.id, type: 'card', position: layout.positions.get(n.id) ?? { x: 0, y: 0 }, data: { n, state: nodeState(n.id), challenges: challenges.get(n.id) ?? 0 } })),
    ]);
  }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps
  // state changes update data in place (keeps any dragged positions)
  useEffect(() => {
    setRfNodes((prev) => prev.map((p) => (p.type === 'card' ? { ...p, data: { ...(p.data as CardData), state: nodeState(p.id), challenges: challenges.get(p.id) ?? 0 } } : p)));
  }, [nodeState, challenges, setRfNodes]);

  const fit = useCallback(
    (animate = false) => {
      const el = document.querySelector('[data-testid="evidence-network"]') as HTMLElement | null;
      const ns = rf.getNodes();
      if (!el || !ns.length) return;
      const b = rf.getNodesBounds(ns);
      const top = 84;
      const W = el.clientWidth - 60;
      const H = el.clientHeight - top - 40;
      const zoom = Math.min(1.05, Math.max(0.45, Math.min(W / (b.width + 200), H / (b.height + 60))));
      rf.setViewport({ x: (el.clientWidth - b.width * zoom) / 2 - b.x * zoom, y: top + (H - b.height * zoom) / 2 - b.y * zoom, zoom }, { duration: animate ? 500 : 0 });
    },
    [rf],
  );
  useEffect(() => {
    // fit twice: once immediately, again after React Flow has measured every card
    const t1 = setTimeout(() => fit(false), 80);
    const t2 = setTimeout(() => fit(true), 450);
    return () => (clearTimeout(t1), clearTimeout(t2));
  }, [layout, fit]);

  const rfEdges: Edge<FlowEdgeData>[] = useMemo(() => {
    const pairCount = new Map<string, number>();
    return edges.map((e) => {
      const key = [e.source, e.target].sort().join('|');
      const k = pairCount.get(key) ?? 0;
      pairCount.set(key, k + 1);
      const par = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
      const hot = e.id === edgeSel || e.id === hoverEdge || (path ? path.edgeIds.includes(e.id) : hood ? hood.edgeIds.has(e.id) : false);
      const dim = !hot && ((path && !path.edgeIds.includes(e.id)) || (hood && !hood.edgeIds.has(e.id)) || (qMatch && !(qMatch.has(e.source) || qMatch.has(e.target))) || (lensEdges && !lensEdges.has(e.id)));
      return { id: e.id, source: e.source, target: e.target, type: 'flow', selected: e.id === edgeSel, zIndex: hot ? 10 : 0, data: { e, par, state: hot ? 'hot' : dim ? 'dim' : 'normal', showLabel: labels || (!!lensEdges && lensEdges.has(e.id)) } };
    });
  }, [edges, path, hood, edgeSel, hoverEdge, qMatch, lensEdges, labels]);

  const center = (id: string) => {
    const n = rf.getInternalNode(id);
    if (n) rf.setCenter(n.internals.positionAbsolute.x + CARD_W / 2 + 160, n.internals.positionAbsolute.y + 30, { zoom: Math.max(0.95, rf.getZoom()), duration: 600 });
  };
  const nodeById = new Map(full.nodes.map((n) => [n.id, n]));
  const sel = focus ? nodeById.get(focus) ?? null : null;
  const edge = edgeSel ? full.edges.find((e) => e.id === edgeSel) ?? null : null;
  const counts = { contradicts: edges.filter((e) => e.kind === 'contradicts').length, supports: edges.filter((e) => e.kind === 'supports').length };
  const reset = () => (setFocus(null), setPathEnd(null), setEdgeSel(null), setLens('all'), setQ(''));

  if (!caseId) return null;
  return (
    <div className="relative h-full" data-testid="evidence-network">
      <FlowArrowDefs />
      <img src="/brand/art/network.webp" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[.10]" />
      <div className="dot-grid absolute inset-0 bg-[radial-gradient(900px_600px_at_15%_40%,rgba(168,85,247,.16),transparent_70%),radial-gradient(900px_600px_at_85%_50%,rgba(251,146,60,.12),transparent_70%),radial-gradient(900px_500px_at_50%_100%,rgba(76,255,58,.08),transparent_70%)]">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onNodeClick={(ev, n) => {
            if (n.type !== 'card') return;
            setEdgeSel(null);
            if (ev.shiftKey && focus && focus !== n.id) setPathEnd(n.id);
            else {
              setFocus(n.id);
              setPathEnd(null);
              center(n.id);
            }
          }}
          onEdgeClick={(_, e) => setEdgeSel(e.id)}
          onEdgeMouseEnter={(_, e) => setHoverEdge(e.id)}
          onEdgeMouseLeave={() => setHoverEdge(null)}
          onPaneClick={() => (setFocus(null), setPathEnd(null), setEdgeSel(null))}
          minZoom={0.2}
          maxZoom={2.2}
          proOptions={{ hideAttribution: true }}
          nodesConnectable={false}
          elevateEdgesOnSelect
        >
          <Background color="rgba(140,170,255,.08)" gap={28} size={1.1} />
          <Controls showInteractive={false} position="bottom-left" />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            style={{ width: 170, height: 110, background: 'rgba(16,16,20,.85)', border: '1px solid rgba(140,170,255,.18)', borderRadius: 12 }}
            nodeColor={(n) => (n.type === 'card' ? NODE_STYLE[(n.data as CardData).n.type].color : 'transparent')}
            maskColor="rgba(11,11,15,.6)"
          />
        </ReactFlow>
      </div>

      {/* command bar */}
      <div className="absolute inset-x-4 top-4 z-30 flex flex-wrap items-center gap-2">
        <div className="glass flex items-center gap-3 rounded-2xl py-1.5 pl-2 pr-3">
          <div className="relative">
            <Icon name="search" size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              className="w-[220px] rounded-xl bg-black/30 py-2 pl-8 pr-3 text-[13px] outline-none ring-1 ring-white/10 focus:ring-[var(--cyan)]"
              placeholder="Find person, evidence, event…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && qMatch?.size) {
                  const id = [...qMatch][0];
                  setFocus(id);
                  setQ('');
                  center(id);
                }
              }}
              data-testid="network-search"
              aria-label="Search the network"
            />
            {qMatch && qMatch.size > 0 && (
              <div className="glass absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-xl p-1">
                {[...qMatch].slice(0, 8).map((id) => (
                  <button key={id} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] hover:bg-white/5" onClick={() => (setFocus(id), center(id), setQ(''))}>
                    <span className="h-2 w-2 rounded-full" style={{ background: NODE_STYLE[nodeById.get(id)!.type].color }} />
                    {nodeById.get(id)!.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mono hidden text-[11px] text-[var(--muted)] xl:block">
            {nodes.length} entities · {edges.length} links
          </div>
        </div>

        <div className="seg" role="radiogroup" aria-label="Investigation lens">
          {(
            [
              ['all', 'All links', null],
              ['theory', `Supports theory · ${counts.supports}`, EDGE_STYLE.supports.color],
              ['challenges', `Challenges · ${counts.contradicts}`, EDGE_STYLE.contradicts.color],
            ] as [Lens, string, string | null][]
          ).map(([k, l, c]) => (
            <button key={k} aria-pressed={lens === k} onClick={() => (setLens(k), setFocus(null), setPathEnd(null))} className="relative z-0 inline-flex items-center gap-2" data-testid={`lens-${k}`}>
              {lens === k && <motion.span layoutId="net-lens" className="seg-pill" />}
              {c && <span className="h-2 w-2 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />}
              {l}
            </button>
          ))}
        </div>

        <div className="glass flex flex-wrap items-center gap-1.5 rounded-2xl px-2 py-1.5">
          {TYPES.map((t) => (
            <Toggle key={t} on={types.has(t)} color={NODE_STYLE[t].color} onClick={() => setTypes(flip(types, t))} testId={`filter-${t}`}>
              {NODE_STYLE[t].label}
            </Toggle>
          ))}
        </div>

        <div className="flex-1" />
        <div className="relative flex items-center gap-1.5">
          <button className="btn py-1.5 text-[12px]" aria-pressed={labels} onClick={() => setLabels((v) => !v)} data-testid="toggle-labels" style={labels ? { borderColor: 'var(--cyan)', color: 'var(--cyan)' } : undefined}>
            Labels
          </button>
          <button className="btn py-1.5 text-[12px]" aria-expanded={more} onClick={() => setMore((v) => !v)} data-testid="network-filters">
            <Icon name="menu" size={13} /> Filters
          </button>
          <button className="btn py-1.5 text-[12px]" onClick={() => (reset(), setLayoutKey((k) => k + 1))} title="Reset view">
            <Icon name="reset" size={13} />
          </button>
          <AnimatePresence>
            {more && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass absolute right-0 top-full z-30 mt-2 w-[300px] space-y-3 rounded-2xl p-4">
                <div>
                  <div className="eyebrow mb-1.5">Relationships</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['contradicts', 'supports', 'neutral'] as const).map((k) => (
                      <Toggle key={k} on={kinds.has(k)} color={EDGE_STYLE[k].color} onClick={() => setKinds(flip(kinds, k))} testId={`filter-${k}`}>
                        {k === 'contradicts' ? 'Contradicts' : k === 'supports' ? 'Supports' : 'Context'}
                      </Toggle>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="eyebrow mb-1.5">Provenance</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['documented', 'Documented'],
                        ['confirmed', 'Confirmed'],
                        ['ai_suggested', 'AI-suggested'],
                        ['illustrative', 'Illustrative'],
                      ] as [Prov, string][]
                    ).map(([p, l]) => (
                      <Toggle key={p} on={provs.has(p)} color="#c9d6ea" onClick={() => setProvs(flip(provs, p))}>
                        {l}
                      </Toggle>
                    ))}
                    <Toggle on={showRejected} color="#ff8a95" onClick={() => setShowRejected((v) => !v)}>
                      Rejected
                    </Toggle>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* legend */}
      <div className="glass pointer-events-none absolute bottom-4 left-[60px] z-10 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl px-4 py-2 text-[11px] text-[#c9d6ea]">
        <Legend color={EDGE_STYLE.supports.color}>supports theory</Legend>
        <Legend color={EDGE_STYLE.contradicts.color} dash="7 5">
          contradicts
        </Legend>
        <Legend color={EDGE_STYLE.neutral.color}>context</Legend>
        <Legend color="#c9d6ea" dash="2 5">
          illustrative
        </Legend>
        <span className="text-[var(--muted)]">click = paths · shift-click = route</span>
      </div>

      {path && (
        <div className="glass absolute bottom-16 left-1/2 z-10 max-w-[70%] -translate-x-1/2 truncate rounded-full px-4 py-2 text-[12.5px]" data-testid="path-banner">
          <span className="text-[var(--cyan)]">Route</span> · {path.nodes.map((id) => nodeById.get(id)?.label).join('  →  ')}
        </div>
      )}

      <AnimatePresence>
        {(sel || edge) && (
          <motion.aside
            key={edge?.id ?? sel?.id}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.28 }}
            className="glass absolute bottom-4 right-4 top-[76px] z-20 w-[360px] overflow-auto rounded-3xl p-5"
            data-testid="network-inspector"
          >
            {edge ? (
              <EdgeInspector e={edge} nodes={nodeById} caseId={caseId} onClose={() => setEdgeSel(null)} onNode={(id) => (setEdgeSel(null), setFocus(id), center(id))} />
            ) : (
              sel && <NodeInspector n={sel} edges={full.edges} nodes={nodeById} onClose={() => setFocus(null)} onEdge={setEdgeSel} onNode={(id) => (setFocus(id), center(id))} />
            )}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function Toggle({ on, color, onClick, children, testId }: { on: boolean; color: string; onClick: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <button className="chip" aria-pressed={on} onClick={onClick} style={{ opacity: on ? 1 : 0.4, borderColor: on ? `${color}aa` : undefined, color: on ? '#fff' : undefined }} data-testid={testId}>
      <span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: on ? `0 0 6px ${color}` : undefined }} />
      {children}
    </button>
  );
}
function Legend({ color, dash, children }: { color: string; dash?: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg width="24" height="6">
        <line x1="0" y1="3" x2="24" y2="3" stroke={color} strokeWidth="2.2" strokeDasharray={dash} />
      </svg>
      {children}
    </span>
  );
}

function flip<T>(s: Set<T>, v: T) {
  const n = new Set(s);
  if (n.has(v)) n.delete(v);
  else n.add(v);
  return n;
}
function NodeInspector({ n, edges, nodes, onClose, onEdge, onNode }: { n: NetNode; edges: NetEdge[]; nodes: Map<string, NetNode>; onClose: () => void; onEdge: (id: string) => void; onNode: (id: string) => void }) {
  const nav = useNavigate();
  const { caseId } = useParams();
  const selectDoc = useInvestigation((s) => s.selectDoc);
  const mine = edges.filter((e) => e.source === n.id || e.target === n.id);
  const st = NODE_STYLE[n.type];
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow" style={{ color: st.color }}>
            {st.label}
          </div>
          <div className="font-display mt-1 text-[21px] leading-tight">{n.label}</div>
          <div className="mt-0.5 text-[12.5px] text-[var(--muted)]">{n.sub}</div>
        </div>
        <button className="btn-ghost rounded p-1" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>
      {n.type === 'location' && <p className="mt-2 text-[11.5px] text-[var(--amber)]">Location as written in the sources. Geography is not inferred.</p>}
      {n.entity?.claims && n.entity.claims.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <div className="eyebrow">Sourced facts</div>
          {n.entity.claims.map((c) => (
            <div key={c.topic} className="flex items-center justify-between gap-2 rounded-lg bg-black/25 px-3 py-2 text-[12.5px]">
              <span className="text-[var(--muted)]">{c.topic}</span>
              <span className="text-right">{c.value}</span>
            </div>
          ))}
        </div>
      )}
      {n.refs.length > 0 && (
        <>
          <div className="eyebrow mb-2 mt-4">Associated evidence</div>
          <div className="space-y-2">
            {n.refs.slice(0, 6).map((r, i) => (
              <div key={r.passageId + i} className="rounded-xl border border-white/5 bg-black/25 p-3">
                <SourceCitation refData={r} />
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#dbe5ef]">“{r.quote}”</p>
              </div>
            ))}
          </div>
        </>
      )}
      {n.documentId && n.type === 'evidence' && (
        <button className="btn btn-primary mt-4" onClick={() => (selectDoc(n.documentId!), nav(`/case/${caseId}/evidence`))}>
          Open in Evidence Library
        </button>
      )}
      <div className="eyebrow mb-2 mt-5">Connections · {mine.length}</div>
      <div className="space-y-1.5">
        {mine.map((e) => {
          const other = e.source === n.id ? e.target : e.source;
          return (
            <div key={e.id} className="flex items-center gap-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-[12.5px]">
              <button className="min-w-0 flex-1 text-left" onClick={() => onEdge(e.id)}>
                <span className="mono block text-[10px]" style={{ color: EDGE_STYLE[e.kind].color }}>
                  {e.kind === 'contradicts' ? '✕' : e.kind === 'supports' ? '✓' : '•'} {e.label}
                </span>
                <span className="truncate">{nodes.get(other)?.label}</span>
              </button>
              <button className="btn-ghost rounded p-1 text-[var(--muted)]" onClick={() => onNode(other)} aria-label={`Focus ${nodes.get(other)?.label}`}>
                <Icon name="expand" size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

function EdgeInspector({ e, nodes, caseId, onClose, onNode }: { e: NetEdge; nodes: Map<string, NetNode>; caseId: string; onClose: () => void; onNode: (id: string) => void }) {
  const reviewer = useAuth((s) => s.reviewer);
  const m = useMutation({
    mutationFn: (v: 'confirmed' | 'rejected' | 'undo') => decide({ caseId, targetType: 'edge', targetId: e.id, decision: v, reviewer: reviewer!, rationale: v === 'rejected' ? 'Relationship rejected on Evidence Network' : undefined }),
  });
  const k = EDGE_STYLE[e.kind];
  const provText = { documented: 'Documented in the cited source', confirmed: 'Confirmed by a reviewer', ai_suggested: 'AI-suggested connection (quote verified)', illustrative: 'Illustrative, not established by a source' }[e.provenance];
  return (
    <>
      <div className="flex items-start justify-between">
        <div className="eyebrow" style={{ color: k.color }}>
          Why are these linked?
        </div>
        <button className="btn-ghost rounded p-1" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[14px]">
        <button className="font-display truncate hover:text-[var(--cyan)]" onClick={() => onNode(e.source)}>
          {nodes.get(e.source)?.label}
        </button>
        <span style={{ color: k.color }}>{e.directed ? '→' : '↔'}</span>
        <button className="font-display truncate hover:text-[var(--cyan)]" onClick={() => onNode(e.target)}>
          {nodes.get(e.target)?.label}
        </button>
      </div>
      <div className="font-display mt-2 text-[20px]" style={{ color: k.color }}>
        {e.label}
      </div>
      <div className="mt-3 space-y-1.5 rounded-xl bg-black/30 p-3 text-[12.5px]" data-testid="edge-why">
        <Row k="Effect" v={k.label} />
        <Row k="Provenance" v={provText} />
        <Row k="Basis" v={e.basis} />
        {e.rejected && <Row k="Review" v="Rejected by a reviewer" />}
      </div>
      {e.refs.length > 0 && <div className="eyebrow mb-2 mt-4">Source evidence</div>}
      <div className="space-y-2">
        {e.refs.map((r, i) => (
          <div key={r.passageId + i} className="rounded-xl border border-white/5 bg-black/25 p-3">
            <SourceCitation refData={r} />
            <p className="mt-2 text-[12.5px] leading-relaxed text-[#dbe5ef]">“{r.quote}”</p>
          </div>
        ))}
        {e.refs.length === 0 && <p className="text-[12.5px] text-[var(--amber)]">No source passage. Shown only as an illustration.</p>}
      </div>
      {e.provenance !== 'documented' && (
        <div className="mt-4 flex gap-2">
          <button className="btn" disabled={m.isPending} onClick={() => m.mutate('confirmed')} data-testid="edge-confirm">
            <Icon name="check" size={13} /> Confirm link
          </button>
          <button className="btn" disabled={m.isPending} onClick={() => m.mutate('rejected')}>
            <Icon name="x" size={13} /> Reject
          </button>
          {(e.provenance === 'confirmed' || e.rejected) && (
            <button className="btn btn-ghost" disabled={m.isPending} onClick={() => m.mutate('undo')}>
              Undo
            </button>
          )}
        </div>
      )}
      {m.error && <p className="mt-2 text-[12px] text-[var(--red)]">{(m.error as Error).message}</p>}
    </>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[84px_1fr] gap-2">
      <span className="text-[var(--muted)]">{k}</span>
      <span>{v}</span>
    </div>
  );
}
