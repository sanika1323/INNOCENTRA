import { useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useCase, useDecisions, useDocPassages, useDocuments, useEntities, useEvents, useJobs, usePassages, useReviewQueue, useSummary } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { useAuth } from '@/services/auth';
import { analyzeDocument } from '@/services/analysis';
import { attachSource, audit } from '@/services/review';
import type { DocumentKind, DocumentRecord, Finding, FindingCategory, Passage, SourceRef } from '@/core/types';
import { KIND_META, LabelTag, OriginBadge, ReviewStatus, SourceCitation, TYPE_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { ArtIcon, CATEGORY_ART, KIND_ART } from '@/components/shared/ArtIcon';
import { categoryOf, CATEGORY_META } from '@/core/categories';
import { SourceTrace } from '@/components/effects/SourceTrace';
import { DocumentViewer, type ViewerSelection } from './DocumentViewer';
import { PasteDialog, UploadButton } from './Intake';
import { StatementCompare } from './StatementCompare';
import { ReviewActions } from '@/features/review-board/ReviewActions';
import { WidgetBody } from '@/features/review-board/widgets';

export default function CaseDesk() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId) ?? [];
  const jobs = useJobs(caseId) ?? [];
  const queue = useReviewQueue(caseId) ?? [];
  const decisions = useDecisions(caseId) ?? [];
  const allPassages = usePassages(caseId) ?? [];
  const events = useEvents(caseId) ?? [];
  const entities = useEntities(caseId);
  const people = useMemo(() => (entities ?? []).filter((e) => e.type === 'person'), [entities]);
  const passageFindings = useMemo(() => {
    const m = new Map<string, FindingCategory[]>();
    queue.forEach(({ finding: f }) =>
      f.refs.forEach((r) => {
        const c = categoryOf(f);
        const l = m.get(r.passageId) ?? [];
        if (!l.includes(c)) l.push(c);
        m.set(r.passageId, l);
      }),
    );
    return m;
  }, [queue]);
  const { selectedDocId, selectedSource, selectedFindingId, compare, attachMode } = useInvestigation();
  const { selectDoc, selectFinding, setCompare, setAttachMode } = useInvestigation.getState();
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const deskRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<'all' | DocumentKind>('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<ViewerSelection | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);

  const doc = docs.find((d) => d.id === (selectedSource?.documentId ?? selectedDocId)) ?? docs[0];
  const passages = useDocPassages(doc?.id) ?? [];
  const finding = queue.find((x) => x.finding.id === selectedFindingId)?.finding ?? null;
  const docJob = jobs.find((j) => j.documentId === doc?.id && j.status === 'running');
  const passageMap = useMemo(() => new Map(allPassages.map((p) => [p.id, p])), [allPassages]);
  const shown = docs.filter((d) => (filter === 'all' || d.kind === filter) && (!q || (d.title + d.code + d.text).toLowerCase().includes(q.toLowerCase())));

  const analyse = async (d: DocumentRecord) => {
    if (!c) return;
    try {
      const r = await analyzeDocument(c, d);
      await audit(c.id, reviewer, 'analyze_document', { code: d.code });
      notify(r.notes.length ? `${d.code}: ${r.notes[0]}` : `${d.code} analysed`, r.notes.length ? 'warn' : 'ok');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };

  if (!caseId) return null;
  return (
    <div ref={deskRef} className="relative grid h-full min-h-0" style={{ gridTemplateColumns: inspectorOpen ? '21% minmax(0,1fr) 29%' : '21% minmax(0,1fr) 44px' }}>
      {/* Evidence navigator */}
      <aside className="flex min-h-0 flex-col border-r border-white/5 bg-[rgba(16,16,20,.75)]" aria-label="Evidence navigator">
        <div className="space-y-2 border-b border-[var(--line)] p-3">
          <div className="relative">
            <Icon name="search" size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input className="field py-2 pl-8 text-[13px]" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search evidence" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...new Set(docs.map((d) => d.kind))] as ('all' | DocumentKind)[]).map((k) => (
              <button
                key={k}
                className="grid h-9 min-w-9 place-items-center rounded-xl px-1 transition"
                style={filter === k ? { background: `${k === 'all' ? '#3b82f6' : KIND_META[k].color}44`, boxShadow: `inset 0 0 0 1.5px ${k === 'all' ? '#3b82f6' : KIND_META[k].color}` } : { background: 'rgba(255,255,255,.04)' }}
                onClick={() => setFilter(k)}
                title={k === 'all' ? 'All' : KIND_META[k].label}
                aria-label={k === 'all' ? 'All' : KIND_META[k].label}
              >
                {k === 'all' ? <span className="text-[12px] font-semibold">All</span> : <ArtIcon name={KIND_ART[k]} size={26} />}
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-auto p-2">
          {shown.map((d) => {
            const running = jobs.some((j) => j.documentId === d.id && j.status === 'running');
            const on = doc?.id === d.id;
            const col = KIND_META[d.kind].color;
            return (
              <div key={d.id} className="flex items-center gap-2 rounded-2xl p-2 transition" style={on ? { background: `linear-gradient(120deg, ${col}44, transparent)`, boxShadow: `inset 0 0 0 1.5px ${col}` } : undefined}>
                <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => (selectDoc(d.id), setCompare(null))} data-testid={`doc-${d.code}`}>
                  <ArtIcon name={KIND_ART[d.kind]} size={40} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="font-display text-[14px] font-bold">{d.code}</span>
                      {d.basis && d.basis !== 'user' && <span className="h-2 w-2 rounded-full" style={{ background: d.basis === 'disputed' ? '#fbbf24' : d.basis === 'synthetic' ? '#c084fc' : '#4cff3a' }} title={d.basis} />}
                      <span className="sr-only">{running ? 'analysing' : d.status}</span>
                    </span>
                    <span className="block truncate text-[12px] text-[#c9c9d4]">{d.title.replace(/^(Witness Statement|Incident Report|Forensic Summary|Disclosure Log|911 Call Transcript)\s+—\s+/, '')}</span>
                  </span>
                </button>
                {d.status === 'analyzed' && !running && <ArtIcon name="check" size={22} />}
                <button className={`orb orb-sm orb-ai ${running ? 'animate-spin' : ''}`} disabled={running} onClick={() => analyse(d)} data-testid={`analyze-${d.code}`} title="Analyse with AI" aria-label={`Analyse ${d.code} with AI`}>
                  <Icon name="sparkle" size={14} />
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-center gap-2.5 border-t border-[var(--line)] p-3">
          <UploadButton caseId={caseId} icon />
          <PasteDialog caseId={caseId} icon />
          {docs.length > 0 && (
            <button
              className="orb orb-ai"
              onClick={async () => {
                for (const d of docs) await analyse(d);
              }}
              disabled={jobs.some((j) => j.status === 'running')}
              title="Analyse all with AI"
              aria-label="Analyse all with AI"
            >
              <Icon name="sparkle" size={18} />
            </button>
          )}
        </div>
      </aside>

      {/* Source document / comparison */}
      <section className="relative min-h-0 min-w-0" aria-label="Source document">
        {compare ? (
          <StatementCompare pair={compare} passages={passageMap} docs={docs} events={events} onClose={() => setCompare(null)} />
        ) : doc ? (
          <DocumentViewer doc={doc} passages={passages} source={selectedSource} job={docJob} onTextSelected={setSel} highlightAll={finding?.refs} people={people} passageFindings={passageFindings} />
        ) : (
          <div className="grid h-full place-items-center p-8 text-center">
            <div>
              <div className="font-display text-[20px]">Add the first piece of evidence</div>
              <p className="mt-1 text-[13px] text-[var(--muted)]">Upload .txt or text-based .pdf files, or paste text. Everything is indexed on this device.</p>
            </div>
          </div>
        )}
        <AnimatePresence>
          {sel && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass-panel absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl p-2 pl-3">
              <span className="mono max-w-[300px] truncate text-[11px] text-[var(--muted)]">
                {sel.passage.id} · “{sel.quote.slice(0, 50)}”
              </span>
              {attachMode && finding ? (
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    try {
                      await attachSource(finding, { passageId: sel.passage.id, documentId: sel.passage.documentId, quote: sel.quote, page: sel.passage.page, para: sel.passage.para }, reviewer!);
                      setAttachMode(null);
                      setSel(null);
                      notify('Source attached and verified');
                    } catch (e) {
                      notify((e as Error).message, 'error');
                    }
                  }}
                >
                  Attach to “{finding.title.slice(0, 24)}”
                </button>
              ) : (
                <button className="btn" onClick={() => navigator.clipboard?.writeText(`${sel.passage.id}: "${sel.quote}"`).then(() => notify('Citation copied'))}>
                  Copy citation
                </button>
              )}
              <button className="btn-ghost rounded p-1" onClick={() => setSel(null)} aria-label="Dismiss">
                <Icon name="close" size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* AI inspector */}
      <aside className="relative min-h-0 border-l border-white/5 bg-[rgba(16,16,20,.75)]" aria-label="AI inspector">
        {!inspectorOpen ? (
          <button className="h-full w-full text-[var(--muted)] hover:text-white" onClick={() => setInspectorOpen(true)} aria-label="Open inspector">
            <span className="mono block -rotate-90 whitespace-nowrap text-[11px] tracking-[.2em]">INSPECTOR</span>
          </button>
        ) : (
          <motion.div key={finding?.id ?? doc?.id} initial={{ opacity: 0, x: 24, scale: 0.98 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }} className="flex h-full min-h-0 flex-col">
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2.5">
              <span className="eyebrow">{finding ? 'Inspector · finding' : 'Inspector · document'}</span>
              <div className="flex gap-1">
                {finding && (
                  <button className="btn-ghost mono rounded px-1.5 text-[10.5px]" onClick={() => selectFinding(null)}>
                    back to document
                  </button>
                )}
                <button className="btn-ghost rounded p-1" onClick={() => setInspectorOpen(false)} aria-label="Collapse inspector">
                  <Icon name="close" size={14} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
              {finding ? (
                <FindingInspector f={finding} passages={passageMap} decisions={decisions} />
              ) : doc ? (
                <DocInspector doc={doc} findings={queue.filter((x) => x.finding.refs.some((r) => r.documentId === doc.id))} onAnalyse={() => analyse(doc)} running={!!docJob} />
              ) : null}
            </div>
          </motion.div>
        )}
      </aside>
      <SourceTrace container={deskRef} />
    </div>
  );
}

function FindingInspector({ f, passages, decisions }: { f: Finding; passages: Map<string, Passage>; decisions: import('@/core/types').Decision[] }) {
  const setCompare = useInvestigation((s) => s.setCompare);
  const m = TYPE_META[f.type];
  return (
    <>
      <div className="ai-surface rounded-2xl p-4" data-testid="ai-zone">
        <div className="flex items-center justify-between">
          <span className="eyebrow" style={{ color: 'var(--violet)' }}>
            {f.origin === 'rules' ? 'Rule suggestion' : 'AI suggestion'}
          </span>
          <OriginBadge origin={f.origin} />
        </div>
        <div className="eyebrow mt-3" style={{ color: m.color }}>
          {m.label}
        </div>
        <div className="font-display mt-1 text-[18px] leading-snug">{f.title}</div>
        <WidgetBody f={f} big passages={passages} />
        <p className="text-[13px] text-[#cfdae6]">{f.explanation}</p>
        {f.question && <p className="mt-2 text-[13px] text-[var(--violet)]">? {f.question}</p>}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <LabelTag label={f.label} />
        </div>
      </div>
      <div>
        <div className="eyebrow mb-2">Sources · {f.refs.length}</div>
        {f.refs.length === 0 && <p className="text-[12.5px] text-[var(--red)]">No source found in the provided materials.</p>}
        <div className="space-y-2">
          {f.refs.map((r) => (
            <div key={r.passageId + r.quote} className="rounded-xl border border-white/5 bg-black/25 p-3">
              <SourceCitation refData={r} navigate={false} />
              <p className="mt-2 text-[12.5px] leading-relaxed text-[#dbe5ef]">“{r.quote}”</p>
            </div>
          ))}
        </div>
        {(f.type === 'TIME' || f.type === 'DIFF') && f.refs.length >= 2 && (
          <button className="btn mt-2 w-full justify-center" onClick={() => setCompare([f.refs[0], f.refs[f.refs.length - 1]])}>
            <Icon name="split" size={14} /> Compare side by side
          </button>
        )}
      </div>
      <ReviewActions finding={f} decisions={decisions} compact />
    </>
  );
}

function DocInspector({ doc, findings, onAnalyse, running }: { doc: DocumentRecord; findings: { finding: Finding; decision: import('@/core/types').Decision | null }[]; onAnalyse: () => void; running: boolean }) {
  const summary = useSummary(doc.id);
  const selectFinding = useInvestigation((s) => s.selectFinding);
  const selectSource = useInvestigation((s) => s.selectSource);
  return (
    <>
      <div className="relative overflow-hidden rounded-3xl p-4" style={{ background: 'linear-gradient(150deg, rgba(168,85,247,.28), rgba(59,130,246,.14) 45%, rgba(20,20,28,.9))', boxShadow: 'inset 0 0 0 1px rgba(168,85,247,.45), 0 16px 50px rgba(124,58,237,.25)' }} data-testid="ai-summary">
        <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#a855f7] opacity-30 blur-3xl" />
        <div className="relative flex items-center justify-between gap-2">
          <span className="flex items-center gap-2.5 text-[16px] font-bold">
            <ArtIcon name="star" size={34} /> AI summary
          </span>
          {summary && (
            <span
              className="mono inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold text-white"
              style={summary.origin === 'on_device' ? { background: 'rgba(34,197,94,.25)', boxShadow: 'inset 0 0 0 1px #22c55e' } : summary.origin === 'in_cloud' ? { background: 'rgba(59,130,246,.25)', boxShadow: 'inset 0 0 0 1px #3b82f6' } : { background: 'rgba(255,255,255,.08)' }}
              data-testid="summary-route"
            >
              <Icon name={summary.origin === 'in_cloud' ? 'cloud' : 'chip'} size={11} />
              {summary.origin === 'on_device' ? 'ON-DEVICE · Nano' : summary.origin === 'in_cloud' ? 'IN-CLOUD · Gemini' : summary.origin}
            </span>
          )}
        </div>
        {summary ? (
          <ol className="relative mt-3.5 space-y-2.5">
            {summary.claims.map((cl, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }} className="flex gap-3 rounded-2xl bg-black/30 p-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white" style={{ background: ['linear-gradient(135deg,#4cff3a,#14b8a6)', 'linear-gradient(135deg,#3b82f6,#a855f7)', 'linear-gradient(135deg,#fbbf24,#fb923c)', 'linear-gradient(135deg,#ec4899,#a855f7)', 'linear-gradient(135deg,#22d3ee,#3b82f6)'][i % 5] }}>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] leading-snug text-[#f0f0f6]">{cl.text}</span>
                  <span className="mt-1.5 inline-flex items-center gap-1.5">
                    <ArtIcon name="check" size={16} />
                    <SourceCitation refData={cl.ref} compact navigate={false} />
                  </span>
                </span>
              </motion.li>
            ))}
            {summary.claims.length === 0 && <li className="text-[12.5px] text-[var(--muted)]">No claim survived citation verification.</li>}
          </ol>
        ) : (
          <button className="relative mt-3 flex w-full items-center gap-3 rounded-2xl bg-black/35 p-3 text-left transition hover:bg-black/50 disabled:opacity-50" onClick={onAnalyse} disabled={running}>
            <span className={`orb orb-ai ${running ? 'animate-spin' : ''}`}>
              <Icon name="sparkle" size={18} />
            </span>
            <span>
              <span className="block text-[14px] font-semibold">{running ? 'Analysing…' : 'Analyse this document'}</span>
              <span className="mono block text-[10.5px] text-[#c9c9d4]">cited bullets · every quote verified</span>
            </span>
          </button>
        )}
        {summary && (
          <button className="relative mt-2.5 inline-flex items-center gap-1.5 text-[11.5px] text-[#d8b4fe] hover:text-white disabled:opacity-50" onClick={onAnalyse} disabled={running}>
            <Icon name="sparkle" size={12} /> {running ? 'Analysing…' : 'Analyse again'}
          </button>
        )}
      </div>
      <div>
        <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
          <ArtIcon name="scales" size={28} /> Findings <span className="font-display text-[#fbbf24]">{findings.length}</span>
        </div>
        <div className="space-y-2">
          {findings.map(({ finding: f, decision }) => (
            <button
              key={f.id}
              className="w-full rounded-xl border border-white/5 bg-black/25 p-3 text-left hover:border-[rgba(88,216,255,.35)]"
              style={{ background: `linear-gradient(120deg, ${CATEGORY_META[categoryOf(f)].color}26, rgba(0,0,0,.25))`, boxShadow: `inset 3px 0 0 ${CATEGORY_META[categoryOf(f)].color}` }}
              onClick={() => {
                selectFinding(f.id);
                const r = f.refs.find((x) => x.documentId === doc.id) ?? f.refs[0];
                if (r) selectSource(r as SourceRef);
              }}
              data-testid="desk-finding"
            >
              <div className="flex items-start gap-2.5">
                <ArtIcon name={CATEGORY_ART[categoryOf(f)]} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium leading-snug">{f.title}</div>
                  <div className="mt-1.5">
                    <ReviewStatus decision={decision} />
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
