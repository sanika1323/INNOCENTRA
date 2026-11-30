import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCase, useDocuments, useEntities, useJobs, useReviewQueue } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { useAuth } from '@/services/auth';
import { analyzeDocument } from '@/services/analysis';
import { audit } from '@/services/review';
import type { DocumentKind, DocumentRecord } from '@/core/types';
import { KIND_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { AvatarStack } from '@/components/shared/Avatar';
import { ArtIcon, CATEGORY_ART, KIND_ART } from '@/components/shared/ArtIcon';
import { PasteDialog, UploadButton, ingestFiles } from '@/features/case-desk/Intake';
import { categoryOf, CATEGORY_META } from '@/core/categories';

const CaseDesk = lazy(() => import('@/features/case-desk/CaseDesk'));
const WitnessAnalysis = lazy(() => import('@/features/witnesses/WitnessAnalysis'));

/**
 * Evidence: one place for the material and the people in it.
 * Gallery of evidence cards → reader (source document + AI inspector) · People & accounts.
 */
export default function EvidenceHub() {
  const { caseId } = useParams();
  const [params, setParams] = useSearchParams();
  const { selectedDocId, selectedSource, compare } = useInvestigation();
  const view = params.get('view') === 'people' ? 'people' : 'evidence';
  const docs = useDocuments(caseId) ?? [];
  const people = (useEntities(caseId) ?? []).filter((e) => e.type === 'person');
  const reading = !!(selectedDocId || selectedSource || compare);

  if (!caseId) return null;
  if (reading && view === 'evidence')
    return (
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 items-center gap-3 border-b border-white/5 bg-[rgba(16,16,20,.6)] px-4 py-2">
          <button
            className="btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] text-[var(--muted)] hover:text-white"
            onClick={() => useInvestigation.setState({ selectedDocId: null, selectedSource: null, compare: null, selectedFindingId: null })}
            data-testid="back-to-gallery"
          >
            ← All evidence
          </button>
          <span className="mono text-[11px] text-[var(--muted)]">{compare ? 'Side-by-side comparison' : 'Reader'}</span>
        </div>
        <div className="min-h-0 flex-1">
          <Suspense fallback={null}>
            <CaseDesk />
          </Suspense>
        </div>
      </div>
    );

  return (
    <div className="h-full overflow-y-auto" data-testid="evidence-hub">
      <div className="mx-auto max-w-[1560px] px-6 pb-16 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="seg" role="tablist">
            {(
              [
                ['evidence', 'Evidence', docs.length, 'evidence', '#3B82F6'],
                ['people', 'People', people.length, 'story', '#4CFF3A'],
              ] as const
            ).map(([k, l, n, art, col]) => (
              <button
                key={k}
                role="tab"
                aria-pressed={view === k}
                onClick={() => setParams(k === 'people' ? { view: 'people' } : {})}
                className="relative z-0 inline-flex items-center gap-2.5 !py-1.5 !pl-1.5 !pr-4 text-[14px] font-semibold"
                style={view === k ? { background: `linear-gradient(120deg, ${col}55, ${col}14)`, boxShadow: `inset 0 0 0 1.5px ${col}`, borderRadius: 12 } : undefined}
                data-testid={`view-${k}`}
              >
                <ArtIcon name={art} size={30} /> {l} <span className="font-display text-[15px]" style={{ color: col }}>{n}</span>
              </button>
            ))}
          </div>
          {view === 'evidence' && <IntakeBar caseId={caseId} docs={docs} />}
        </div>
        <div className="mt-5">
          {view === 'evidence' ? (
            <Gallery caseId={caseId} docs={docs} />
          ) : (
            <Suspense fallback={null}>
              <WitnessAnalysis embedded />
            </Suspense>
          )}
        </div>
      </div>
    </div>
  );
}

function useAnalyse() {
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const { caseId } = useParams();
  const c = useCase(caseId);
  return async (d: DocumentRecord) => {
    if (!c) return;
    try {
      const r = await analyzeDocument(c, d);
      await audit(c.id, reviewer, 'analyze_document', { code: d.code });
      notify(r.notes.length ? `${d.code}: ${r.notes[0]}` : `${d.code} analysed`, r.notes.length ? 'warn' : 'ok');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
}

function IntakeBar({ caseId, docs }: { caseId: string; docs: DocumentRecord[] }) {
  const jobs = useJobs(caseId) ?? [];
  const analyse = useAnalyse();
  if (!docs.length) return null; // the empty-state dropzone carries the intake buttons
  return (
    <div className="flex items-center gap-2.5">
      <UploadButton caseId={caseId} icon />
      <PasteDialog caseId={caseId} icon />
      <button
        className="orb orb-ai !h-11 !w-11"
        onClick={async () => {
          for (const d of docs) await analyse(d);
        }}
        disabled={jobs.some((j) => j.status === 'running')}
        title="Analyse all with AI"
        aria-label="Analyse all with AI"
        data-testid="analyse-all"
      >
        <Icon name="sparkle" size={20} />
      </button>
    </div>
  );
}

function Gallery({ caseId, docs }: { caseId: string; docs: DocumentRecord[] }) {
  const queue = useReviewQueue(caseId) ?? [];
  const entities = useEntities(caseId) ?? [];
  const jobs = useJobs(caseId) ?? [];
  const selectDoc = useInvestigation((s) => s.selectDoc);
  const analyse = useAnalyse();
  const [kind, setKind] = useState<'all' | DocumentKind>('all');
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState('');
  const kinds = useMemo(() => [...new Set(docs.map((d) => d.kind))], [docs]);
  const shown = docs.filter((d) => kind === 'all' || d.kind === kind);
  const findingsOf = (d: DocumentRecord) => queue.filter((q) => q.finding.refs.some((r) => r.documentId === d.id));
  const peopleOf = (d: DocumentRecord) => {
    const author = d.author?.split(',')[0].trim().toLowerCase();
    return entities.filter((e) => e.type === 'person' && (e.statementDocs?.includes(d.id) || (author && e.name.toLowerCase() === author) || e.refs.some((r) => r.documentId === d.id)));
  };
  const drop = async (files: File[]) => {
    setDrag(false);
    if (files.length) await ingestFiles(caseId, files, setStatus);
  };

  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setDrag(true))}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        drop([...e.dataTransfer.files]);
      }}
      className="relative"
    >
      {kinds.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {(['all', ...kinds] as ('all' | DocumentKind)[]).map((k) => {
            const meta = k === 'all' ? null : KIND_META[k];
            const on = kind === k;
            return (
              <button key={k} className="chip" onClick={() => setKind(k)} style={on ? { borderColor: meta?.color ?? 'var(--cyan)', color: meta?.color ?? 'var(--cyan)' } : undefined}>
                {k !== 'all' && <ArtIcon name={KIND_ART[k]} size={20} />}
                {meta?.label ?? 'All'} <span className="opacity-60">{k === 'all' ? docs.length : docs.filter((d) => d.kind === k).length}</span>
              </button>
            );
          })}
        </div>
      )}

      {docs.length === 0 ? (
        <div className={`grid min-h-[420px] place-items-center rounded-[32px] border-2 border-dashed p-10 text-center transition ${drag ? 'border-[var(--cyan)] bg-[rgba(88,216,255,.06)]' : 'border-white/10'}`} data-testid="dropzone">
          <div>
            <motion.img src="/brand/art/media.webp" alt="" aria-hidden animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 3 }} className="mx-auto h-[170px] rounded-3xl shadow-[0_20px_60px_rgba(59,130,246,.35)]" />
            <div className="font-display mt-6 text-[26px]">Drop your case files here</div>
            <div className="mt-3 flex justify-center gap-2">
              {(['doc', 'audio', 'photo', 'video', 'map'] as const).map((n) => (
                <ArtIcon key={n} name={n} size={34} />
              ))}
            </div>
            <div className="mt-2 text-[12.5px] text-[var(--muted)]">.txt · .pdf · stays on this device</div>
            <div className="mt-6 flex justify-center gap-2">
              <UploadButton caseId={caseId} label="Choose files" />
              <PasteDialog caseId={caseId} />
            </div>
            {status && <div className="mono mt-3 text-[11px] text-[var(--cyan)]">{status}</div>}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-5">
          {shown.map((d, i) => {
            const meta = KIND_META[d.kind];
            const fs = findingsOf(d);
            const ppl = peopleOf(d);
            const running = jobs.some((j) => j.documentId === d.id && j.status === 'running');
            const cats = [...new Set(fs.map((q) => categoryOf(q.finding)))];
            return (
              <motion.div
                key={d.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 12) * 0.04 }}
                whileHover={{ y: -6 }}
                className="group shine relative flex h-[268px] flex-col overflow-hidden rounded-[26px]"
                style={{ background: `linear-gradient(170deg, ${meta.color}cc 0%, ${meta.color}55 32%, #15151b 68%)`, boxShadow: `inset 0 0 0 1px ${meta.color}88, 0 18px 50px ${meta.color}2e` }}
                data-testid="evidence-card"
              >
                <div className="pointer-events-none absolute -right-6 -top-8 h-36 w-36 rounded-full opacity-60 blur-2xl" style={{ background: meta.color }} />
                <button className="relative flex flex-1 flex-col p-5 text-left" onClick={() => selectDoc(d.id)} data-testid={`doc-${d.code}`} aria-label={`Open ${d.code} ${d.title}`}>
                  <div className="flex items-start justify-between">
                    <ArtIcon name={KIND_ART[d.kind]} size={72} glow={`${meta.color}aa`} className="ring-2 ring-white/20" />
                    <div className="text-right">
                      <div className="font-display text-[22px] font-bold drop-shadow">{d.code}</div>
                      {d.basis && d.basis !== 'user' && (
                        <span className="mt-1 inline-block h-3 w-3 rounded-full ring-2 ring-black/40" style={{ background: d.basis === 'disputed' ? '#fbbf24' : d.basis === 'synthetic' ? '#c084fc' : '#4cff3a', boxShadow: `0 0 10px ${d.basis === 'disputed' ? '#fbbf24' : d.basis === 'synthetic' ? '#c084fc' : '#4cff3a'}` }} title={d.basis === 'disputed' ? 'Disputed positions' : d.basis === 'synthetic' ? 'Synthetic' : 'Established record'} />
                      )}
                    </div>
                  </div>
                  <div className="font-display mt-4 line-clamp-2 text-[17px] font-semibold leading-snug">{d.title.replace(/^(Witness Statement|Incident Report|Forensic Summary|Disclosure Log|911 Call Transcript)\s+—\s+/, '')}</div>
                  <div className="flex-1" />
                </button>
                <div className="relative flex items-center gap-2 border-t border-white/10 bg-black/30 px-4 py-2.5">
                  {ppl.length > 0 && <AvatarStack people={ppl} max={3} size={26} />}
                  <div className="flex items-center -space-x-1.5">
                    {cats.map((k) => (
                      <span key={k} title={`${CATEGORY_META[k].label}: ${fs.filter((q) => categoryOf(q.finding) === k).length}`}>
                        <ArtIcon name={CATEGORY_ART[k]} size={26} className="ring-2 ring-[#15151b]" />
                      </span>
                    ))}
                  </div>
                  <div className="flex-1" />
                  {d.status === 'analyzed' && !running && (
                    <span title="Analysed by AI">
                      <ArtIcon name="check" size={26} />
                    </span>
                  )}
                  <button className={`orb orb-sm orb-ai ${running ? 'animate-spin' : ''}`} disabled={running} onClick={() => analyse(d)} data-testid={`analyze-${d.code}`} title={running ? 'Analysing…' : d.status === 'analyzed' ? 'Analyse again with AI' : 'Analyse with AI'} aria-label={`Analyse ${d.code} with AI`}>
                    <Icon name="sparkle" size={15} />
                  </button>
                </div>
              </motion.div>
            );
          })}
          <button
            className={`grid min-h-[268px] place-items-center rounded-[26px] border-2 border-dashed text-center transition ${drag ? 'border-[var(--cyan)] bg-[rgba(88,216,255,.06)]' : 'border-white/10 hover:border-white/25'}`}
            onClick={() => document.querySelector<HTMLInputElement>('[data-testid="file-input"]')?.click()}
          >
            <div>
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#4cff3a] via-[#3b82f6] to-[#a855f7] text-[30px] font-light text-white shadow-[0_0_40px_rgba(59,130,246,.5)]">+</div>
              <div className="mt-3 flex justify-center gap-1.5">
                {(['doc', 'audio', 'photo', 'video'] as const).map((n) => (
                  <ArtIcon key={n} name={n} size={28} />
                ))}
              </div>
              {status && <div className="mono mt-2 text-[10.5px] text-[var(--cyan)]">{status}</div>}
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
