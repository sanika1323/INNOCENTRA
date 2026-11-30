import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation } from '@tanstack/react-query';
import { useDecisions, useDocuments, useEntities, useEvents, useFindings } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { useAuth } from '@/services/auth';
import { decide } from '@/services/review';
import { buildGraph, NODE_COLOR, NODE_GLYPH, type GEdge, type GNode, type NodeType } from './model';
import { SourceCitation } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { fmtMinutes } from '@/core/timeExtract';

const Graph2D = lazy(() => import('./EvidenceGraph2D'));
const Spatial3D = lazy(() => import('./SpatialEvidenceScene'));

const TYPES: NodeType[] = ['person', 'document', 'recording', 'event', 'location', 'object'];

/** String Board: people, documents, events, places and recordings with edge provenance. */
export default function StringBoard() {
  const { caseId } = useParams();
  const docs = useDocuments(caseId) ?? [];
  const events = useEvents(caseId) ?? [];
  const entities = useEntities(caseId) ?? [];
  const findings = useFindings(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const mode = useInvestigation((s) => s.graphMode);
  const setMode = useInvestigation((s) => s.setGraphMode);
  const reduce = useInvestigation((s) => s.reduceFx);
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [focus, setFocus] = useState<string | null>(null);
  const [edgeSel, setEdgeSel] = useState<string | null>(null);
  const [types, setTypes] = useState<Set<NodeType>>(new Set(TYPES));
  const [status, setStatus] = useState<'all' | 'confirmed' | 'suggested'>('all');
  const [srcKinds, setSrcKinds] = useState<'all' | 'witness_statement' | 'incident_report' | 'call_transcript'>('all');
  const [resetKey, setResetKey] = useState(0);

  const full = useMemo(() => buildGraph(docs, events, entities, findings, decisions), [docs, events, entities, findings, decisions]);
  const timed = full.nodes.filter((n) => n.minutes != null).map((n) => n.minutes!);
  const tMin = timed.length ? Math.min(...timed) : 0;
  const tMax = timed.length ? Math.max(...timed) : 1440;
  const [range, setRange] = useState<[number, number] | null>(null);
  const r = range ?? [tMin, tMax];

  const { nodes, edges } = useMemo(() => {
    const docKind = new Map(docs.map((d) => [d.id, d.kind]));
    let ns = full.nodes.filter((n) => types.has(n.type));
    ns = ns.filter((n) => n.minutes == null || (n.minutes >= r[0] && n.minutes <= r[1]));
    if (srcKinds !== 'all') ns = ns.filter((n) => (n.documentId ? docKind.get(n.documentId) === srcKinds : true));
    const ids = new Set(ns.map((n) => n.id));
    let es = full.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
    if (status === 'confirmed') es = es.filter((e) => e.solid);
    if (status === 'suggested') es = es.filter((e) => !e.solid);
    return { nodes: ns, edges: es };
  }, [full, types, status, srcKinds, r, docs]);

  const focusNode = full.nodes.find((n) => n.id === focus) ?? null;
  const edge = full.edges.find((e) => e.id === edgeSel) ?? null;
  const counts = { solid: full.edges.filter((e) => e.solid).length, dashed: full.edges.filter((e) => !e.solid).length };
  const aiEntities = entities.filter((e) => e.origin !== 'rules').length;

  if (!caseId) return null;
  return (
    <div className="relative flex h-full min-h-0">
      <div className="relative min-w-0 flex-1" data-testid="string-board">
        <Suspense fallback={<div className="grid h-full place-items-center text-[var(--muted)]">Loading graph…</div>}>
          {view === 'list' ? (
            <ListView nodes={nodes} edges={edges} onNode={setFocus} onEdge={setEdgeSel} />
          ) : mode === '3d' ? (
            <Spatial3D nodes={nodes} edges={edges} focus={focus} selectedEdge={edgeSel} onNode={(id) => (setFocus(id), setEdgeSel(null))} onEdge={(id) => setEdgeSel(id)} resetKey={resetKey} reduce={reduce} />
          ) : (
            <div className="absolute inset-0 top-[150px]">
              <Graph2D nodes={nodes} edges={edges} focus={focus} selectedEdge={edgeSel} onNode={(id) => (setFocus(id), setEdgeSel(null))} onEdge={(id) => setEdgeSel(id)} />
            </div>
          )}
        </Suspense>

        {/* header + controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between p-5">
          <div>
            <div className="eyebrow" style={{ color: 'var(--cyan)' }}>String Board</div>
            <div className="font-display text-[24px]">How the evidence connects</div>
            <div className="mono mt-1 text-[11px] text-[var(--muted)]">
              {nodes.length} nodes · {counts.solid} documented/confirmed · {counts.dashed} suggested
              {aiEntities === 0 && ' · run analysis to add AI-extracted people, places and vehicles'}
            </div>
          </div>
          <div className="pointer-events-auto flex gap-1.5 rounded-xl border border-[var(--line)] bg-black/40 p-1">
            {(['3d', '2d'] as const).map((m) => (
              <button key={m} className={`btn ${view === 'graph' && mode === m ? 'btn-primary' : 'btn-ghost'} py-1.5`} onClick={() => (setView('graph'), setMode(m))} aria-pressed={view === 'graph' && mode === m}>
                {m === '3d' ? 'Spatial 3D' : 'Graph 2D'}
              </button>
            ))}
            <button className={`btn ${view === 'list' ? 'btn-primary' : 'btn-ghost'} py-1.5`} onClick={() => setView('list')} aria-pressed={view === 'list'}>
              List
            </button>
            <button className="btn btn-ghost py-1.5" onClick={() => (setFocus(null), setEdgeSel(null), setResetKey((k) => k + 1))} title="Reset view">
              <Icon name="reset" size={14} /> Reset view
            </button>
          </div>
        </div>

        <div className="glass-panel absolute bottom-4 left-4 z-20 w-[300px] space-y-3 rounded-2xl p-4">
          <div>
            <div className="eyebrow mb-1.5">Entity type</div>
            <div className="flex flex-wrap gap-1">
              {TYPES.map((t) => (
                <button
                  key={t}
                  className="chip"
                  aria-pressed={types.has(t)}
                  style={{ opacity: types.has(t) ? 1 : 0.4, borderColor: types.has(t) ? NODE_COLOR[t] : undefined }}
                  onClick={() => setTypes((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; })}
                >
                  <Icon name={NODE_GLYPH[t]} size={11} /> {t}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="eyebrow">Source</span>
              <select className="field mt-1 py-1.5 text-[12px]" value={srcKinds} onChange={(e) => setSrcKinds(e.target.value as typeof srcKinds)}>
                <option value="all">All</option>
                <option value="witness_statement">Witness</option>
                <option value="incident_report">Reports</option>
                <option value="call_transcript">Recordings</option>
              </select>
            </label>
            <label>
              <span className="eyebrow">Review</span>
              <select className="field mt-1 py-1.5 text-[12px]" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                <option value="all">All</option>
                <option value="confirmed">Solid only</option>
                <option value="suggested">Suggested only</option>
              </select>
            </label>
          </div>
          {timed.length > 1 && (
            <div>
              <div className="eyebrow mb-1">Time · {fmtMinutes(Math.round(r[0]))}–{fmtMinutes(Math.round(r[1]))}</div>
              <div className="flex gap-2">
                <input type="range" className="w-full accent-[#58D8FF]" min={tMin} max={tMax} value={r[0]} onChange={(e) => setRange([Math.min(Number(e.target.value), r[1]), r[1]])} aria-label="Earliest time" />
                <input type="range" className="w-full accent-[#58D8FF]" min={tMin} max={tMax} value={r[1]} onChange={(e) => setRange([r[0], Math.max(Number(e.target.value), r[0])])} aria-label="Latest time" />
              </div>
            </div>
          )}
          <div className="border-t border-[var(--line)] pt-2 text-[11px] text-[var(--muted)]">
            <div className="flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-[var(--cyan)]" /> solid: documented or reviewer-confirmed</div>
            <div className="flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-dashed border-[var(--violet)]" /> dashed: AI/rule-suggested, unreviewed</div>
            <div className="flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-dashed border-[var(--amber)]" /> potential conflict</div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {(focusNode || edge) && (
          <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.28 }} className="glass-panel m-4 ml-0 w-[340px] shrink-0 overflow-auto rounded-2xl p-5" aria-label="Inspector">
            {edge ? <EdgeInspector e={edge} nodes={full.nodes} caseId={caseId} onClose={() => setEdgeSel(null)} /> : focusNode && <NodeInspector n={focusNode} edges={full.edges} nodes={full.nodes} onClose={() => setFocus(null)} onEdge={setEdgeSel} />}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

function NodeInspector({ n, edges, nodes, onClose, onEdge }: { n: GNode; edges: GEdge[]; nodes: GNode[]; onClose: () => void; onEdge: (id: string) => void }) {
  const nav = useNavigate();
  const { caseId } = useParams();
  const selectDoc = useInvestigation((s) => s.selectDoc);
  const label = new Map(nodes.map((x) => [x.id, x.label]));
  const mine = edges.filter((e) => e.source === n.id || e.target === n.id);
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow" style={{ color: NODE_COLOR[n.type] }}>{n.type}</div>
          <div className="font-display mt-1 text-[19px]">{n.label}</div>
          <div className="text-[12.5px] text-[var(--muted)]">{n.sub}</div>
        </div>
        <button className="btn-ghost rounded p-1" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>
      {n.type === 'location' && <p className="mt-2 text-[11.5px] text-[var(--amber)]">Location as written in the sources. Geography is not inferred.</p>}
      {n.refs.length > 0 && (
        <>
          <div className="eyebrow mb-2 mt-4">Sources</div>
          <div className="space-y-2">
            {n.refs.map((r) => (
              <div key={r.passageId + r.quote} className="rounded-xl border border-white/5 bg-black/25 p-3">
                <SourceCitation refData={r} />
                <p className="mt-2 text-[12.5px] text-[#dbe5ef]">“{r.quote}”</p>
              </div>
            ))}
          </div>
        </>
      )}
      {(n.type === 'document' || n.type === 'recording') && (
        <button className="btn btn-primary mt-4" onClick={() => (selectDoc(n.id), nav(`/case/${caseId}/desk`))}>
          Open in Case Desk
        </button>
      )}
      {n.type === 'event' && (
        <button className="btn mt-4" onClick={() => nav(`/case/${caseId}/chronoline`)}>
          Open Chronoline
        </button>
      )}
      <div className="eyebrow mb-2 mt-5">Connections · {mine.length}</div>
      <div className="space-y-1.5">
        {mine.map((e) => (
          <button key={e.id} className="w-full rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-left text-[12.5px] hover:border-[rgba(88,216,255,.35)]" onClick={() => onEdge(e.id)}>
            <span className="mono text-[10px]" style={{ color: e.solid ? 'var(--cyan)' : 'var(--violet)' }}>{e.solid ? '━' : '┅'} {e.relation}</span>
            <div>{label.get(e.source === n.id ? e.target : e.source)}</div>
          </button>
        ))}
      </div>
    </>
  );
}

function EdgeInspector({ e, nodes, caseId, onClose }: { e: GEdge; nodes: GNode[]; caseId: string; onClose: () => void }) {
  const reviewer = useAuth((s) => s.reviewer);
  const label = new Map(nodes.map((x) => [x.id, x.label]));
  const m = useMutation({ mutationFn: (v: 'confirmed' | 'rejected' | 'undo') => decide({ caseId, targetType: 'edge', targetId: e.id, decision: v, reviewer: reviewer!, rationale: v === 'rejected' ? 'Relationship rejected on String Board' : undefined }) });
  return (
    <>
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow" style={{ color: e.solid ? 'var(--cyan)' : 'var(--violet)' }}>Relationship</div>
          <div className="font-display mt-1 text-[18px]">{label.get(e.source)} → {label.get(e.target)}</div>
          <div className="text-[13px]">{e.relation}</div>
        </div>
        <button className="btn-ghost rounded p-1" onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="mono mt-3 space-y-1 rounded-xl bg-black/30 p-3 text-[11.5px]">
        <div><span className="text-[var(--muted)]">basis</span> {e.basis}</div>
        <div><span className="text-[var(--muted)]">provenance</span> {e.provenance === 'documented' ? 'documented in source' : e.provenance === 'ai_suggested' ? 'AI-suggested connection' : 'rule-suggested'}</div>
        <div><span className="text-[var(--muted)]">review</span> {e.review ?? 'review required'}</div>
        <div><span className="text-[var(--muted)]">line</span> {e.solid ? 'solid' : 'dashed'}</div>
      </div>
      {e.refs.length > 0 && <div className="eyebrow mb-2 mt-4">Source references</div>}
      <div className="space-y-2">
        {e.refs.map((r) => (
          <div key={r.passageId + r.quote} className="rounded-xl border border-white/5 bg-black/25 p-3">
            <SourceCitation refData={r} />
            <p className="mt-2 text-[12.5px] text-[#dbe5ef]">“{r.quote}”</p>
          </div>
        ))}
      </div>
      {e.provenance !== 'documented' && (
        <div className="mt-4 flex gap-2">
          <button className="btn" disabled={m.isPending} onClick={() => m.mutate('confirmed')} data-testid="edge-confirm">
            <Icon name="check" size={13} /> Confirm link
          </button>
          <button className="btn" disabled={m.isPending} onClick={() => m.mutate('rejected')}>
            <Icon name="x" size={13} /> Reject
          </button>
          {e.review && (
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

function ListView({ nodes, edges, onNode, onEdge }: { nodes: GNode[]; edges: GEdge[]; onNode: (id: string) => void; onEdge: (id: string) => void }) {
  const label = new Map(nodes.map((x) => [x.id, x.label]));
  return (
    <div className="grid h-full grid-cols-2 gap-6 overflow-auto p-6 pt-28">
      <div>
        <div className="eyebrow mb-2">Nodes · {nodes.length}</div>
        <ul className="space-y-1">
          {nodes.map((n) => (
            <li key={n.id}>
              <button className="w-full rounded-lg px-3 py-2 text-left hover:bg-white/5" onClick={() => onNode(n.id)}>
                <span className="mono text-[10.5px]" style={{ color: NODE_COLOR[n.type] }}>{n.type}</span> {n.label} <span className="text-[12px] text-[var(--muted)]">{n.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <div className="eyebrow mb-2">Relationships · {edges.length}</div>
        <ul className="space-y-1">
          {edges.map((e) => (
            <li key={e.id}>
              <button className="w-full rounded-lg px-3 py-2 text-left hover:bg-white/5" onClick={() => onEdge(e.id)}>
                {label.get(e.source)} <span className="mono text-[11px] text-[var(--muted)]">— {e.relation} ({e.solid ? 'solid' : 'suggested'}) →</span> {label.get(e.target)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
