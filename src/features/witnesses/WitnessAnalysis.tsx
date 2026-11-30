import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useCase, useDocuments, useEntities, useEvents, useFindings, usePassages } from '@/data/hooks';
import { useRuntime } from '@/store/runtime.store';
import { useAuth } from '@/services/auth';
import { runComparison } from '@/services/analysis';
import { audit } from '@/services/review';
import { normalise } from '@/core/verifier';
import type { SourceRef } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { SourceCitation } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { StatementCompare } from '@/features/case-desk/StatementCompare';
import { Avatar } from '@/components/shared/Avatar';
import { ArtIcon, type ArtIconName } from '@/components/shared/ArtIcon';
import { personColor } from '@/features/story/storyModel';

function topicArt(t: string): ArtIconName {
  const x = t.toLowerCase();
  if (/confess|statement|interview|videotap/.test(x)) return 'video';
  if (/dna|forensic|print|hair|semen/.test(x)) return 'story';
  if (/time|when|date/.test(x)) return 'info';
  if (/alone|group|accomplice|weapon/.test(x)) return 'alert';
  if (/outcome|pardon|conviction|sentence|plea/.test(x)) return 'scales';
  if (/jacket|cloth|vehicle|car|truck|colour|color/.test(x)) return 'photo';
  if (/place|location|where|scene/.test(x)) return 'map';
  return 'doc';
}

interface Cell {
  value: string;
  ref: SourceRef;
}

/** Witness Analysis: every account side by side. Differences are marked, never resolved. */
export default function WitnessAnalysis({ embedded = false }: { embedded?: boolean }) {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId) ?? [];
  const entities = useEntities(caseId) ?? [];
  const events = useEvents(caseId) ?? [];
  const findings = useFindings(caseId) ?? [];
  const passages = usePassages(caseId) ?? [];
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const [busy, setBusy] = useState(false);
  const [compare, setCompare] = useState<[SourceRef, SourceRef] | null>(null);
  const pmap = useMemo(() => new Map(passages.map((p) => [p.id, p])), [passages]);

  const people = useMemo(() => entities.filter((e) => e.type === 'person'), [entities]);
  // statements per person: curated statementDocs, else documents they authored
  const docsOf = (p: EntityRecord) =>
    p.statementDocs?.length ? p.statementDocs : docs.filter((d) => d.author?.split(',')[0].trim().toLowerCase() === p.name.toLowerCase()).map((d) => d.id);

  const { topics, matrix } = useMemo(() => {
    const m = new Map<string, Map<string, Cell>>(); // person → topic → cell
    const put = (pid: string, topic: string, cell: Cell) => {
      if (!m.has(pid)) m.set(pid, new Map());
      if (!m.get(pid)!.has(topic)) m.get(pid)!.set(topic, cell);
    };
    for (const p of people) {
      p.claims?.forEach((cl) => put(p.id, cl.topic, { value: cl.value, ref: cl.ref }));
      const mine = new Set(docsOf(p));
      events.filter((e) => e.kind === 'incident' && mine.has(e.documentId) && e.minutes != null).forEach((e) => put(p.id, 'Incident time', { value: e.timeText, ref: e.refs[0] }));
      findings
        .filter((f) => f.type === 'DIFF' && f.origin !== 'curated' && f.refs.length >= 2 && new Set(f.refs.map((r) => r.documentId)).size > 1)
        .forEach((f) => f.refs.filter((r) => mine.has(r.documentId)).forEach((r) => put(p.id, f.title, { value: r.quote, ref: r })));
    }
    const topicSet: string[] = [];
    m.forEach((row) => row.forEach((_, t) => !topicSet.includes(t) && topicSet.push(t)));
    return { topics: topicSet, matrix: m };
  }, [people, events, findings, docs]); // eslint-disable-line react-hooks/exhaustive-deps

  const conflictCols = useMemo(() => {
    const out = new Map<string, string>(); // topic → majority value
    for (const t of topics) {
      const vals = [...matrix.values()].map((r) => r.get(t)?.value).filter((v): v is string => !!v);
      const norm = vals.map((v) => normalise(v));
      if (new Set(norm).size > 1) {
        const counts = new Map<string, number>();
        norm.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
        out.set(t, [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]);
      }
    }
    return out;
  }, [topics, matrix]);

  const rows = people.filter((p) => matrix.has(p.id));
  const involvement = (p: EntityRecord) => {
    const mine = new Set(docsOf(p));
    return findings.filter((f) => f.refs.some((r) => mine.has(r.documentId)) && (f.type === 'TIME' || f.type === 'DIFF')).length;
  };
  const openCompare = (topic: string) => {
    const cells = rows.map((p) => matrix.get(p.id)?.get(topic)).filter((x): x is Cell => !!x);
    const distinct: Cell[] = [];
    cells.forEach((cl) => !distinct.some((d) => normalise(d.value) === normalise(cl.value)) && distinct.push(cl));
    if (distinct.length >= 2) setCompare([distinct[0].ref, distinct[1].ref]);
  };

  if (!caseId || !c) return null;
  return (
    <div className={embedded ? '' : 'h-full overflow-y-auto'} data-testid="witness-analysis">
      <div className={embedded ? 'space-y-6' : 'mx-auto max-w-[1500px] space-y-6 p-6'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-[13px] text-[var(--muted)]">
            <ArtIcon name="alert" size={26} /> <span>differences highlighted · never resolved · no credibility scores</span>
          </div>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await runComparison(c);
                await audit(c.id, reviewer, 'run_compare', { status: r.status, added: r.added });
                notify(r.status === 'ok' ? `${r.added} new item(s) from statement comparison` : r.reason, r.status === 'ok' ? 'ok' : 'warn');
              } finally {
                setBusy(false);
              }
            }}
            data-testid="run-compare"
          >
            <Icon name="sparkle" size={14} /> {busy ? 'Comparing…' : 'AI compare'}
          </button>
        </div>

        <div className="row-scroll" style={{ gridAutoColumns: 'min(220px, 70vw)' }}>
          {people.map((p, i) => {
            const n = involvement(p);
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="shine card-lift relative overflow-hidden rounded-[24px] p-5"
                style={{ background: `radial-gradient(120% 80% at 50% 0%, ${personColor(p.role)}55, transparent 65%), linear-gradient(165deg, ${personColor(p.role)}1c, #131318)`, boxShadow: `inset 0 0 0 1px ${personColor(p.role)}33` }}
                data-testid="witness-card"
              >
                <div className="flex flex-col items-center text-center">
                  <Avatar p={p} size={64} />
                  <div className="mt-3 w-full truncate text-[15px] font-medium">{p.name}</div>
                  <div className="mono mt-1 w-full truncate text-[10px] uppercase tracking-[.12em]" style={{ color: personColor(p.role) }}>
                    {p.role ?? 'statement author'}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-xl bg-black/30 py-2">
                    <div className="font-display text-[20px] leading-none">{docsOf(p).length}</div>
                    <div className="mt-1 text-[10.5px] text-[var(--muted)]">statements</div>
                  </div>
                  <div className="rounded-xl bg-black/30 py-2">
                    <div className="font-display text-[20px] leading-none" style={{ color: n ? '#ff8a95' : undefined }}>
                      {n}
                    </div>
                    <div className="mt-1 text-[10.5px] text-[var(--muted)]">conflicts</div>
                  </div>
                </div>
              </motion.div>
            );
          })}
          {people.length === 0 && <p className="text-[13px] text-[var(--muted)]">No people yet. Add statements or analyse documents to extract them.</p>}
        </div>

        {rows.length > 0 && (
          <div className="glass overflow-x-auto rounded-2xl" data-testid="account-matrix">
            <table className="w-full min-w-[760px] border-collapse text-[13px]">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-[#16161b] px-4 py-3 text-left font-normal">
                    <span className="eyebrow">Account</span>
                  </th>
                  {topics.map((t) => (
                    <th key={t} className="px-3 py-3 text-left align-bottom font-normal">
                      <div className="flex items-center gap-2">
                        <ArtIcon name={topicArt(t)} size={30} />
                        <span className="text-[13.5px] font-semibold" style={{ color: conflictCols.has(t) ? '#fbbf24' : undefined }}>
                          {t}
                        </span>
                      </div>
                      {conflictCols.has(t) && (
                        <button className="mono mt-1 text-[10.5px] text-[var(--amber)] hover:underline" onClick={() => openCompare(t)} data-testid="compare-topic">
                          ⚡ differ · compare →
                        </button>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-t border-white/5">
                    <td className="sticky left-0 z-10 bg-[#16161b] px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar p={p} size={34} />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{p.name}</div>
                          <div className="truncate text-[11px]" style={{ color: personColor(p.role) }}>
                            {p.role}
                          </div>
                        </div>
                      </div>
                    </td>
                    {topics.map((t) => {
                      const cell = matrix.get(p.id)?.get(t);
                      const off = cell && conflictCols.has(t) && normalise(cell.value) !== conflictCols.get(t);
                      return (
                        <td key={t} className="px-3 py-3 align-top">
                          {cell ? (
                            <div className={`rounded-xl px-3 py-2 ${off ? 'bg-[linear-gradient(120deg,rgba(255,46,85,.28),rgba(255,46,85,.06))] ring-1 ring-[rgba(255,46,85,.7)]' : conflictCols.has(t) ? 'bg-[rgba(251,191,36,.07)] ring-1 ring-[rgba(251,191,36,.3)]' : 'bg-white/[.04]'}`} data-testid={off ? 'cell-differs' : undefined}>
                              <div className="flex items-start gap-2">
                                {off && <ArtIcon name="alert" size={20} />}
                                <div className="line-clamp-3 font-medium leading-snug">{cell.value}</div>
                              </div>
                              <div className="mt-1.5">
                                <SourceCitation refData={cell.ref} compact />
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-[#55657c]">not stated</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <AnimatePresence>
          {compare && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass h-[520px] overflow-hidden rounded-2xl">
              <StatementCompare pair={compare} passages={pmap} docs={docs} events={events} onClose={() => setCompare(null)} />
            </motion.div>
          )}
        </AnimatePresence>
        {!compare && rows.length > 0 && conflictCols.size === 0 && <p className="text-[12.5px] text-[var(--muted)]">No differing accounts found yet. Try “Compare statements with AI”.</p>}

      </div>
    </div>
  );
}
