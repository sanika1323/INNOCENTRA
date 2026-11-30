import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useCases } from '@/data/hooks';
import { Icon } from '@/components/shared/Icon';
import { ActivityLayer } from './ActivityLayer';
import { GateSheet } from './GateSheet';
import { RoutePill } from './RoutePill';
import { SettingsDialog } from './SettingsDialog';
import { CreateCaseDialog } from './CreateCaseDialog';
import { useRuntime } from '@/store/runtime.store';
import { useInvestigation } from '@/store/investigation.store';
import { useAuth } from '@/services/auth';
import { probeNano } from '@/ai/probe';
import { seedSamples } from '@/services/packs';
import { initRemoteConfig } from '@/services/remoteConfig';
import { ScalesMark } from '@/components/shared/Mark';

/** Global frame: cinematic top navigation, page transitions, Privacy Gate, activity and toasts. */
export function AppShell() {
  const loc = useLocation();
  const nav = useNavigate();
  const reduceFx = useInvestigation((s) => s.reduceFx);
  const setOnline = useRuntime((s) => s.setOnline);
  const setNano = useRuntime((s) => s.setNano);
  const reviewer = useAuth((s) => s.reviewer);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const cases = useCases();
  const inCase = loc.pathname.startsWith('/case/');

  useEffect(() => {
    seedSamples();
    initRemoteConfig();
    probeNano().then(setNano);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [setOnline, setNano]);

  useEffect(() => {
    const open = () => setCreateOpen(true);
    window.addEventListener('innocentra:create-case', open);
    return () => window.removeEventListener('innocentra:create-case', open);
  }, []);

  const lastCase = cases?.filter((c) => c.lastOpenedAt).sort((x, y) => (y.lastOpenedAt ?? '').localeCompare(x.lastOpenedAt ?? ''))[0] ?? cases?.find((c) => c.featured);
  const narrow = inCase;
  const links = [
    { to: '/', label: 'Home', icon: 'home', end: true },
    { to: '/cases', label: 'My Cases', icon: 'folder', end: false },
    { to: '/explore', label: 'Explore', icon: 'compass', end: false },
  ];
  return (
    <div className={`flex h-full w-full ${reduceFx ? 'reduce-fx' : ''}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-2">
        Skip to content
      </a>
      <aside className={`relative z-30 flex shrink-0 flex-col border-r border-white/[.06] bg-[#0d0d11] transition-[width] duration-300 ${narrow ? 'w-[74px]' : 'w-[214px]'}`} aria-label="Primary">
        <Link to="/" className={`flex flex-col items-center gap-1 pb-6 pt-6 ${narrow ? 'px-2' : 'px-4'}`} aria-label="INNOCENTRA home">
          <ScalesMark size={narrow ? 34 : 46} />
          {!narrow && (
            <>
              <span className="font-display mt-1 text-[19px] font-semibold tracking-[0.08em]">INNOCENTRA</span>
              <span className="text-[10.5px] text-[var(--muted)]">AI Legal Intelligence</span>
            </>
          )}
        </Link>
        <nav className="flex flex-col gap-1">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''} ${narrow ? 'justify-center !px-0' : ''}`} title={l.label} data-testid={`side-${l.icon}`}>
              <Icon name={l.icon} size={19} />
              {!narrow && l.label}
            </NavLink>
          ))}
          <button
            className={`side-link text-left ${loc.pathname.endsWith('/fairness') ? 'active' : ''} ${narrow ? 'justify-center !px-0' : ''}`}
            onClick={() => lastCase && nav(`/case/${lastCase.id}/fairness`)}
            disabled={!lastCase}
            title="Fairness Review"
            data-testid="side-fairness"
          >
            <Icon name="review" size={19} />
            {!narrow && 'Fairness Review'}
          </button>
          <button className={`side-link text-left ${narrow ? 'justify-center !px-0' : ''}`} onClick={() => setSettingsOpen(true)} title="Settings and local AI" data-testid="side-settings">
            <Icon name="settings" size={19} />
            {!narrow && 'Settings'}
          </button>
        </nav>
        <div className={`mt-5 ${narrow ? 'px-3' : 'px-4'}`}>
          <button className={`btn btn-primary w-full justify-center ${narrow ? '!px-0' : ''}`} onClick={() => setCreateOpen(true)} data-testid="nav-create-case" title="Create new case">
            + {!narrow && 'New case'}
          </button>
          {!narrow && (
            <div className="mt-3 flex justify-center">
              <RoutePill />
            </div>
          )}
        </div>
        <div className="flex-1" />
        {!narrow && (
          <div className="relative mx-0 h-[230px] overflow-hidden">
            <img src="/brand/scales.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#0d0d11] via-transparent to-[#0d0d11]" />
            <div className="absolute bottom-3 left-4 text-[14px] font-medium leading-snug text-white">
              Smarter Review.
              <br />
              Fairer Justice.
            </div>
          </div>
        )}
        <button className={`flex items-center gap-2.5 border-t border-white/[.06] py-3 text-left hover:bg-white/5 ${narrow ? 'justify-center' : 'px-4'}`} onClick={() => setSettingsOpen(true)} aria-label="Settings and local AI">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e50914] to-[#a855f7] text-[12px] font-semibold">{(reviewer?.name ?? '?').slice(0, 1).toUpperCase()}</span>
          {!narrow && <span className="truncate text-[12.5px] text-[#d4d4de]">{reviewer?.name}</span>}
        </button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AnimatePresence mode="wait">
          <motion.main
            id="main"
            key={inCase ? 'case:' + loc.pathname.split('/')[2] : 'home'}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
            className={`relative min-h-0 flex-1 ${inCase ? 'overflow-hidden' : 'overflow-y-auto'}`}
          >
            <Outlet />
          </motion.main>
        </AnimatePresence>
        <footer className="flex h-7 shrink-0 items-center justify-center border-t border-white/5 bg-black/40 text-[10.5px] text-[var(--muted)]">
          Decision support only · outputs require independent verification by a qualified legal professional · not legal advice
        </footer>
      </div>
      <ActivityLayer />
      <GateSheet />
      <Toast />
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <CreateCaseDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(id) => nav(`/case/${id}/evidence`)} />
    </div>
  );
}

function Toast() {
  const toast = useRuntime((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useRuntime.setState({ toast: null }), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key={toast.id}
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          role="status"
          className="glass-panel fixed bottom-10 left-1/2 z-[70] -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13px]"
          style={{ borderColor: toast.tone === 'error' ? 'var(--red)' : toast.tone === 'warn' ? 'var(--amber)' : 'rgba(57,214,160,.5)' }}
          data-testid="toast"
        >
          {toast.text}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Opens the create-case dialog from anywhere (landing, discovery cards). */
export const openCreateCase = () => window.dispatchEvent(new Event('innocentra:create-case'));
