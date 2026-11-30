import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom';
import { db, nowIso } from '@/data/db';
import { useCase, useJobs, usePassages, useReviewQueue } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { useAuth } from '@/services/auth';
import { syncDecisions } from '@/services/review';
import { upsertCaseMeta } from '@/services/firestore';
import { normalise } from '@/core/verifier';
import { CasePoster } from '@/components/art/CasePoster';
import { Icon } from '@/components/shared/Icon';
import { ArtIcon } from '@/components/shared/ArtIcon';
import { RoutePill } from './RoutePill';
import { CaseGuide } from './CaseGuide';
import { AskPanel } from '@/features/ask/AskPanel';
import { askEnabled } from '@/services/remoteConfig';
import { AI_MODE_ORDER, AI_MODES } from '@/components/shared/aiModes';



export const CASE_TABS = [
  { to: '', label: 'Story', art: 'story', color: '#4CFF3A', testid: 'story' },
  { to: 'evidence', label: 'Evidence', art: 'evidence', color: '#3B82F6', testid: 'evidence' },
  { to: 'network', label: 'Network', art: 'network', color: '#A855F7', testid: 'network' },
  { to: 'fairness', label: 'Fairness', art: 'scales', color: '#FBBF24', testid: 'fairness' },
] as const

export function KindBadge({ kind }: { kind?: string }) {
  const m =
    kind === 'historical'
      ? { t: 'Historical · educational', c: '#ffb86b' }
      : kind === 'fictional'
        ? { t: 'Fictional demo', c: '#a78bfa' }
        : { t: 'Your case', c: '#58d8ff' };
  return (
    <span className="tag" style={{ color: m.c }}>
      {m.t}
    </span>
  );
}

/** Case workspace frame: compact cinematic header + five sections (Story, Evidence, Network, Fairness Review, Report). */
export function CaseLayout() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const queue = useReviewQueue(caseId) ?? [];
  const jobs = useJobs(caseId) ?? [];
  const reviewer = useAuth((s) => s.reviewer);
  const notify = useRuntime((s) => s.notify);
  const online = useRuntime((s) => s.online);
  const activityOpen = useInvestigation((s) => s.activityOpen);
  const setActivity = useInvestigation((s) => s.setActivityOpen);
  const [searchOpen, setSearchOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  useEffect(() => {
    const open = () => setAskOpen(true);
    window.addEventListener('innocentra:ask', open);
    return () => window.removeEventListener('innocentra:ask', open);
  }, []);
  const [noteOpen, setNoteOpen] = useState(true);
  const reviewed = queue.filter((q) => q.decision).length;
  const pct = queue.length ? Math.round((reviewed / queue.length) * 100) : 0;
  const running = jobs.filter((j) => j.status === 'running').length;

  useEffect(() => {
    if (!caseId) return;
    db.cases.update(caseId, { lastOpenedAt: nowIso() });
    // each case opens on its evidence gallery, not on a document left open in another case
    useInvestigation.setState({ selectedDocId: null, selectedSource: null, selectedFindingId: null, compare: null });
  }, [caseId]);
  useEffect(() => {
    if (!caseId) return;
    syncDecisions(caseId)
      .then((n) => n > 0 && notify(`${n} decision(s) synced from Firestore`))
      .catch(() => notify('Could not sync decisions from Firestore', 'warn'));
  }, [caseId, notify]);
  useEffect(() => {
    if (!caseId || reviewer?.mode !== 'firebase') return;
    (async () => {
      const rec = await db.cases.get(caseId);
      if (rec) await upsertCaseMeta(rec, reviewer.uid, await db.documents.where('caseId').equals(caseId).count());
    })().catch(() => notify('Could not register case metadata in Firestore', 'warn'));
  }, [caseId, reviewer, notify]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  if (!caseId) return null;
  if (c === undefined) return <div className="grid h-full place-items-center text-[var(--muted)]">Opening case…</div>;
  if (!c) return <div className="grid h-full place-items-center text-[var(--muted)]">Case not found.</div>;
  return (
    <div className="flex h-full flex-col">
      <div className="relative z-30 shrink-0 border-b border-white/5">
        <div className="absolute inset-0 overflow-hidden">
          <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full opacity-50" animated={false} />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0b0b0f] via-[#0b0b0fd9] to-[#0b0b0fb3]" />
        </div>
        <div className="relative flex items-center gap-4 px-5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="relative hidden h-[52px] w-[92px] shrink-0 overflow-hidden rounded-xl ring-1 ring-white/15 sm:block">
              <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full" animated={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <KindBadge kind={c.kind} />
              </div>
              <h1 className="font-display mt-1 truncate text-[21px] font-semibold leading-tight" data-testid="case-title">
                {c.title}
              </h1>
            </div>
          </div>
          <nav className="flex shrink-0 items-center gap-2" aria-label="Case sections">
            {CASE_TABS.map((t) => (
              <NavLink
                key={t.to}
                to={`/case/${caseId}${t.to ? `/${t.to}` : ''}`}
                end={!t.to}
                className={({ isActive }) => `relative z-0 flex items-center gap-2.5 rounded-2xl py-1.5 pl-1.5 pr-4 text-[14px] font-semibold transition ${isActive ? 'text-white' : 'text-[#b4b4c2] hover:bg-white/5 hover:text-white'}`}
                style={({ isActive }) => (isActive ? { background: `linear-gradient(120deg, ${t.color}55, ${t.color}1a)`, boxShadow: `inset 0 0 0 1.5px ${t.color}, 0 8px 28px ${t.color}44` } : undefined)}
                data-testid={`tab-${t.testid}`}
              >
                <ArtIcon name={t.art} size={34} />
                <span className="hidden lg:inline">{t.label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="flex flex-1 items-center justify-end gap-2">
            <RoutePill />
            <button className="btn-ghost rounded-lg p-2 text-[var(--muted)] hover:text-white" onClick={() => setSearchOpen(true)} aria-label="Search evidence (Ctrl K)" title="Search evidence · Ctrl K">
              <Icon name="search" size={17} />
            </button>
            {!online && <span className="tag" style={{ color: 'var(--amber)' }}>Offline</span>}
            <div className="relative">
              <button
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold"
                style={{ color: AI_MODES[c.privacyMode].color, background: `${AI_MODES[c.privacyMode].color}1f`, boxShadow: `inset 0 0 0 1px ${AI_MODES[c.privacyMode].color}88` }}
                title={`AI mode: ${AI_MODES[c.privacyMode].line} Click to change.`}
                onClick={() => setModeOpen((v) => !v)}
                aria-expanded={modeOpen}
                data-testid="privacy-toggle"
              >
                <Icon name={AI_MODES[c.privacyMode].icon} size={12} />
                {AI_MODES[c.privacyMode].label}
                <span className="opacity-70">▾</span>
              </button>
              {modeOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setModeOpen(false)} />
                  <div className="glass-panel absolute right-0 top-full z-50 mt-2 w-[330px] space-y-1.5 rounded-2xl p-2" role="menu" data-testid="ai-mode-menu">
                    <div className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[.14em] text-[var(--muted)]">AI mode for this case</div>
                    {AI_MODE_ORDER.map((k) => {
                      const m = AI_MODES[k];
                      const on = c.privacyMode === k;
                      return (
                        <button
                          key={k}
                          role="menuitemradio"
                          aria-checked={on}
                          onClick={() => (db.cases.update(c.id, { privacyMode: k, updatedAt: nowIso() }), setModeOpen(false))}
                          className="flex w-full items-start gap-3 rounded-xl p-2.5 text-left transition hover:bg-white/5"
                          style={on ? { background: `${m.color}1c`, boxShadow: `inset 0 0 0 1px ${m.color}88` } : undefined}
                          data-testid={`ai-mode-${k}`}
                        >
                          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: `${m.color}30`, color: m.color }}>
                            <Icon name={m.icon} size={15} />
                          </span>
                          <span>
                            <span className="block text-[13.5px] font-semibold">
                              {m.label} {on && <span style={{ color: m.color }}>✓</span>}
                            </span>
                            <span className="block text-[11.5px] leading-snug text-[#b4b4c2]">{m.line}</span>
                            <span className="mono mt-0.5 block text-[9.5px] text-[#7a7a8c]">{m.sdk}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
            {askEnabled() && (
              <button className="btn whitespace-nowrap rounded-xl border-0 bg-gradient-to-r from-[#22c55e] via-[#3b82f6] to-[#a855f7] px-3.5 py-1.5 text-[13px] font-semibold text-white shadow-[0_6px_24px_rgba(59,130,246,.45)] hover:brightness-110" onClick={() => setAskOpen(true)} data-testid="ask-open">
                <Icon name="sparkle" size={14} /> Ask AI
              </button>
            )}
            <button className="btn-ghost relative rounded-lg p-2" aria-label="Activity" aria-pressed={activityOpen} onClick={() => setActivity(!activityOpen)}>
              <Icon name="bell" />
              {running > 0 && <span className="node-pulse absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--cyan)]" />}
            </button>
            <div className="grid h-10 w-10 place-items-center rounded-full" style={{ background: `conic-gradient(var(--cyan), var(--violet) ${pct}%, rgba(255,255,255,.08) 0)` }} title={`${reviewed}/${queue.length} findings reviewed`}>
              <span className="mono grid h-8 w-8 place-items-center rounded-full bg-[#0d0d11] text-[10px]">{pct}%</span>
            </div>
          </div>
        </div>
      </div>
      <CaseGuide caseId={caseId} />
      {c.disclaimer && noteOpen && (
        <div className="flex shrink-0 items-center gap-2.5 border-b border-[rgba(255,184,107,.15)] bg-[rgba(255,184,107,.05)] px-5 py-1 text-[11px] text-[#ffd9a8]" data-testid="sample-disclaimer" title={c.disclaimer}>
          <Icon name="shield" size={12} />
          <span className="flex-1 truncate">
            {c.kind === 'historical' ? 'Educational sample from the public record. INNOCENTRA did not process the real investigation; AI hypotheses are illustrative.' : c.disclaimer}
          </span>
          <button className="btn-ghost rounded px-1 text-[var(--muted)]" onClick={() => setNoteOpen(false)} aria-label="Dismiss notice">
            <Icon name="close" size={11} />
          </button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <Outlet />
      </div>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} caseId={caseId} />
      <AskPanel c={c} open={askOpen} onClose={() => setAskOpen(false)} />
    </div>
  );
}

function SearchDialog({ open, onOpenChange, caseId }: { open: boolean; onOpenChange: (o: boolean) => void; caseId: string }) {
  const [q, setQ] = useState('');
  const passages = usePassages(caseId);
  const selectSource = useInvestigation((s) => s.selectSource);
  const nav = useNavigate();
  const hits = useMemo(() => {
    const n = normalise(q);
    if (n.length < 2 || !passages) return [];
    return passages.filter((p) => normalise(p.text).includes(n)).slice(0, 30);
  }, [q, passages]);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="glass fixed left-1/2 top-[14%] z-50 w-[min(680px,92vw)] -translate-x-1/2 rounded-2xl p-3" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Search evidence</Dialog.Title>
          <div className="flex items-center gap-2 px-2">
            <Icon name="search" />
            <input autoFocus className="w-full bg-transparent py-2 text-[15px] outline-none" placeholder="Search every passage in this case…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="mt-2 max-h-[50vh] overflow-auto">
            {hits.map((p) => {
              const i = normalise(p.text).indexOf(normalise(q));
              return (
                <button
                  key={p.id}
                  className="block w-full rounded-xl px-3 py-2 text-left hover:bg-white/5"
                  onClick={() => {
                    const start = Math.max(0, i);
                    selectSource({ passageId: p.id, documentId: p.documentId, quote: p.text.slice(start, start + q.length), page: p.page, para: p.para, verified: true });
                    onOpenChange(false);
                    nav(`/case/${caseId}/evidence`);
                  }}
                >
                  <div className="mono text-[10.5px] text-[var(--cyan)]">{p.id}</div>
                  <div className="line-clamp-2 text-[13px] text-[#cfdae6]">{p.text}</div>
                </button>
              );
            })}
            {q.length >= 2 && hits.length === 0 && <div className="px-3 py-6 text-center text-[var(--muted)]">Not present in the provided materials.</div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
