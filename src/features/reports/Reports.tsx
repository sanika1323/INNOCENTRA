import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useCase, useDecisions, useDocuments, useFindings, usePassages } from '@/data/hooks';
import { useAuth } from '@/services/auth';
import { useRuntime } from '@/store/runtime.store';
import { audit } from '@/services/review';
import { draftNarrative, reportHtml, reportItems, reportMarkdown, validateReport, type Narrative } from '@/services/report';
import { LabelTag, ReviewStatus, SourceCitation } from '@/components/shared/Evidence';
import { ArtIcon, CATEGORY_ART, LABEL_ART } from '@/components/shared/ArtIcon';
import { categoryOf, CATEGORY_META } from '@/core/categories';
import type { FindingCategory } from '@/core/types';
import { Icon } from '@/components/shared/Icon';

/** Report builder: dark shell, clean legal-document preview, citation validation before export. */
export default function Reports() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId) ?? [];
  const findingsQ = useFindings(caseId);
  const decisionsQ = useDecisions(caseId);
  const loaded = findingsQ !== undefined && decisionsQ !== undefined;
  const findings = useMemo(() => findingsQ ?? [], [findingsQ]);
  const decisions = useMemo(() => decisionsQ ?? [], [decisionsQ]);
  const passages = usePassages(caseId) ?? [];
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const all = useMemo(() => reportItems(findings, decisions), [findings, decisions]);
  const [included, setIncluded] = useState<Set<string> | null>(null);
  const [narrative, setNarrative] = useState<Narrative | null>(null);
  const [withNarrative, setWithNarrative] = useState(true);
  const [drafting, setDrafting] = useState(false);
  const [exported, setExported] = useState<string | null>(null);

  // default selection: reviewer-approved findings (confirmed or resolved)
  useEffect(() => {
    if (included === null && loaded) setIncluded(new Set(all.filter((i) => i.decision && ['confirmed', 'resolved'].includes(i.decision.decision)).map((i) => i.finding.id)));
  }, [all, included, loaded]);
  const sel = all.filter((i) => included?.has(i.finding.id));
  const issues = useMemo(() => validateReport(sel, passages), [sel, passages]);
  const blocks = issues.filter((i) => i.severity === 'block');
  const html = c ? reportHtml(c, docs, sel, withNarrative ? narrative : null, reviewer?.name ?? 'reviewer') : '';

  const download = async (name: string, body: string, type: string) => {
    if (blocks.length) return notify('Fix blocking citation issues before export', 'error');
    const url = URL.createObjectURL(new Blob([body], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    await audit(c!.id, reviewer, 'export_report', { name, findings: sel.length });
    setExported(`${name} handed to your browser's downloads at ${new Date().toLocaleTimeString()}`);
  };

  if (!c) return null;
  const slug = c.caseRef.replace(/[^a-z0-9]+/gi, '-');
  const verifiedRefs = sel.reduce((n, i) => n + i.finding.refs.filter((r) => r.verified !== false).length, 0);
  const cats = (['overlooked', 'contradiction', 'alternative', 'unresolved'] as FindingCategory[]).map((k) => ({ k, n: sel.filter((i) => categoryOf(i.finding) === k).length }));
  const printPdf = () => {
    const w = window.open('', '_blank');
    if (!w) return notify('Pop-up blocked: allow pop-ups to print', 'warn');
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  };
  return (
    <div className="grid h-full min-h-0 grid-cols-[360px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col border-r border-white/[.06] bg-[#0f0f13]">
        <div className="flex items-center gap-3 border-b border-white/[.06] p-4">
          <ArtIcon name="shield" size={40} />
          <div>
            <div className="font-display text-[18px] font-semibold">Build report</div>
            <div className="text-[12px] text-[var(--muted)]">{sel.length} of {all.length} selected</div>
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
          {all.map(({ finding: f, decision }) => {
            const on = !!included?.has(f.id);
            const col = CATEGORY_META[categoryOf(f)].color;
            return (
              <label key={f.id} className="flex cursor-pointer items-center gap-3 rounded-2xl p-2.5 transition" style={{ background: on ? `linear-gradient(120deg, ${col}33, transparent)` : 'rgba(255,255,255,.03)', boxShadow: `inset 0 0 0 1px ${on ? col : 'rgba(255,255,255,.06)'}` }}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={(e) =>
                    setIncluded((s) => {
                      const n = new Set(s ?? []);
                      if (e.target.checked) n.add(f.id);
                      else n.delete(f.id);
                      return n;
                    })
                  }
                  data-testid="report-include"
                />
                <ArtIcon name={LABEL_ART[f.label]} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[13px] font-medium">{f.title}</span>
                  <span className="mt-1 block">
                    <ReviewStatus decision={decision} />
                  </span>
                </span>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: on ? col : 'rgba(255,255,255,.08)', color: on ? '#0b0b0f' : 'transparent' }}>
                  ✓
                </span>
              </label>
            );
          })}
        </div>
        <div className="space-y-2.5 border-t border-white/[.06] p-4">
          {sel.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">Select findings to include.</p>}
          {issues.length === 0 && sel.length > 0 && (
            <p className="flex items-center gap-2 text-[12.5px] text-[#4cff3a]" data-testid="validation-ok">
              <ArtIcon name="check" size={20} /> All {sel.length} findings have verified citations.
            </p>
          )}
          <ul className="max-h-24 space-y-1 overflow-auto">
            {issues.map((i, k) => (
              <li key={k} className="text-[12px]" style={{ color: i.severity === 'block' ? 'var(--red)' : 'var(--amber)' }}>
                {i.severity === 'block' ? '✕' : '!'} {all.find((a) => a.finding.id === i.findingId)?.finding.title}: {i.message}
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <label className="flex flex-1 items-center gap-2 text-[12.5px]">
              <input type="checkbox" checked={withNarrative} onChange={(e) => setWithNarrative(e.target.checked)} /> AI narrative
            </label>
            <button
              className="btn py-1.5 text-[12px]"
              disabled={drafting || sel.length === 0}
              onClick={async () => {
                setDrafting(true);
                const r = await draftNarrative(c, sel);
                setDrafting(false);
                if ('error' in r) notify(r.error, 'warn');
                else {
                  setNarrative(r);
                  if (r.dropped) notify(`${r.dropped} narrative paragraph(s) dropped: they cited findings outside the report`, 'warn');
                }
              }}
            >
              <Icon name="sparkle" size={13} /> {drafting ? 'Drafting…' : narrative ? 'Redraft' : 'Draft'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button className="btn btn-primary justify-center" disabled={!sel.length || blocks.length > 0} onClick={() => download(`${slug}-review.html`, html, 'text/html')} data-testid="export-html">
              <Icon name="download" size={14} /> HTML
            </button>
            <button className="btn justify-center" disabled={!sel.length || blocks.length > 0} onClick={() => download(`${slug}-review.md`, reportMarkdown(c, sel), 'text/markdown')}>
              <Icon name="download" size={14} /> MD
            </button>
            <button className="btn justify-center" disabled={!sel.length || blocks.length > 0} onClick={printPdf}>
              <Icon name="print" size={14} /> PDF
            </button>
          </div>
          {exported && <p className="mono text-[11px] text-[#4cff3a]" data-testid="exported">{exported}</p>}
        </div>
      </aside>

      <section className="min-h-0 overflow-auto p-6" aria-label="Report preview" data-testid="report-preview">
        <div className="mx-auto max-w-[980px] space-y-5">
          <div className="banner-art h-[220px] ring-1 ring-white/10">
            <img src="/brand/art/scales.webp" alt="" aria-hidden />
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,11,15,.92)_0%,rgba(11,11,15,.55)_55%,transparent)]" />
            <div className="absolute inset-y-0 left-0 flex flex-col justify-center p-8">
              <div className="mono text-[11px] uppercase tracking-[.2em] text-[#ffd666]">Evidence review report</div>
              <div className="font-display mt-2 text-[32px] font-bold leading-tight">{c.title}</div>
              <div className="mono mt-1 text-[11px] text-[#c9c9d4]">
                {[c.caseRef, c.jurisdiction].filter(Boolean).join(' · ')} · {new Date().toISOString().slice(0, 10)} · {reviewer?.name ?? 'reviewer'}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-black/50 px-3 py-1 text-[12px] ring-1 ring-white/15">{sel.length} findings</span>
                <span className="rounded-full bg-[rgba(76,255,58,.15)] px-3 py-1 text-[12px] text-[#b6ff9e] ring-1 ring-[rgba(76,255,58,.45)]">✓ {verifiedRefs} verified citations</span>
                <span className="rounded-full bg-black/50 px-3 py-1 text-[12px] text-[#fde68a] ring-1 ring-[rgba(251,191,36,.4)]">Decision support only</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {cats.map(({ k, n }) => (
              <div key={k} className="flex items-center gap-3 rounded-2xl p-3.5" style={{ background: `linear-gradient(130deg, ${CATEGORY_META[k].color}30, #131318)`, boxShadow: `inset 0 0 0 1px ${CATEGORY_META[k].color}44` }}>
                <ArtIcon name={CATEGORY_ART[k]} size={40} />
                <div>
                  <div className="font-display text-[26px] font-bold leading-none" style={{ color: CATEGORY_META[k].color }}>
                    {n}
                  </div>
                  <div className="text-[11.5px] text-[#c9c9d4]">{CATEGORY_META[k].short}</div>
                </div>
              </div>
            ))}
          </div>

          {withNarrative && narrative && (
            <div className="rounded-3xl bg-[linear-gradient(130deg,rgba(168,85,247,.22),#131318)] p-6 ring-1 ring-[rgba(168,85,247,.4)]">
              <div className="flex items-center gap-2">
                <ArtIcon name="star" size={28} />
                <span className="font-display text-[18px] font-semibold">AI narrative</span>
                <span className="mono ml-auto text-[10.5px] text-[var(--muted)]">{narrative.source === 'on_device' ? 'ON-DEVICE' : 'IN-CLOUD'} · approved findings only</span>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed text-[#e4e4ec]">{narrative.overview}</p>
              {narrative.sections.map((sec) => (
                <div key={sec.heading} className="mt-3">
                  <div className="text-[14px] font-semibold">{sec.heading}</div>
                  {sec.paragraphs.map((p, i) => (
                    <p key={i} className="mt-1 text-[13.5px] leading-relaxed text-[#d4d4de]">
                      {p.text}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}

          {sel.map(({ finding: f, decision }, i) => {
            const m = CATEGORY_META[categoryOf(f)];
            return (
              <div key={f.id} className="rounded-3xl p-5" style={{ background: `linear-gradient(130deg, ${m.color}1f, #131318 60%)`, boxShadow: `inset 4px 0 0 ${m.color}, inset 0 0 0 1px rgba(255,255,255,.07)` }}>
                <div className="flex items-start gap-3">
                  <ArtIcon name={LABEL_ART[f.label]} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono text-[11px] text-[var(--muted)]">#{i + 1}</span>
                      <LabelTag label={f.label} />
                      <ReviewStatus decision={decision} />
                    </div>
                    <div className="font-display mt-1.5 text-[19px] font-semibold leading-snug">{f.title}</div>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#d4d4de]">{f.explanation}</p>
                  </div>
                </div>
                <div className="mt-3 space-y-2 pl-[52px]">
                  {f.refs.map((r, k) => (
                    <div key={r.passageId + k} className="rounded-xl bg-black/35 p-3">
                      <SourceCitation refData={r} compact />
                      <p className="mt-1.5 text-[13px] italic text-[#e4e4ec]">“{r.quote}”</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {sel.length === 0 && (
            <div className="grid place-items-center rounded-3xl border-2 border-dashed border-white/10 p-12 text-center">
              <ArtIcon name="shield" size={64} />
              <div className="mt-3 text-[14px] text-[var(--muted)]">Pick findings on the left. Reviewer-confirmed ones are added automatically.</div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
