import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import type { CaseRecord } from '@/core/types';
import type { CaseStats } from '@/data/hooks';
import { CasePoster } from '@/components/art/CasePoster';
import { KindBadge } from '@/components/shell/CaseLayout';
import { openCreateCase } from '@/components/shell/AppShell';
import { Icon } from '@/components/shared/Icon';

/** Netflix-style cinematic card: key art first, title over the art, details revealed on hover/focus. */
export function CaseCard({ c, stats, progress, size = 'md' }: { c: CaseRecord; stats?: CaseStats; progress?: boolean; size?: 'md' | 'lg' }) {
  const nav = useNavigate();
  const pct = stats && stats.findings ? Math.round((stats.reviewed / stats.findings) * 100) : 0;
  return (
    <motion.button
      whileHover={{ y: -8, scale: 1.03 }}
      whileFocus={{ y: -8, scale: 1.03 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
      onClick={() => nav(`/case/${c.id}`)}
      className={`group relative block w-full overflow-hidden rounded-[22px] text-left shadow-[0_20px_60px_rgba(0,0,0,.45)] ring-1 ring-white/10 hover:ring-[rgba(88,216,255,.45)] ${size === 'lg' ? 'aspect-[16/10]' : 'aspect-[16/11]'}`}
      data-testid="case-card"
      aria-label={`Open ${c.title}`}
    >
      <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full transition-transform duration-[900ms] [filter:saturate(1.5)_brightness(1.3)] group-hover:scale-[1.08]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,15,.1)_0%,rgba(11,11,15,.25)_40%,rgba(11,11,15,.95)_100%)]" />
      <div className="absolute left-3.5 right-3.5 top-3.5 flex items-start justify-between">
        <KindBadge kind={c.kind} />
        {(stats?.contradictions ?? 0) > 0 && (
          <span className="mono rounded-full bg-[rgba(255,77,109,.22)] px-2 py-1 text-[10.5px] font-semibold text-[#ffb3bb] ring-1 ring-[rgba(255,107,122,.5)] backdrop-blur" title="Contradictions found">
            ⚡ {stats!.contradictions}
          </span>
        )}
      </div>
      <div className="absolute inset-x-4 bottom-4">
        <div className="mono text-[10px] uppercase tracking-[.18em] text-[#bcd2ff]">{[c.year, c.location].filter(Boolean).join(' · ')}</div>
        <div className={`font-display font-semibold leading-tight text-white drop-shadow ${size === 'lg' ? 'text-[26px]' : 'text-[21px]'}`}>{c.title}</div>
        <div className="grid grid-rows-[0fr] transition-all duration-300 group-hover:grid-rows-[1fr] group-focus:grid-rows-[1fr]">
          <div className="overflow-hidden">
            <p className="mt-1.5 line-clamp-2 text-[12.5px] text-[#d3def0]">{c.tagline ?? c.workingTheory}</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-2 whitespace-nowrap text-[11px]">
          <Pill color="#4f8cff">{stats?.docs ?? 0} evidence</Pill>
          <Pill color="#a78bfa">{stats?.people ?? 0} people</Pill>
          <span className="ml-auto grid h-9 w-9 scale-75 place-items-center rounded-full bg-white text-[#0b0b0f] opacity-0 transition group-hover:scale-100 group-hover:opacity-100">
            <Icon name="play" size={15} fill="currentColor" />
          </span>
        </div>
        {progress && (
          <div className="mt-2.5">
            <div className="h-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-gradient-to-r from-[var(--cyan)] to-[var(--violet)]" style={{ width: `${Math.max(3, pct)}%` }} />
            </div>
            <div className="mono mt-1 text-[10px] text-[#bcd2ff]">{pct}% reviewed</div>
          </div>
        )}
      </div>
    </motion.button>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="rounded-full px-2 py-0.5 backdrop-blur" style={{ background: `${color}2e`, color: '#e9f0fb', boxShadow: `inset 0 0 0 1px ${color}66` }}>
      {children}
    </span>
  );
}

export function NewCaseCard() {
  return (
    <motion.button
      whileHover={{ y: -8, scale: 1.03 }}
      onClick={openCreateCase}
      className="group relative block aspect-[16/11] w-full overflow-hidden rounded-[22px] text-left ring-1 ring-[rgba(251,191,36,.45)] shadow-[0_20px_60px_rgba(124,58,237,.35)]"
      data-testid="new-case-card"
      aria-label="Create new case"
    >
      <img src="/brand/art/justice.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-110" />
      <div className="absolute inset-0 bg-[linear-gradient(160deg,rgba(124,58,237,.55),rgba(11,11,22,.35)_45%,rgba(11,11,22,.92))]" />
      <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
        <div>
          <div className="font-display text-[22px] font-bold leading-tight">
            Create a <span className="text-gold">New Case</span>
          </div>
          <div className="mt-1 text-[12.5px] text-[#e4e4ec]">Your evidence · your AI mode</div>
        </div>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#7c3aed,#4f46e5_50%,#f59e0b)] text-[30px] font-light text-white shadow-[0_0_0_1px_rgba(251,191,36,.7),0_0_40px_rgba(124,58,237,.7)] transition group-hover:rotate-90">+</span>
      </div>
    </motion.button>
  );
}
