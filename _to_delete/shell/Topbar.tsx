import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate, useParams } from 'react-router-dom';
import { db, nowIso } from '@/data/db';
import { useCase, useDocuments, useJobs, usePassages, useReviewQueue } from '@/data/hooks';
import { useAuth } from '@/services/auth';
import { useInvestigation } from '@/store/investigation.store';
import { useRuntime } from '@/store/runtime.store';
import { Icon } from '@/components/shared/Icon';
import { RoutePill } from './RoutePill';
import { SettingsDialog } from './SettingsDialog';
import { normalise } from '@/core/verifier';

const TYPE_GLYPH: Record<string, string> = { robbery: '⌖', assault: '✚', homicide: '⛬', dui: '◍' };

export function Topbar() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId);
  const queue = useReviewQueue(caseId);
  const jobs = useJobs(caseId);
  const reviewer = useAuth((s) => s.reviewer);
  const setActivity = useInvestigation((s) => s.setActivityOpen);
  const activityOpen = useInvestigation((s) => s.activityOpen);
  const online = useRuntime((s) => s.online);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const running = jobs?.filter((j) => j.status === 'running').length ?? 0;
  const reviewed = queue?.filter((q) => q.decision).length ?? 0;
  const total = queue?.length ?? 0;

  return (
    <header className="relative z-10 flex h-[60px] shrink-0 items-center gap-4 border-b border-[var(--line)] bg-[rgba(8,15,26,.85)] px-5 backdrop-blur">
      {c ? (
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--line)] text-[16px] text-[var(--amber)]" title={c.caseType}>
            {TYPE_GLYPH[c.caseType]}
          </span>
          <div className="min-w-0">
            <div className="font-display truncate text-[16px] font-medium leading-tight" data-testid="case-title">
              {c.title} {c.isSynthetic && <span className="text-[12px] font-normal text-[var(--muted)]">· fictional</span>}
            </div>
            <div className="mono text-[10.5px] text-[var(--muted)]">
              {c.caseRef} · {docs?.length ?? 0} docs · {reviewed}/{total} reviewed {running ? `· ${running} job running` : ''}
            </div>
          </div>
        </div>
      ) : (
        <div className="font-display text-[15px] tracking-[0.2em]">INNOCENTRA</div>
      )}
      <div className="flex-1" />
      {caseId && (
        <button className="btn hidden w-64 justify-between text-[var(--muted)] lg:inline-flex" onClick={() => setSearchOpen(true)} aria-label="Search case">
          <span className="inline-flex items-center gap-2">
            <Icon name="search" size={15} /> Search passages
          </span>
          <span className="mono text-[10px]">Ctrl K</span>
        </button>
      )}
      {!online && <span className="tag" style={{ color: 'var(--amber)' }}>Offline</span>}
      <RoutePill />
      {c && (
        <button
          className="tag"
          style={{ color: c.privacyMode === 'ask' ? 'var(--violet)' : 'var(--green)' }}
          title="Privacy mode: click to toggle"
          onClick={async () => {
            await db.cases.update(c.id, { privacyMode: c.privacyMode === 'ask' ? 'local_only' : 'ask', updatedAt: nowIso() });
          }}
          data-testid="privacy-toggle"
        >
          <Icon name={c.privacyMode === 'ask' ? 'cloud' : 'lock'} size={11} />
          {c.privacyMode === 'ask' ? 'Ask before cloud' : 'Local only'}
        </button>
      )}
      {caseId && (
        <button className="btn-ghost relative rounded-lg p-2" aria-label="Activity" aria-pressed={activityOpen} onClick={() => setActivity(!activityOpen)}>
          <Icon name="bell" />
          {running > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[var(--cyan)] node-pulse" />}
        </button>
      )}
      <button className="btn-ghost flex items-center gap-2 rounded-lg p-1.5 pr-2" onClick={() => setSettingsOpen(true)} aria-label="Settings and local AI">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#2b4a6b] to-[#3a2f6b] text-[12px] font-semibold">
          {(reviewer?.name ?? '?').slice(0, 1).toUpperCase()}
        </span>
      </button>
      {caseId && <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} caseId={caseId} />}
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <HotKey onK={() => caseId && setSearchOpen(true)} />
    </header>
  );
}

function HotKey({ onK }: { onK: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onK();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onK]);
  return null;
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
        <Dialog.Content className="glass-panel fixed left-1/2 top-[14%] z-50 w-[min(680px,92vw)] -translate-x-1/2 rounded-2xl p-3" aria-describedby={undefined}>
          <Dialog.Title className="sr-only">Search passages</Dialog.Title>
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
                    nav(`/case/${caseId}/desk`);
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
