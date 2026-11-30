import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { useDocuments, useEvents, useReviewQueue } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { fmtMinutes } from '@/core/timeExtract';
import { orderEvents } from '@/core/timeline';
import type { CaseEvent, DocumentKind, Finding } from '@/core/types';
import { KIND_META, LabelTag, OriginBadge, SourceCitation } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';

const LANES: { id: string; label: string; kinds: DocumentKind[]; color: string }[] = [
  { id: 'witness', label: 'Witnesses', kinds: ['witness_statement'], color: '#A78BFA' },
  { id: 'recording', label: 'Recordings', kinds: ['call_transcript'], color: '#7FE3C0' },
  { id: 'report', label: 'Reports', kinds: ['incident_report', 'forensic_summary', 'other'], color: '#58D8FF' },
];

/** Timeline: clock view for single-incident cases; calendar view when the record spans days or years. */
export default function Chronoline() {
  const { caseId } = useParams();
  const events = useEvents(caseId);
  if (!events) return null;
  const dates = new Set(events.map((e) => e.date ?? ''));
  return dates.size > 1 ? <CalendarTimeline /> : <ClockTimeline />;
}

/** Clock view: events anchored to the times written in the sources. Conflicts are paired, never merged. */
function ClockTimeline() {
  const { caseId } = useParams();
  const docs = useDocuments(caseId) ?? [];
  const events = orderEvents(useEvents(caseId) ?? []);
  const queue = useReviewQueue(caseId) ?? [];
  const reduce = useInvestigation((s) => s.reduceFx);
  const setCompare = useInvestigation((s) => s.setCompare);
  const selectFinding = useInvestigation((s) => s.selectFinding);
  const nav = useNavigate();
  const docKind = new Map(docs.map((d) => [d.id, d.kind]));
  const timed = events.filter((e) => e.minutes != null);
  const untimed = events.filter((e) => e.minutes == null);
  const conflicts = queue.filter((q) => q.finding.type === 'TIME').map((q) => q.finding);
  const min = timed.length ? Math.min(...timed.map((e) => e.minutes!)) - 10 : 0;
  const max = timed.length ? Math.max(...timed.map((e) => e.minutes!)) + 10 : 60;
  const [win, setWin] = useState<[number, number]>([min, max]);
  const winRef = useRef({ a: min, b: max });
  const [sel, setSel] = useState<CaseEvent | null>(null);
  useEffect(() => {
    winRef.current = { a: min, b: max };
    setWin([min, max]);
  }, [min, max]);

  const animateWindow = (a: number, b: number) => {
    if (reduce) {
      winRef.current = { a, b };
      return setWin([a, b]);
    }
    gsap.to(winRef.current, { a, b, duration: 0.55, ease: 'power3.out', onUpdate: () => setWin([winRef.current.a, winRef.current.b]) });
  };
  const focusEvent = (e: CaseEvent) => {
    setSel(e);
    const span = Math.max(20, (win[1] - win[0]) * 0.6);
    animateWindow(e.minutes! - span / 2, e.minutes! + span / 2);
  };
  const x = (m: number) => ((m - win[0]) / (win[1] - win[0])) * 100;
  const ticks = useMemo(() => {
    const step = win[1] - win[0] > 120 ? 30 : win[1] - win[0] > 50 ? 10 : 5;
    const out: number[] = [];
    for (let t = Math.ceil(win[0] / step) * step; t <= win[1]; t += step) out.push(t);
    return out;
  }, [win]);
  const conflictFor = (e: CaseEvent) => conflicts.filter((f) => f.refs.some((r) => r.passageId === e.refs[0]?.passageId));

  if (!caseId) return null;
  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-end justify-between px-6 pb-2 pt-5">
          <div>
            <div className="eyebrow" style={{ color: 'var(--cyan)' }}>Chronoline</div>
            <div className="font-display text-[24px]">Event reconstruction</div>
            <div className="mono text-[11px] text-[var(--muted)]">Times exactly as written · timezone not stated in the sources · ~ approximate · * AM/PM assumed from context</div>
          </div>
          <div className="flex gap-2">
            {conflicts.slice(0, 3).map((f) => (
              <button key={f.id} className="chip" style={{ color: 'var(--amber)', borderColor: 'rgba(255,184,107,.5)' }} onClick={() => {
                const ms = f.refs.map((r) => events.find((e) => e.refs[0]?.passageId === r.passageId)?.minutes).filter((m): m is number => m != null);
                if (ms.length) animateWindow(Math.min(...ms) - 12, Math.max(...ms) + 12);
              }}>
                ◷ {f.title}
              </button>
            ))}
            <button className="btn" onClick={() => animateWindow(min, max)}>
              <Icon name="reset" size={14} /> Full range
            </button>
          </div>
        </div>

        <div className="relative mx-6 mt-2 min-h-0 flex-1 overflow-hidden rounded-2xl border border-[var(--line)] bg-[radial-gradient(ellipse_at_top,rgba(88,216,255,.05),transparent_60%)]" data-testid="chronoline">
          {/* time grid */}
          <div className="absolute inset-x-[120px] inset-y-0">
            {ticks.map((t) => (
              <div key={t} className="absolute top-0 bottom-0 border-l border-white/5" style={{ left: `${x(t)}%` }}>
                <span className="mono absolute top-2 -translate-x-1/2 text-[10px] text-[var(--muted)]">{fmtMinutes(Math.round(t))}</span>
              </div>
            ))}
            {/* conflict bands span every lane */}
            {conflicts.map((f) => {
              const ms = f.refs.map((r) => events.find((e) => e.refs[0]?.passageId === r.passageId)?.minutes).filter((m): m is number => m != null);
              if (ms.length < 2) return null;
              const a = Math.min(...ms);
              const b = Math.max(...ms);
              return (
                <div key={f.id} className="hatch-amber absolute top-8 bottom-3 rounded-md opacity-30" style={{ left: `${x(a)}%`, width: `${x(b) - x(a)}%` }} title={f.title}>
                  <span className="mono absolute -top-0.5 left-1 text-[9.5px] text-[var(--amber)]">{f.title}</span>
                </div>
              );
            })}
          </div>
          <div className="absolute inset-0 flex flex-col pt-10">
            {LANES.map((lane) => {
              const laneEvents = timed.filter((e) => lane.kinds.includes(docKind.get(e.documentId) ?? 'other'));
              return (
                <div key={lane.id} className="relative flex-1 border-b border-white/5">
                  <div className="absolute left-0 top-0 bottom-0 flex w-[120px] items-center px-4">
                    <span className="eyebrow" style={{ color: lane.color }}>
                      {lane.label}
                    </span>
                  </div>
                  <div className="absolute inset-x-[120px] top-1/2 h-px" style={{ background: `linear-gradient(90deg, transparent, ${lane.color}55, transparent)` }} />
                  <div className="absolute inset-x-[120px] inset-y-0">
                    {laneEvents.map((e, i) => {
                      const inConflict = conflictFor(e).length > 0;
                      const left = x(e.minutes!);
                      if (left < -5 || left > 105) return null;
                      const above = i % 2 === 0;
                      return (
                        <div key={e.id} className="absolute top-1/2" style={{ left: `${left}%` }}>
                          <button
                            className={`absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#070D16] ${reduce ? '' : 'node-pulse'}`}
                            style={{ background: inConflict ? 'var(--amber)' : lane.color, outline: sel?.id === e.id ? '2px solid white' : undefined }}
                            onClick={() => focusEvent(e)}
                            aria-label={`${e.label} at ${e.timeText} in ${e.code}`}
                            data-testid="chrono-event"
                          />
                          <button
                            onClick={() => focusEvent(e)}
                            className={`glass-panel absolute w-[150px] -translate-x-1/2 rounded-lg px-2.5 py-1.5 text-left transition hover:border-[rgba(88,216,255,.5)] ${above ? 'bottom-4' : 'top-4'}`}
                            style={{ borderColor: inConflict ? 'rgba(255,184,107,.55)' : undefined }}
                          >
                            <div className="mono text-[11.5px] font-semibold text-white">
                              {e.certainty === 'approx' ? '~' : ''}
                              {fmtMinutes(e.minutes)}
                              {e.assumption ? '*' : ''}
                            </div>
                            <div className="truncate text-[11.5px] text-[#cfdae6]">{e.label}</div>
                            <div className="mono text-[9.5px] text-[var(--muted)]">
                              {e.refs[0]?.passageId} · {e.origin === 'rules' ? 'rule' : e.origin === 'on_device' ? 'nano' : 'cloud'}
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* scrubber */}
        <div className="mx-6 mb-4 mt-3 flex items-center gap-4">
          <span className="eyebrow">Window</span>
          <span className="mono w-12 text-[11px]">{fmtMinutes(Math.round(win[0]))}</span>
          <div className="relative h-8 flex-1">
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded bg-white/10" />
            <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded bg-[var(--cyan)]" style={{ left: `${((win[0] - min) / (max - min || 1)) * 100}%`, right: `${100 - ((win[1] - min) / (max - min || 1)) * 100}%` }} />
            {timed.map((e) => (
              <span key={e.id} className="absolute top-1/2 h-2 w-0.5 -translate-y-1/2 bg-white/40" style={{ left: `${((e.minutes! - min) / (max - min || 1)) * 100}%` }} />
            ))}
            <input aria-label="Window start" type="range" min={min} max={max} value={win[0]} onChange={(ev) => { const v = Math.min(Number(ev.target.value), win[1] - 5); winRef.current.a = v; setWin([v, win[1]]); }} className="range-thumb absolute inset-0 w-full" />
            <input aria-label="Window end" type="range" min={min} max={max} value={win[1]} onChange={(ev) => { const v = Math.max(Number(ev.target.value), win[0] + 5); winRef.current.b = v; setWin([win[0], v]); }} className="range-thumb absolute inset-0 w-full" />
          </div>
          <span className="mono w-12 text-[11px]">{fmtMinutes(Math.round(win[1]))}</span>
        </div>
        {untimed.length > 0 && (
          <div className="mx-6 mb-4 text-[12px] text-[var(--muted)]">
            {untimed.length} event(s) without a usable clock time: {untimed.map((e) => `${e.code} “${e.timeText}”`).join(' · ')}
          </div>
        )}
      </div>

      <AnimatePresence>
        {sel && (
          <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.28 }} className="glass-panel m-4 ml-0 w-[340px] shrink-0 overflow-auto rounded-2xl p-5" aria-label="Event detail">
            <div className="flex items-start justify-between">
              <div>
                <div className="eyebrow" style={{ color: KIND_META[docKind.get(sel.documentId) ?? 'other'].color }}>
                  {sel.code} · {sel.kind}
                </div>
                <div className="font-display mt-1 text-[22px]">{sel.timeText}</div>
                <div className="text-[13px] text-[var(--muted)]">{sel.label}</div>
              </div>
              <button className="btn-ghost rounded p-1" onClick={() => setSel(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="mono mt-3 space-y-1 text-[11px] text-[var(--muted)]">
              <div>normalised: {fmtMinutes(sel.minutes)} · certainty: {sel.certainty}</div>
              {sel.assumption && <div className="text-[var(--amber)]">{sel.assumption}</div>}
              <OriginBadge origin={sel.origin} />
            </div>
            <div className="eyebrow mt-4 mb-2">Source</div>
            {sel.refs.map((r) => (
              <div key={r.passageId} className="rounded-xl border border-white/5 bg-black/25 p-3">
                <SourceCitation refData={r} />
                <p className="mt-2 text-[12.5px] text-[#dbe5ef]">“{r.quote}”</p>
              </div>
            ))}
            {conflictFor(sel).map((f: Finding) => (
              <div key={f.id} className="mt-4 rounded-xl border border-[rgba(255,184,107,.4)] p-3">
                <div className="eyebrow" style={{ color: 'var(--amber)' }}>Potential conflict</div>
                <div className="mt-1 text-[13.5px]">{f.title}</div>
                <div className="mt-2 flex gap-2">
                  <LabelTag label={f.label} />
                </div>
                <button
                  className="btn btn-primary mt-3 w-full justify-center"
                  onClick={() => {
                    selectFinding(f.id);
                    setCompare([f.refs[0], f.refs[f.refs.length - 1]]);
                    nav(`/case/${caseId}/evidence`);
                  }}
                  data-testid="compare-accounts"
                >
                  <Icon name="split" size={14} /> Compare accounts
                </button>
              </div>
            ))}
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}

const LANE_META: Record<string, { label: string; color: string }> = {
  witness: { label: 'Statements & people', color: '#A78BFA' },
  recording: { label: 'Recordings', color: '#7FE3C0' },
  report: { label: 'Official record', color: '#58D8FF' },
};

/** Calendar view for records that span days or years: ordered events (ordinal spacing), dates exactly as stated. */
function CalendarTimeline() {
  const { caseId } = useParams();
  const docs = useDocuments(caseId) ?? [];
  const events = orderEvents(useEvents(caseId) ?? []).filter((e) => e.date || e.minutes != null);
  const nav = useNavigate();
  const selectSource = useInvestigation((s) => s.selectSource);
  const [sel, setSel] = useState<CaseEvent | null>(null);
  const docKind = new Map(docs.map((d) => [d.id, d.kind]));
  const laneOf = (e: CaseEvent) => e.lane ?? (docKind.get(e.documentId) === 'witness_statement' || docKind.get(e.documentId) === 'interrogation_record' ? 'witness' : docKind.get(e.documentId) === 'call_transcript' ? 'recording' : 'report');
  const years = [...new Set(events.map((e) => (e.date ?? '').slice(0, 4)))];
  const W = Math.max(1100, events.length * 170);
  const x = (i: number) => 80 + (i / Math.max(1, events.length - 1)) * (W - 160);
  const label = (e: CaseEvent) => e.dateText ?? `${e.date ?? ''} ${e.timeText}`.trim();
  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="px-6 pb-2 pt-5">
          <div className="eyebrow" style={{ color: 'var(--cyan)' }}>Timeline</div>
          <div className="font-display text-[24px]">{events.length} events · {years[0]}–{years[years.length - 1]}</div>
          <div className="mono text-[11px] text-[var(--muted)]">Dates exactly as the record states them · events evenly spaced in order (not to scale)</div>
        </div>
        <div className="relative mx-6 mb-6 min-h-0 flex-1 overflow-x-auto rounded-2xl border border-white/5 bg-[radial-gradient(ellipse_at_top,rgba(79,140,255,.08),transparent_60%)]" data-testid="calendar-timeline">
          <div className="relative h-full min-h-[420px]" style={{ width: W }}>
            {years.map((y) => {
              const idx = events.findIndex((e) => (e.date ?? '').startsWith(y));
              return (
                <div key={y} className="absolute bottom-0 top-0 border-l border-white/10" style={{ left: x(idx) - 40 }}>
                  <span className="font-display absolute left-2 top-3 text-[26px] text-white/15">{y}</span>
                </div>
              );
            })}
            {(['witness', 'report', 'recording'] as const).map((lane, li) => (
              <div key={lane} className="absolute inset-x-0" style={{ top: `${22 + li * 28}%` }}>
                <span className="eyebrow absolute left-3 -top-5" style={{ color: LANE_META[lane].color }}>{LANE_META[lane].label}</span>
                <div className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${LANE_META[lane].color}55, transparent)` }} />
                {events.map((e, i) =>
                  laneOf(e) === lane ? (
                    <motion.button
                      key={e.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      onClick={() => setSel(e)}
                      className="group absolute -translate-x-1/2 text-left"
                      style={{ left: x(i), top: -8 }}
                      aria-label={`${e.label}, ${label(e)}`}
                      data-testid="calendar-event"
                    >
                      <span className="node-pulse mx-auto block h-4 w-4 rounded-full border-2 border-[#05070d]" style={{ background: LANE_META[lane].color, outline: sel?.id === e.id ? '2px solid white' : undefined }} />
                      <span className="glass mt-2 block w-[150px] rounded-lg px-2.5 py-1.5 transition group-hover:border-[rgba(88,216,255,.5)]">
                        <span className="mono block text-[11px] font-semibold text-white">{label(e)}</span>
                        <span className="block text-[11.5px] leading-snug text-[#cfdae6]">{e.label}</span>
                      </span>
                    </motion.button>
                  ) : null,
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <AnimatePresence>
        {sel && (
          <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} className="glass m-4 ml-0 w-[340px] shrink-0 overflow-auto rounded-2xl p-5" aria-label="Event detail">
            <div className="flex items-start justify-between">
              <div>
                <div className="eyebrow">{label(sel)}</div>
                <div className="font-display mt-1 text-[20px]">{sel.label}</div>
              </div>
              <button className="btn-ghost rounded p-1" onClick={() => setSel(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="mt-2"><OriginBadge origin={sel.origin} /></div>
            <div className="eyebrow mb-2 mt-4">Source</div>
            {sel.refs.map((r) => (
              <div key={r.passageId} className="rounded-xl border border-white/5 bg-black/25 p-3">
                <SourceCitation refData={r} />
                <p className="mt-2 text-[12.5px] text-[#dbe5ef]">“{r.quote}”</p>
              </div>
            ))}
            <button className="btn btn-primary mt-4" onClick={() => (selectSource(sel.refs[0]), nav(`/case/${caseId}/evidence`))}>
              Open in Evidence Library
            </button>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
