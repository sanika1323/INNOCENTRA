import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCase, useDocuments, useEntities, useEvents, useLedger, useRelations, useReviewQueue } from '@/data/hooks';
import { categoryOf, CATEGORY_META, priorityOf } from '@/core/categories';
import { orderEvents } from '@/core/timeline';
import { KIND_META, LabelTag } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import type { FindingCategory } from '@/core/types';

/** Overview: compact metrics and visual insights instead of paragraphs. */
export default function Overview() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId) ?? [];
  const entities = useEntities(caseId) ?? [];
  const events = orderEvents(useEvents(caseId) ?? []);
  const relations = useRelations(caseId) ?? [];
  const queue = useReviewQueue(caseId) ?? [];
  const ledger = useLedger(caseId) ?? [];
  const nav = useNavigate();
  const go = (p: string) => nav(`/case/${caseId}/${p}`);

  const byCat = useMemo(() => {
    const m: Record<FindingCategory, typeof queue> = { overlooked: [], contradiction: [], alternative: [], unresolved: [] };
    queue.forEach((q) => m[categoryOf(q.finding)].push(q));
    (Object.keys(m) as FindingCategory[]).forEach((k) => m[k].sort((a, b) => ['high', 'medium', 'low'].indexOf(priorityOf(a.finding)) - ['high', 'medium', 'low'].indexOf(priorityOf(b.finding))));
    return m;
  }, [queue]);
  const supports = relations.filter((r) => r.kind === 'supports').length;
  const contradicts = relations.filter((r) => r.kind === 'contradicts').length + byCat.contradiction.length + byCat.overlooked.length;
  const reviewed = queue.filter((q) => q.decision).length;
  const people = entities.filter((e) => e.type === 'person');
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    docs.forEach((d) => m.set(d.kind, (m.get(d.kind) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [docs]);

  if (!c) return null;
  const tension = supports + contradicts ? Math.round((contradicts / (supports + contradicts)) * 100) : 0;
  return (
    <div className="h-full overflow-y-auto" data-testid="overview">
      <div className="mx-auto max-w-[1400px] space-y-5 p-6">
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_1fr]">
          <Card className="p-6">
            <div className="eyebrow">Case at a glance</div>
            <p className="font-display mt-3 text-[clamp(18px,1.6vw,23px)] leading-snug text-[#e6eefb]">{c.synopsis ?? c.tagline ?? 'Add evidence to begin the review.'}</p>
            {c.outcome && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[rgba(57,214,160,.12)] px-3 py-1 text-[12.5px] text-[#8ff0cf]">
                <Icon name="shield" size={13} /> {c.outcome}
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => go('fairness')} data-testid="overview-fairness">
                Open Fairness Review
              </button>
              <button className="btn" onClick={() => go('network')}>
                Evidence Network
              </button>
              <button className="btn" onClick={() => go('evidence')}>
                Add evidence
              </button>
            </div>
          </Card>
          <Card className="p-6">
            <div className="eyebrow">Original theory vs the evidence</div>
            <p className="mt-3 line-clamp-3 text-[13.5px] text-[#c9d6ea]">{c.workingTheory || 'No working theory recorded yet.'}</p>
            <div className="mt-5">
              <div className="flex justify-between text-[12px]">
                <span className="text-[#7fe6ff]">✓ supports · {supports}</span>
                <span className="text-[#ff8a95]">{contradicts} · contradicts or not followed up ✕</span>
              </div>
              <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-white/5">
                <motion.div initial={{ width: 0 }} animate={{ width: `${100 - tension}%` }} transition={{ duration: 1 }} className="h-full bg-gradient-to-r from-[#2a7fff] to-[#58d8ff]" />
                <motion.div initial={{ width: 0 }} animate={{ width: `${tension}%` }} transition={{ duration: 1, delay: 0.2 }} className="h-full bg-gradient-to-r from-[#ff6b7a] to-[#ffb86b]" />
              </div>
              <div className="mono mt-2 text-[10.5px] text-[var(--muted)]">Counts sourced links and findings. It is not a judgment about the case.</div>
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Metric label="Evidence items" value={docs.length} color="#4f8cff" onClick={() => go('evidence')} />
          <Metric label="People" value={people.length} color="#a78bfa" onClick={() => go('witnesses')} />
          <Metric label="Events" value={events.length} color="#ffb86b" onClick={() => go('timeline')} />
          <Metric label="Contradictions" value={byCat.contradiction.length} color="#ff8a95" onClick={() => go('fairness')} />
          <Metric label="Overlooked" value={byCat.overlooked.length} color="#58d8ff" onClick={() => go('fairness')} />
          <Metric label="Reviewed" value={queue.length ? Math.round((reviewed / queue.length) * 100) : 0} suffix="%" color="#39d6a0" onClick={() => go('fairness')} />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
          {(['contradiction', 'overlooked', 'alternative'] as FindingCategory[]).map((k) => (
            <Card key={k} className="p-5">
              <div className="flex items-center justify-between">
                <span className="eyebrow" style={{ color: CATEGORY_META[k].color }}>
                  {CATEGORY_META[k].label}
                </span>
                <span className="font-display text-[22px]" style={{ color: CATEGORY_META[k].color }}>
                  {byCat[k].length}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {byCat[k].slice(0, 3).map(({ finding: f }) => (
                  <button key={f.id} onClick={() => nav(`/case/${caseId}/fairness#${encodeURIComponent(f.id)}`)} className="block w-full rounded-xl bg-black/25 px-3 py-2.5 text-left transition hover:bg-black/40">
                    <div className="text-[13.5px] leading-snug">{f.title}</div>
                    <div className="mt-1.5">
                      <LabelTag label={f.label} />
                    </div>
                  </button>
                ))}
                {byCat[k].length === 0 && <p className="text-[12.5px] text-[var(--muted)]">None yet. {k === 'alternative' ? 'Run the Fairness Review.' : ''}</p>}
              </div>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2" onClick={() => go('timeline')}>
            <div className="flex items-center justify-between">
              <span className="eyebrow">Timeline</span>
              <span className="mono text-[11px] text-[var(--muted)]">{events.length} events · open →</span>
            </div>
            <MiniTimeline events={events} conflicted={new Set(queue.filter((q) => q.finding.type === 'TIME').flatMap((q) => q.finding.refs.map((r) => r.passageId)))} />
          </Card>
          <Card className="p-5">
            <span className="eyebrow">Evidence mix</span>
            <div className="mt-3 space-y-2">
              {kinds.map(([k, n]) => (
                <div key={k}>
                  <div className="flex justify-between text-[12.5px]">
                    <span>{KIND_META[k as keyof typeof KIND_META]?.label ?? k}</span>
                    <span className="mono text-[var(--muted)]">{n}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-white/5">
                    <div className="h-full rounded-full" style={{ width: `${(n / Math.max(1, docs.length)) * 100}%`, background: KIND_META[k as keyof typeof KIND_META]?.color ?? '#4f8cff' }} />
                  </div>
                </div>
              ))}
              {docs.length === 0 && <p className="text-[12.5px] text-[var(--muted)]">No evidence yet.</p>}
            </div>
            {docs.some((d) => d.basis === 'disputed') && (
              <div className="mt-4 flex gap-3 text-[11.5px]">
                <span className="text-[#7fe3c0]">● {docs.filter((d) => d.basis === 'established').length} established</span>
                <span className="text-[#ffb86b]">● {docs.filter((d) => d.basis === 'disputed').length} disputed</span>
              </div>
            )}
          </Card>
        </div>

        {(c.sources?.length || ledger.length > 0) && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {c.sources && c.sources.length > 0 && (
              <Card className="p-5">
                <span className="eyebrow">Public-record sources for this sample</span>
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {c.sources.map((s) => (
                    <li key={s.url}>
                      <a href={s.url} target="_blank" rel="noreferrer" className="text-[var(--cyan)] hover:underline">
                        {s.title} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {ledger.length > 0 && (
              <Card className="p-5">
                <span className="eyebrow">Recent AI activity</span>
                <div className="mt-3 space-y-1.5">
                  {ledger.slice(0, 5).map((l) => (
                    <div key={l.id} className="flex justify-between text-[12.5px]">
                      <span>{l.task}</span>
                      <span className="mono text-[10.5px]" style={{ color: l.inferenceSource === 'on_device' ? 'var(--green)' : l.inferenceSource === 'in_cloud' ? 'var(--cyan)' : 'var(--amber)' }}>
                        {l.inferenceSource === 'none' ? l.outcome : l.inferenceSource.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Card({ children, className = '', onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }} className={`glass glass-hover rounded-2xl ${onClick ? 'cursor-pointer' : ''} ${className}`} onClick={onClick}>
      {children}
    </motion.div>
  );
}

function Metric({ label, value, suffix = '', color, onClick }: { label: string; value: number; suffix?: string; color: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="glass glass-hover rounded-2xl px-4 py-3.5 text-left" data-testid={`metric-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      <div className="font-display text-[30px] font-medium leading-none" style={{ color }}>
        {value}
        {suffix}
      </div>
      <div className="mt-1.5 text-[11.5px] text-[var(--muted)]">{label}</div>
    </button>
  );
}

function MiniTimeline({ events, conflicted }: { events: import('@/core/types').CaseEvent[]; conflicted: Set<string> }) {
  if (!events.length) return <p className="mt-3 text-[12.5px] text-[var(--muted)]">No dated or timed events yet.</p>;
  const shown = events.slice(0, 14);
  return (
    <div className="relative mt-6 h-[86px]">
      <div className="absolute inset-x-2 top-[30px] h-px bg-gradient-to-r from-transparent via-[#4f8cff88] to-transparent" />
      {shown.map((e, i) => {
        const x = shown.length === 1 ? 50 : 3 + (i / (shown.length - 1)) * 94;
        const hot = conflicted.has(e.refs[0]?.passageId);
        return (
          <div key={e.id} className="absolute -translate-x-1/2 text-center" style={{ left: `${x}%`, top: 22 }}>
            <div className="node-pulse mx-auto h-4 w-4 rounded-full border-2 border-[#05070d]" style={{ background: hot ? '#ffb86b' : '#58d8ff' }} />
            <div className="mono mt-2 w-24 truncate text-[10px] text-white">{e.dateText ?? e.timeText}</div>
            <div className="w-24 truncate text-[10px] text-[var(--muted)]">{e.label}</div>
          </div>
        );
      })}
    </div>
  );
}
