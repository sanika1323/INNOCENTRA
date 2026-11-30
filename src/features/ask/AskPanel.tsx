import { Fragment, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { CaseRecord, Passage, SourceRef } from '@/core/types';
import { usePassages } from '@/data/hooks';
import { useRuntime } from '@/store/runtime.store';
import { askCase, CITE_RX, ID_RX, QUOTE_RX, type AskOutcome, type AskRoute } from '@/ai/ask';
import { explainProbe } from '@/ai/probe';
import { localCharLimit } from '@/services/remoteConfig';
import { SourceCitation } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';

interface Turn {
  id: number;
  q: string;
  scope: 'relevant' | 'case';
  live: string;
  route?: AskRoute;
  out?: AskOutcome;
}

const SUGGEST: { q: string; scope: 'relevant' | 'case' }[] = [
  { q: 'What time did the incident happen, according to each source?', scope: 'relevant' },
  { q: 'Which evidence does not fit the original theory?', scope: 'relevant' },
  { q: 'Who identified or named the defendant, and how?', scope: 'relevant' },
  { q: 'Summarize the whole case in five sentences.', scope: 'case' },
];

/** Ask the case: streamed, cited answers. Shows where every answer ran (Gemini Nano or Gemini in the cloud) and why. */
export function AskPanel({ c, open, onClose }: { c: CaseRecord; open: boolean; onClose: () => void }) {
  const passages = usePassages(c.id) ?? [];
  const pmap = useMemo(() => new Map(passages.map((p) => [p.id, p])), [passages]);
  const nano = useRuntime((s) => s.nano);
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'relevant' | 'case'>('relevant');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const caseChars = useMemo(() => passages.reduce((s, p) => s + p.text.length + p.id.length + 3, 0), [passages]);
  const limit = localCharLimit();
  const caseFits = caseChars + 200 <= limit;

  const ask = async (question: string, sc: 'relevant' | 'case') => {
    if (!question.trim() || busy) return;
    const id = Date.now();
    setBusy(true);
    setQ('');
    setTurns((t) => [...t, { id, q: question, scope: sc, live: '' }]);
    const patch = (p: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...p } : x)));
    const out = await askCase(c, question, sc, passages, (live, route) => {
      patch({ live, route });
      list.current?.scrollTo({ top: list.current.scrollHeight });
    });
    patch({ out, route: out.status === 'ok' ? out.route : undefined });
    setBusy(false);
    setTimeout(() => list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }), 50);
  };

  const modeLabel = c.privacyMode === 'auto' ? 'Auto hybrid' : c.privacyMode === 'ask' ? 'Ask before cloud' : 'Local only';
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 60, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 60, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
          className="glass-panel fixed bottom-10 right-3 top-3 z-50 flex w-[min(520px,94vw)] flex-col overflow-hidden rounded-[26px]"
          data-testid="ask-panel"
          aria-label="Ask the case"
        >
          <div className="relative overflow-hidden border-b border-white/[.08] px-5 pb-4 pt-5">
            <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-[#a855f7] opacity-30 blur-3xl" />
            <div className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full bg-[#22c55e] opacity-20 blur-3xl" />
            <div className="relative flex items-start justify-between">
              <div>
                <div className="font-display flex items-center gap-2 text-[20px] font-semibold">
                  <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[#22c55e] via-[#3b82f6] to-[#a855f7]">
                    <Icon name="sparkle" size={16} />
                  </span>
                  Ask the case
                </div>
                <div className="mt-1 text-[12px] text-[var(--muted)]">Cited answers from this case only. Hybrid AI: Gemini Nano on device, Gemini in the cloud for long context.</div>
              </div>
              <button className="btn-ghost rounded-lg p-1.5" onClick={onClose} aria-label="Close" data-testid="ask-close">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="relative mt-3 flex flex-wrap gap-2 text-[11px]">
              <span className="tag" style={{ color: nano === 'available' ? '#22c55e' : '#fbbf24' }} title={nano === 'checking' ? '' : explainProbe(nano)}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" /> Nano {nano === 'available' ? 'ready' : nano}
              </span>
              <span className="tag" style={{ color: '#a855f7' }}>
                {modeLabel}
              </span>
              <span className="tag" style={{ color: '#3b82f6' }}>
                case {caseChars.toLocaleString()} / Nano limit {limit.toLocaleString()} chars
              </span>
            </div>
          </div>

          <div ref={list} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            {turns.length === 0 && (
              <div className="space-y-2">
                <div className="eyebrow mb-1">Try</div>
                {SUGGEST.map((s) => (
                  <button key={s.q} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/[.08] bg-white/[.03] px-4 py-3 text-left text-[13.5px] transition hover:border-white/25 hover:bg-white/[.06]" onClick={() => (setScope(s.scope), ask(s.q, s.scope))} data-testid="ask-suggestion">
                    {s.q}
                    <span className="mono shrink-0 text-[10px]" style={{ color: s.scope === 'case' ? '#3b82f6' : '#22c55e' }}>
                      {s.scope === 'case' && !caseFits ? 'whole case → cloud' : 'fits Gemini Nano'}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {turns.map((t) => (
              <div key={t.id} className="space-y-2.5">
                <div className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-gradient-to-br from-[#e50914] to-[#b0060f] px-4 py-2.5 text-[13.5px] text-white shadow-[0_8px_24px_rgba(229,9,20,.3)]">{t.q}</div>
                <AnswerCard t={t} pmap={pmap} />
              </div>
            ))}
          </div>

          <div className="border-t border-white/[.08] p-4">
            <div className="mb-2 flex items-center gap-2">
              <div className="seg text-[12px]">
                {(['relevant', 'case'] as const).map((s) => (
                  <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)} className="relative z-0 !px-3 !py-1.5" data-testid={`ask-scope-${s}`}>
                    {scope === s && <motion.span layoutId="ask-scope" className="seg-pill" />}
                    {s === 'relevant' ? 'Relevant passages' : 'Whole case'}
                  </button>
                ))}
              </div>
              <span className="mono text-[10.5px] text-[var(--muted)]">
                {scope === 'case' && !caseFits ? `${caseChars.toLocaleString()} chars > ${limit.toLocaleString()} → cloud` : `≤ ${limit.toLocaleString()} chars → Gemini Nano`}
              </span>
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                ask(q, scope);
              }}
            >
              <input className="field flex-1 py-2.5 text-[14px]" placeholder="Ask about times, people, evidence…" value={q} onChange={(e) => setQ(e.target.value)} disabled={busy} data-testid="ask-input" />
              <button className="btn btn-primary px-4" disabled={busy || !q.trim()} data-testid="ask-send">
                {busy ? '…' : <Icon name="play" size={14} fill="currentColor" />}
              </button>
            </form>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function RouteBadge({ source, route }: { source?: 'on_device' | 'in_cloud'; route?: AskRoute }) {
  if (!route) return null;
  const onDevice = source ? source === 'on_device' : route.sdkMode === 'ONLY_ON_DEVICE';
  const c = onDevice ? '#22c55e' : '#3b82f6';
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="ask-route">
      <span className="mono inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold" style={{ color: '#fff', background: `${c}33`, boxShadow: `inset 0 0 0 1px ${c}` }}>
        <Icon name={onDevice ? 'chip' : 'cloud'} size={12} />
        {source ? (onDevice ? 'ON-DEVICE · Gemini Nano' : 'IN-CLOUD · Gemini') : 'running…'}
      </span>
      <span className="mono text-[10px] text-[var(--muted)]">
        {route.sdkMode} · {route.reason}
      </span>
    </div>
  );
}

function AnswerCard({ t, pmap }: { t: Turn; pmap: Map<string, Passage> }) {
  const out = t.out;
  if (out && out.status !== 'ok')
    return (
      <div className="rounded-2xl border border-[rgba(251,191,36,.35)] bg-[rgba(251,191,36,.08)] px-4 py-3 text-[13px] text-[#fde68a]" data-testid="ask-answer">
        {out.status === 'queued' ? 'Queued' : out.status === 'skipped' ? 'Not run' : 'Failed'}: {out.reason}
      </div>
    );
  const text = out?.status === 'ok' ? out.text : t.live;
  const check = out?.status === 'ok' ? out.check : null;
  const verifiedQuotes = new Set(check?.quotes.filter((x) => x.verified).map((x) => x.text));
  const nc = (src: string) => src.replace(/\((?!\?)/g, '(?:'); // inner groups must not capture, or split() duplicates them
  const parts = text.split(new RegExp(`(${nc(CITE_RX.source)}|${nc(QUOTE_RX.source)})`, 'g'));
  return (
    <div className="rounded-2xl border border-white/[.08] bg-[#16161c] p-4" data-testid="ask-answer">
      <RouteBadge source={out?.status === 'ok' ? out.source : undefined} route={t.route} />
      <div className="mt-3 text-[14px] leading-relaxed text-[#ececf2]">
        {!text && <span className="mono text-[12px] text-[var(--muted)]">{t.scope === 'case' ? 'Reading the whole case…' : 'Finding the relevant passages…'}</span>}
        {parts.map((p, i) => {
          if (new RegExp(`^${CITE_RX.source}$`).test(p)) {
            return (
              <span key={i} className="mx-0.5 inline-flex flex-wrap gap-1 align-middle">
                {(p.match(ID_RX) ?? []).map((id) => {
                  const ps = pmap.get(id);
                  if (!ps)
                    return (
                      <span key={id} className="mono text-[11px] text-[var(--red)] line-through" title="Cited passage does not exist">
                        [{id}]
                      </span>
                    );
                  const ref: SourceRef = { passageId: id, documentId: ps.documentId, quote: ps.text.slice(0, 80), page: ps.page, para: ps.para, verified: true };
                  return <SourceCitation key={id} refData={ref} compact />;
                })}
              </span>
            );
          }
          const qm = p.match(new RegExp(`^${QUOTE_RX.source}$`));
          if (qm && check) {
            const ok = verifiedQuotes.has(qm[1].trim());
            return (
              <span key={i} className={ok ? 'rounded bg-[rgba(34,197,94,.14)] px-0.5 text-[#bbf7d0]' : 'rounded px-0.5 text-[#fca5a5] underline decoration-dashed'} title={ok ? 'Quote found in the cited passage' : 'Quote NOT found in the passages: treat as unverified'}>
                “{qm[1]}”
              </span>
            );
          }
          return <Fragment key={i}>{p}</Fragment>;
        })}
        {!out && text && <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-white/70 align-middle" />}
      </div>
      {check && (
        <div className="mono mt-3 flex flex-wrap gap-3 border-t border-white/[.06] pt-2.5 text-[10.5px]" data-testid="ask-check">
          <span className="text-[#86efac]">
            ✓ {check.quotes.filter((x) => x.verified).length}/{check.quotes.length} quotes verified
          </span>
          <span className="text-[var(--muted)]">{check.ids.length} sources cited</span>
          {check.unknownIds.length > 0 && <span className="text-[var(--red)]">{check.unknownIds.length} invalid citation(s)</span>}
          {out?.status === 'ok' && <span className="text-[var(--muted)]">{out.passages.length} passages · {(out.ms / 1000).toFixed(1)} s</span>}
          <span className="text-[var(--amber)]">AI answer · verify before relying on it</span>
        </div>
      )}
    </div>
  );
}
