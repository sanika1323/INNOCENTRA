import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAllCaseStats, useCases } from '@/data/hooks';
import type { CaseRecord } from '@/core/types';
import { CasePoster } from '@/components/art/CasePoster';
import { KindBadge } from '@/components/shell/CaseLayout';
import { CaseCard, NewCaseCard } from './CaseCard';
import { openCreateCase } from '@/components/shell/AppShell';
import { Icon } from '@/components/shared/Icon';

/** Netflix-inspired discovery: billboard + rows (Continue Reviewing, Featured, All Cases, Create). */
export default function Discovery() {
  const cases = useCases() ?? [];
  const stats = useAllCaseStats() ?? {};
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'historical' | 'fictional' | 'user'>('all');
  const featured = useMemo(() => cases.filter((c) => c.featured).sort((a, b) => (a.kind === 'historical' ? 0 : 1) - (b.kind === 'historical' ? 0 : 1)), [cases]);
  const continuing = cases.filter((c) => c.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''));
  const all = cases.filter((c) => (kind === 'all' || (c.kind ?? 'user') === kind) && (!q || `${c.title} ${c.tagline} ${c.location}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="pb-20">
      <Billboard cases={featured} />
      <div className="relative z-10 -mt-24 space-y-10 px-[4vw]">
        {continuing.length > 0 && (
          <Row title="Continue reviewing" testId="row-continue">
            {continuing.map((c) => (
              <CaseCard key={c.id} c={c} stats={stats[c.id]} progress />
            ))}
          </Row>
        )}
        <Row title="Featured investigations" testId="row-featured">
          {featured.map((c) => (
            <CaseCard key={c.id} c={c} stats={stats[c.id]} />
          ))}
        </Row>
        <section>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-[22px]">All cases</h2>
            <div className="flex items-center gap-2">
              {(['all', 'historical', 'fictional', 'user'] as const).map((k) => (
                <button key={k} className="chip" style={kind === k ? { borderColor: 'var(--cyan)', color: 'var(--cyan)' } : undefined} onClick={() => setKind(k)}>
                  {k === 'all' ? 'All' : k === 'user' ? 'Your cases' : k === 'historical' ? 'Historical' : 'Fictional'}
                </button>
              ))}
              <div className="relative">
                <Icon name="search" size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                <input className="field w-56 py-1.5 pl-8 text-[13px]" placeholder="Search cases" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cases" />
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4" data-testid="all-cases">
            <NewCaseCard />
            {all.map((c) => (
              <CaseCard key={c.id} c={c} stats={stats[c.id]} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Row({ title, children, testId }: { title: string; children: React.ReactNode; testId: string }) {
  return (
    <section data-testid={testId}>
      <h2 className="font-display mb-1 text-[22px]">{title}</h2>
      <div className="row-scroll">{children}</div>
    </section>
  );
}

function Billboard({ cases }: { cases: CaseRecord[] }) {
  const [i, setI] = useState(0);
  const nav = useNavigate();
  useEffect(() => {
    if (cases.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % cases.length), 9000);
    return () => clearInterval(t);
  }, [cases.length]);
  const c = cases[i % Math.max(1, cases.length)];
  return (
    <section className="relative h-[72vh] min-h-[480px] overflow-hidden" aria-label="Featured case">
      <AnimatePresence mode="sync">
        {c && (
          <motion.div key={c.id} className="absolute inset-0" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}>
            <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full" />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-[linear-gradient(90deg,#05070d_0%,rgba(5,7,13,.75)_40%,transparent_80%)]" />
      <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#05070d] to-transparent" />
      {c && (
        <motion.div key={c.id + '-t'} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.6 }} className="absolute bottom-[22%] left-[4vw] max-w-[640px]">
          <div className="flex items-center gap-2">
            <KindBadge kind={c.kind} />
            <span className="mono text-[11px] text-[#bcd2ff]">{[c.year, c.location].filter(Boolean).join(' · ')}</span>
          </div>
          <h1 className="font-display mt-3 text-[clamp(38px,5vw,72px)] font-semibold leading-[1.02]">{c.title}</h1>
          <p className="mt-3 text-[clamp(15px,1.25vw,19px)] text-[#d3def0]">{c.tagline}</p>
          {c.outcome && <div className="mono mt-2 text-[12px] text-[#9ad7ff]">{c.outcome}</div>}
          <div className="mt-6 flex gap-3">
            <button className="btn btn-primary px-6 py-2.5 text-[15px]" onClick={() => nav(`/case/${c.id}`)} data-testid="billboard-open">
              ▶ Open case
            </button>
            <button className="btn px-5 py-2.5" onClick={() => nav(`/case/${c.id}/fairness`)}>
              Fairness Review
            </button>
            <button className="btn btn-ghost px-4 py-2.5" onClick={openCreateCase}>
              + New case
            </button>
          </div>
        </motion.div>
      )}
      {cases.length > 1 && (
        <div className="absolute bottom-[14%] right-[4vw] flex gap-2">
          {cases.map((x, k) => (
            <button key={x.id} onClick={() => setI(k)} aria-label={`Show ${x.title}`} className={`h-1.5 rounded-full transition-all ${k === i % cases.length ? 'w-8 bg-white' : 'w-3 bg-white/35'}`} />
          ))}
        </div>
      )}
    </section>
  );
}
