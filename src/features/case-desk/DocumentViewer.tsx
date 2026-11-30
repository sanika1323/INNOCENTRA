import { useEffect, useMemo, useRef, useState } from 'react';
import type { DocumentRecord, FindingCategory, Job, Passage, SourceRef } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { ArtIcon, CATEGORY_ART, KIND_ART } from '@/components/shared/ArtIcon';
import { AvatarStack } from '@/components/shared/Avatar';
import { personColor } from '@/features/story/storyModel';
import { CATEGORY_META } from '@/core/categories';
import { locate } from '@/core/verifier';
import { KIND_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';

export interface ViewerSelection {
  passage: Passage;
  quote: string;
}

/**
 * Source document viewer. Highlights ONLY a range that was located in the passage; if a citation
 * can't be located, it outlines the paragraph and says so rather than implying an exact citation.
 */
export function DocumentViewer({
  doc,
  passages,
  source,
  job,
  onTextSelected,
  highlightAll,
  people = [],
  passageFindings,
}: {
  doc: DocumentRecord;
  passages: Passage[];
  source: SourceRef | null;
  job: Job | undefined;
  onTextSelected?: (s: ViewerSelection | null) => void;
  highlightAll?: SourceRef[];
  people?: EntityRecord[];
  passageFindings?: Map<string, FindingCategory[]>;
}) {
  const pages = useMemo(() => [...new Set(passages.map((p) => p.page))].sort((a, b) => a - b), [passages]);
  const [page, setPage] = useState(pages[0] ?? 1);
  const paperRef = useRef<HTMLDivElement>(null);
  const [paperH, setPaperH] = useState(600);
  const target = source && source.documentId === doc.id ? source : null;

  useEffect(() => {
    if (target) setPage(target.page);
  }, [target]);
  useEffect(() => {
    if (!pages.includes(page)) setPage(pages[0] ?? 1);
  }, [pages, page]);
  useEffect(() => {
    if (!target) return;
    const el = paperRef.current?.querySelector(`[data-passage="${CSS.escape(target.passageId)}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [target, page]);
  useEffect(() => {
    if (!paperRef.current) return;
    const ro = new ResizeObserver(() => setPaperH(paperRef.current?.scrollHeight ?? 600));
    ro.observe(paperRef.current);
    return () => ro.disconnect();
  }, []);

  const onMouseUp = () => {
    if (!onTextSelected) return;
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? '';
    if (!sel || text.length < 3) return onTextSelected(null);
    const node = sel.anchorNode?.parentElement?.closest('[data-passage]');
    const p = passages.find((x) => x.id === node?.getAttribute('data-passage'));
    if (!p || !locate(p.text, text)) return onTextSelected(null);
    onTextSelected({ passage: p, quote: text });
  };

  const scanning = job?.status === 'running';
  const pagePassages = passages.filter((p) => p.page === page);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="relative flex items-center justify-between gap-3 overflow-hidden border-b border-white/[.06] px-5 py-3.5" style={{ background: `linear-gradient(110deg, ${KIND_META[doc.kind].color}55, ${KIND_META[doc.kind].color}14 45%, transparent)` }}>
        <div className="flex min-w-0 items-center gap-3.5">
          <ArtIcon name={KIND_ART[doc.kind]} size={54} glow={`${KIND_META[doc.kind].color}88`} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-[20px] font-bold">{doc.code}</span>
              {doc.basis === 'disputed' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(251,191,36,.18)] px-2 py-0.5 text-[11px] font-semibold text-[#fde68a]" title="Records claims, not facts">
                  <ArtIcon name="warn" size={16} /> disputed
                </span>
              )}
              {doc.basis === 'established' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(76,255,58,.15)] px-2 py-0.5 text-[11px] font-semibold text-[#b6ff9e]">
                  <ArtIcon name="check" size={16} /> record
                </span>
              )}
            </div>
            <div className="truncate text-[14px] text-[#e4e4ec]" title={`${doc.author ?? 'author not stated'} · ${doc.date ?? 'date not stated'} · sha256 ${doc.sha256.slice(0, 16)}… · ${doc.sourceFormat}`}>
              {doc.title}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-black/40 px-1.5 py-1">
          <button className="btn-ghost rounded-full p-1.5" disabled={page <= pages[0]} onClick={() => setPage(pages[pages.indexOf(page) - 1])} aria-label="Previous page">
            ‹
          </button>
          <span className="mono text-[11.5px]">
            p {page} / {pages[pages.length - 1] ?? 1}
          </span>
          <button className="btn-ghost rounded-full p-1.5" disabled={page >= pages[pages.length - 1]} onClick={() => setPage(pages[pages.indexOf(page) + 1])} aria-label="Next page">
            ›
          </button>
        </div>
      </div>
      {scanning && (
        <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[rgba(88,216,255,.05)] px-5 py-1.5">
          <span className="mono text-[11px] text-[var(--cyan)]">{job?.message}</span>
          <div className="h-1 flex-1 overflow-hidden rounded bg-white/10">
            <div className="h-full bg-[var(--cyan)] transition-all" style={{ width: `${Math.round((job?.progress ?? 0) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto px-6 py-5">
        <div ref={paperRef} className="relative mx-auto max-w-[820px] space-y-3" onMouseUp={onMouseUp} data-testid="document-paper">
          {scanning && <div className="scan-beam" style={{ ['--scan-h' as string]: `${paperH}px` }} />}
          {pagePassages.map((p) => (
            <PassageView key={p.id} p={p} target={target?.passageId === p.id ? target : null} extra={highlightAll?.filter((r) => r.passageId === p.id)} people={people} cats={passageFindings?.get(p.id)} />
          ))}
          <div className="mono mt-6 text-center text-[10px] text-[var(--muted)]">— page {page} —</div>
        </div>
      </div>
    </div>
  );
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const TIME_RX = new RegExp(`(\\b\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\.?)?|\\b\\d{1,2}\\s*[ap]\\.m\\.|\\b(?:${MONTHS})\\s+\\d{1,2}(?:,\\s*\\d{4})?|\\b(?:19|20)\\d{2}\\b)`, 'g');
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Colours people and times in plain text runs (never inside a citation highlight). */
function decorate(text: string, people: EntityRecord[], key: string): React.ReactNode[] {
  const names = new Map<string, EntityRecord>();
  people.forEach((p) => {
    names.set(p.name, p);
    const last = p.name.split(' ').filter((w) => w.length > 3 && /^[A-Z]/.test(w) && !/^(Officer|Jr\.?)$/.test(w)).at(-1);
    if (last && !names.has(last)) names.set(last, p);
  });
  const keys = [...names.keys()].sort((a, b) => b.length - a.length).map(esc);
  const rx = new RegExp(`${keys.length ? `(\\b(?:${keys.join('|')})\\b)|` : ''}${TIME_RX.source}`, 'g');
  const out: React.ReactNode[] = [];
  let i = 0;
  let k = 0;
  for (const m of text.matchAll(rx)) {
    if (m.index! > i) out.push(text.slice(i, m.index));
    const who = keys.length && m[1] ? names.get(m[1]) : undefined;
    out.push(
      who ? (
        <span key={`${key}-${k++}`} className="rounded px-0.5 font-semibold" style={{ color: personColor(who.role), background: `${personColor(who.role)}1f` }}>
          {m[0]}
        </span>
      ) : (
        <span key={`${key}-${k++}`} className="rounded bg-[rgba(251,191,36,.16)] px-0.5 font-semibold text-[#fcd34d]">
          {m[0]}
        </span>
      ),
    );
    i = m.index! + m[0].length;
  }
  out.push(text.slice(i));
  return out;
}

function PassageView({ p, target, extra, people = [], cats = [] }: { p: Passage; target: SourceRef | null; extra?: SourceRef[]; people?: EntityRecord[]; cats?: FindingCategory[] }) {
  const loc = target ? (target.startOffset != null && target.endOffset != null && p.text.slice(target.startOffset, target.endOffset) ? { start: target.startOffset, end: target.endOffset } : locate(p.text, target.quote)) : null;
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (target) setPulse((n) => n + 1);
  }, [target]);
  const ranges = [...(loc ? [{ ...loc, main: true }] : []), ...(extra ?? []).map((r) => locate(p.text, r.quote)).filter(Boolean).map((l) => ({ ...l!, main: false }))]
    .sort((a, b) => a.start - b.start)
    .filter((r, i, arr) => i === 0 || r.start >= arr[i - 1].end);
  const parts: React.ReactNode[] = [];
  let i = 0;
  ranges.forEach((r, k) => {
    if (r.start > i) parts.push(...decorate(p.text.slice(i, r.start), people, `${p.id}-${k}`));
    parts.push(
      <mark key={`${k}-${pulse}`} className={`${r.main ? 'hl-live pulse-range' : 'hl-amber'} text-inherit`} data-trace-target={r.main ? '1' : undefined}>
        {p.text.slice(r.start, r.end)}
      </mark>,
    );
    i = r.end;
  });
  parts.push(...decorate(p.text.slice(i), people, `${p.id}-end`));
  const unlocated = target && !loc;
  const lower = p.text.toLowerCase();
  const named = people.filter((x) => {
    const last = x.name.split(' ').filter((w) => w.length > 3).at(-1)?.toLowerCase();
    return lower.includes(x.name.toLowerCase()) || (last && lower.includes(last));
  });
  const col = cats[0] ? CATEGORY_META[cats[0]].color : null;
  return (
    <div
      className={`group relative grid grid-cols-[64px_1fr] gap-3 rounded-2xl p-4 text-[15px] leading-[1.75] text-[#ececf2] transition ${unlocated ? 'outline outline-1 outline-[var(--red)]' : ''}`}
      style={{ background: col ? `linear-gradient(110deg, ${col}1f, rgba(255,255,255,.025) 40%)` : 'rgba(255,255,255,.03)', boxShadow: col ? `inset 3px 0 0 ${col}` : 'inset 0 0 0 1px rgba(255,255,255,.05)' }}
      data-passage={p.id}
    >
      <div className="flex select-none flex-col items-center gap-1.5 pt-0.5">
        <span className="mono rounded-full bg-white/[.07] px-2 py-0.5 text-[10.5px] text-[#a1a1b0] group-hover:text-white">¶{p.para}</span>
        {cats.slice(0, 2).map((c) => (
          <span key={c} title={CATEGORY_META[c].label}>
            <ArtIcon name={CATEGORY_ART[c]} size={26} />
          </span>
        ))}
      </div>
      <div className="min-w-0">
        <p className="m-0 whitespace-pre-wrap">{parts}</p>
        {named.length > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <AvatarStack people={named} max={5} size={24} />
          </div>
        )}
      </div>
      {unlocated && (
        <span className="mono col-span-2 -mt-1 inline-flex items-center gap-1 text-[10.5px] text-[var(--red)]">
          <Icon name="x" size={11} /> quoted text not found in this passage: citation is unverified
        </span>
      )}
    </div>
  );
}
