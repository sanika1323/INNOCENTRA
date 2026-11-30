import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCase, useDecisions, useDocuments, useEntities, useJobs, useLedger, useReviewQueue } from '@/data/hooks';
import { useRuntime } from '@/store/runtime.store';
import { useInvestigation } from '@/store/investigation.store';
import { buildDocketGraph, type DocketNode } from './graph';
import { ingestFiles, UploadButton } from '@/features/case-desk/Intake';
import { KIND_META, LabelTag, TYPE_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import type { DocumentRecord, Finding } from '@/core/types';
import type { EntityRecord } from '@/data/db';

const DocketScene = lazy(() => import('./DocketScene'));

/** Docket: the navigable investigation universe for one case. */
export default function Docket() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId) ?? [];
  const entities = useEntities(caseId) ?? [];
  const queue = useReviewQueue(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const jobs = useJobs(caseId) ?? [];
  const ledger = useLedger(caseId) ?? [];
  const pulses = useRuntime((s) => s.pulses);
  const reduce = useInvestigation((s) => s.reduceFx);
  const selectSource = useInvestigation((s) => s.selectSource);
  const setCompare = useInvestigation((s) => s.setCompare);
  const selectDoc = useInvestigation((s) => s.selectDoc);
  const selectFinding = useInvestigation((s) => s.selectFinding);
  const nav = useNavigate();
  const [focusId, setFocusId] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState('');

  const people = entities.filter((e) => e.type === 'person');
  const findings = queue.map((q) => q.finding);
  const nodes = useMemo(() => buildDocketGraph(docs, people, findings), [docs, people, findings]);
  const unresolved = queue.filter((q) => !q.decision || q.decision.decision === 'needs_review');
  const conflicts = queue.filter((q) => q.finding.type === 'TIME' && (!q.decision || q.decision.decision === 'needs_review')).length;
  const metrics = [
    { label: 'documents', value: docs.length, color: '#58D8FF', anchor: [-6.6, 2.6, 0] as [number, number, number] },
    { label: 'recordings', value: docs.filter((d) => d.kind === 'call_transcript').length, color: '#7FE3C0', anchor: [6.6, 2.6, 0] as [number, number, number] },
    { label: 'AI + rule findings', value: findings.length, color: '#A78BFA', anchor: [-6.4, -2.9, 0] as [number, number, number] },
    { label: 'unresolved conflicts', value: conflicts, color: '#FFB86B', anchor: [6.4, -2.9, 0] as [number, number, number] },
  ];

  const openFinding = (f: Finding) => {
    selectFinding(f.id);
    if ((f.type === 'TIME' || f.type === 'DIFF') && f.refs.length >= 2) setCompare([f.refs[0], f.refs[f.refs.length - 1]]);
    else if (f.refs[0]) selectSource(f.refs[0]);
    nav(`/case/${caseId}/desk`);
  };
  const onSelect = (n: DocketNode) => {
    if (n.kind === 'finding') return openFinding(n.ref as Finding);
    if (n.kind === 'document' && focusId === n.id) {
      selectDoc(n.id);
      return nav(`/case/${caseId}/desk`);
    }
    setFocusId(n.id);
  };
  const focus = focusId ? nodes.find((n) => n.id === focusId) : null;
  const recentDocs = [...docs].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 6);
  const recentDecisions = [...decisions].reverse().slice(0, 6);
  const findingTitle = new Map(findings.map((f) => [f.id, f.title]));

  if (!caseId) return null;
  return (
    <div
      className="relative grid h-full grid-cols-[1fr_340px] grid-rows-[1fr_auto]"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDrag(false);
        await ingestFiles(caseId, Array.from(e.dataTransfer.files), setUploading);
      }}
    >
      <section className="relative min-h-0 overflow-hidden" aria-label="Evidence constellation">
        <Suspense fallback={<div className="grid h-full place-items-center text-[var(--muted)]">Preparing constellation…</div>}>
          <DocketScene nodes={nodes} pulses={pulses.filter((p) => Date.now() - p.at < 1600)} metrics={metrics} reduce={reduce} onSelect={onSelect} focusId={focusId} setFocusId={setFocusId} />
        </Suspense>
        <div className="pointer-events-none absolute left-6 top-5 z-10">
          <div className="eyebrow" style={{ color: 'var(--cyan)' }}>Docket</div>
          <div className="font-display mt-1 text-[26px] font-medium">{c?.title}</div>
          <div className="mt-1 max-w-md text-[12.5px] text-[var(--muted)]">Hover evidence to inspect. Select a person to illuminate their sourced evidence, or a conflict to open both passages.</div>
        </div>
        <div className="absolute left-6 top-[118px] z-10 flex gap-2">
          <UploadButton caseId={caseId} />
          {uploading && <span className="mono self-center text-[11px] text-[var(--cyan)]">{uploading}</span>}
        </div>
        {focus && <FocusCard node={focus} nodes={nodes} onClose={() => setFocusId(null)} onOpenDoc={(id) => (selectDoc(id), nav(`/case/${caseId}/desk`))} />}
        {drag && (
          <div className="pointer-events-none absolute inset-4 grid place-items-center rounded-3xl border-2 border-dashed border-[var(--cyan)] bg-[rgba(88,216,255,.06)]">
            <span className="font-display text-[22px] text-[var(--cyan)]">Drop evidence to index it on this device</span>
          </div>
        )}
        {docs.length === 0 && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="glass-panel rounded-2xl p-6 text-center">
              <div className="font-display text-[18px]">No evidence yet</div>
              <p className="mt-1 text-[13px] text-[var(--muted)]">Drop .txt or .pdf files here, or add them from the Case Desk.</p>
            </div>
          </div>
        )}
      </section>

      <aside className="row-span-2 flex min-h-0 flex-col border-l border-[var(--line)] bg-[rgba(10,18,30,.7)]">
        <div className="border-b border-[var(--line)] p-4">
          <div className="eyebrow mb-2">Needs attention · {unresolved.length}</div>
          <div className="max-h-[42vh] space-y-2 overflow-auto pr-1">
            {unresolved.slice(0, 8).map(({ finding: f }) => (
              <button key={f.id} onClick={() => openFinding(f)} className="w-full rounded-xl border border-white/5 bg-black/25 p-3 text-left transition hover:border-[rgba(88,216,255,.4)]" style={{ borderLeft: `3px solid ${TYPE_META[f.type].color}` }}>
                <div className="flex items-center justify-between">
                  <span className="eyebrow" style={{ color: TYPE_META[f.type].color }}>
                    {TYPE_META[f.type].short}
                  </span>
                  <LabelTag label={f.label} />
                </div>
                <div className="mt-1.5 text-[13.5px] font-medium">{f.title}</div>
              </button>
            ))}
            {unresolved.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">Everything has a reviewer decision.</p>}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <div className="eyebrow mb-2">Live activity</div>
          <div className="space-y-2">
            {[...jobs.slice(0, 6).map((j) => ({ k: j.id, t: j.startedAt, text: j.message, tag: j.status, c: j.status === 'running' ? 'var(--cyan)' : j.status === 'failed' ? 'var(--red)' : 'var(--muted)' })), ...ledger.slice(0, 6).map((l) => ({ k: l.id, t: l.at, text: l.task, tag: l.inferenceSource === 'none' ? l.outcome : l.inferenceSource.toUpperCase(), c: l.inferenceSource === 'on_device' ? 'var(--green)' : l.inferenceSource === 'in_cloud' ? 'var(--cyan)' : 'var(--amber)' }))]
              .sort((a, b) => b.t.localeCompare(a.t))
              .slice(0, 10)
              .map((x) => (
                <motion.div key={x.k} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="flex items-start justify-between gap-2 text-[12.5px]">
                  <span className="text-[#cfdae6]">{x.text}</span>
                  <span className="mono shrink-0 text-[10px]" style={{ color: x.c }}>
                    {x.tag}
                  </span>
                </motion.div>
              ))}
            {jobs.length + ledger.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">No processing yet. Open the Case Desk to analyse documents.</p>}
          </div>
          <details className="mt-5">
            <summary className="eyebrow cursor-pointer">Evidence index (keyboard)</summary>
            <ul className="mt-2 space-y-1">
              {nodes
                .filter((n) => n.kind !== 'case')
                .map((n) => (
                  <li key={n.id}>
                    <button className="w-full rounded px-2 py-1 text-left text-[12.5px] hover:bg-white/5" onClick={() => onSelect(n)}>
                      <span className="mono text-[10.5px] text-[var(--muted)]">{n.kind}</span> {n.label}
                    </button>
                  </li>
                ))}
            </ul>
          </details>
        </div>
      </aside>

      <section className="flex gap-6 overflow-x-auto border-t border-[var(--line)] bg-[rgba(10,18,30,.8)] px-6 py-3" aria-label="Recent">
        <div className="min-w-0">
          <div className="eyebrow mb-1.5">Recent evidence</div>
          <div className="flex gap-2">
            {recentDocs.map((d: DocumentRecord) => (
              <button key={d.id} className="chip" onClick={() => (selectDoc(d.id), nav(`/case/${caseId}/desk`))} title={d.title}>
                <span style={{ color: KIND_META[d.kind].color }}>●</span> {d.code}
                <span className="text-[var(--muted)]">{d.status}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <div className="eyebrow mb-1.5">Latest reviewer actions</div>
          <div className="flex gap-2">
            {recentDecisions.length === 0 && <span className="text-[12px] text-[var(--muted)]">None yet</span>}
            {recentDecisions.map((d) => (
              <span key={d.id} className="chip" title={d.rationale}>
                <Icon name={d.decision === 'confirmed' ? 'check' : d.decision === 'rejected' ? 'x' : d.decision === 'undo' ? 'undo' : 'flag'} size={12} />
                {d.decision} · {(findingTitle.get(d.targetId) ?? d.targetId).slice(0, 26)}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function FocusCard({ node, nodes, onClose, onOpenDoc }: { node: DocketNode; nodes: DocketNode[]; onClose: () => void; onOpenDoc: (id: string) => void }) {
  const related = nodes.filter((n) => node.related.includes(n.id));
  return (
    <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="glass-panel neon-edge absolute bottom-5 left-6 z-10 w-[340px] rounded-2xl p-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="eyebrow" style={{ color: node.color }}>
            {node.kind}
          </div>
          <div className="font-display mt-1 text-[17px]">{node.label}</div>
          <div className="text-[12px] text-[var(--muted)]">{node.sub}</div>
        </div>
        <button className="btn-ghost rounded p-1" onClick={onClose} aria-label="Clear focus">
          <Icon name="close" size={16} />
        </button>
      </div>
      {node.kind === 'person' && (node.ref as EntityRecord)?.refs?.length > 0 && (
        <p className="mt-2 text-[12px] text-[var(--muted)]">Mentioned in {(node.ref as EntityRecord).refs.map((r) => r.passageId).join(', ')}</p>
      )}
      <div className="eyebrow mt-3">Sourced connections · {related.length}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {related.map((r) => (
          <button key={r.id} className="chip" onClick={() => r.kind === 'document' && onOpenDoc(r.id)}>
            {r.label.slice(0, 32)}
          </button>
        ))}
      </div>
      {node.kind === 'document' && (
        <button className="btn btn-primary mt-3" onClick={() => onOpenDoc(node.id)}>
          Open in Case Desk
        </button>
      )}
    </motion.div>
  );
}

