import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAllCaseStats, useCases } from '@/data/hooks';
import { openCreateCase } from '@/components/shell/AppShell';
import { CaseCard } from '@/features/discovery/CaseCard';

const HERO = '/intro/evidence-field.webp';

/** Landing: explains the product in five seconds. */
export default function Landing() {
  const nav = useNavigate();
  const cases = useCases() ?? [];
  const stats = useAllCaseStats() ?? {};
  const recent = cases.filter((c) => c.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? '')).slice(0, 3);
  const featured = cases.filter((c) => c.featured).sort((a, b) => (a.kind === 'historical' ? -1 : 1) - (b.kind === 'historical' ? -1 : 1));
  return (
    <div>
      {/* hero */}
      <section className="relative flex min-h-[86vh] items-end overflow-hidden px-[6vw] pb-[9vh]">
        <motion.div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${HERO})` }}
          initial={{ scale: 1.12, opacity: 0 }}
          animate={{ scale: 1.02, opacity: 1 }}
          transition={{ duration: 2.4, ease: [0.2, 0.8, 0.2, 1] }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#05070d_0%,rgba(5,7,13,.86)_38%,rgba(5,7,13,.25)_75%,rgba(5,7,13,.5)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#05070d] to-transparent" />
        <div className="relative max-w-[760px]">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="eyebrow" style={{ color: 'var(--cyan)' }}>
            Independent AI case review · for attorneys and public defenders
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
            className="font-display text-grad mt-4 text-[clamp(40px,5.6vw,84px)] font-semibold leading-[1.02] tracking-tight"
          >
            Every Piece of Evidence Deserves a Second Look.
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-5 max-w-[620px] text-[clamp(15px,1.3vw,19px)] leading-relaxed text-[#c9d6ea]">
            AI-powered case review that connects evidence, uncovers contradictions and identifies what investigations might have missed.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="mt-8 flex flex-wrap gap-3">
            <button className="btn btn-primary px-6 py-3 text-[15px]" onClick={() => nav('/cases')} data-testid="explore-cases">
              ▶ Explore Cases
            </button>
            <button className="btn px-6 py-3 text-[15px]" onClick={openCreateCase} data-testid="landing-create">
              + Create New Case
            </button>
          </motion.div>
        </div>
      </section>

      {/* four feature widgets */}
      <section className="relative mx-auto -mt-[4vh] grid max-w-[1320px] grid-cols-1 gap-4 px-[4vw] sm:grid-cols-2 xl:grid-cols-4">
        {FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08, duration: 0.6 }}
            className="glass glass-hover overflow-hidden rounded-2xl"
          >
            <div className="h-[120px] border-b border-white/5 bg-[radial-gradient(circle_at_50%_0%,rgba(79,140,255,.16),transparent_70%)]">{f.visual}</div>
            <div className="p-5">
              <div className="font-display text-[18px]">{f.title}</div>
              <div className="mt-1 text-[13px] text-[var(--muted)]">{f.line}</div>
            </div>
          </motion.div>
        ))}
      </section>

      {recent.length > 0 && (
        <section className="mx-auto mt-16 max-w-[1320px] px-[4vw]">
          <h2 className="font-display text-[22px]">Recently reviewed</h2>
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {recent.map((c) => (
              <CaseCard key={c.id} c={c} stats={stats[c.id]} progress />
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto mt-16 max-w-[1320px] px-[4vw] pb-20">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-[22px]">Featured investigations</h2>
          <button className="btn-ghost rounded px-2 text-[13px] text-[var(--cyan)]" onClick={() => nav('/cases')}>
            All cases →
          </button>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" data-testid="featured">
          {featured.map((c) => (
            <CaseCard key={c.id} c={c} stats={stats[c.id]} />
          ))}
          {featured.length === 0 && <p className="text-[var(--muted)]">Preparing sample cases…</p>}
        </div>
      </section>
    </div>
  );
}

const FEATURES = [
  {
    title: 'Fairness Review',
    line: 'Searches for what the original theory left out.',
    visual: (
      <svg viewBox="0 0 300 120" className="h-full w-full" aria-hidden>
        <rect x="30" y="40" width="110" height="40" rx="10" fill="rgba(79,140,255,.18)" stroke="#4f8cff" />
        <rect x="160" y="40" width="110" height="40" rx="10" fill="rgba(167,139,250,.18)" stroke="#a78bfa" />
        <text x="85" y="65" textAnchor="middle" fontSize="11" fill="#cfe0ff">Theory</text>
        <text x="215" y="65" textAnchor="middle" fontSize="11" fill="#e3d9ff">Review</text>
        <path d="M140 60 H160" stroke="#58d8ff" strokeWidth="2" strokeDasharray="4 4" className="trace-path" />
      </svg>
    ),
  },
  {
    title: 'Witness Analysis',
    line: 'Compares every account, side by side.',
    visual: (
      <svg viewBox="0 0 300 120" className="h-full w-full" aria-hidden>
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => (
            <rect key={`${r}-${c}`} x={50 + c * 42} y={18 + r * 22} width="36" height="16" rx="4" fill={r === 1 && c === 2 ? 'rgba(255,138,138,.55)' : r === 3 && c === 2 ? 'rgba(255,138,138,.55)' : 'rgba(88,216,255,.13)'} />
          )),
        )}
      </svg>
    ),
  },
  {
    title: 'Timeline Conflicts',
    line: 'Times kept as written. Gaps made visible.',
    visual: (
      <svg viewBox="0 0 300 120" className="h-full w-full" aria-hidden>
        <line x1="20" y1="64" x2="280" y2="64" stroke="#2b3c5e" strokeWidth="2" />
        <rect x="104" y="54" width="90" height="20" rx="5" fill="rgba(255,184,107,.25)" stroke="#ffb86b" />
        {[50, 104, 194, 240].map((x, i) => (
          <circle key={x} cx={x} cy="64" r="6" fill={i === 1 || i === 2 ? '#ffb86b' : '#58d8ff'} className="node-pulse" />
        ))}
      </svg>
    ),
  },
  {
    title: 'Evidence Network',
    line: 'People, evidence and events, connected.',
    visual: (
      <svg viewBox="0 0 300 120" className="h-full w-full" aria-hidden>
        {[
          [70, 40, 150, 70],
          [150, 70, 230, 35],
          [150, 70, 210, 98],
          [70, 40, 90, 95],
          [90, 95, 150, 70],
        ].map(([a, b, c, d], i) => (
          <line key={i} x1={a} y1={b} x2={c} y2={d} stroke={i === 2 ? '#ff8a8a' : '#58d8ff'} strokeWidth="1.6" strokeDasharray={i === 2 ? '5 4' : undefined} opacity=".8" />
        ))}
        {[
          [70, 40, '#a78bfa'],
          [150, 70, '#58d8ff'],
          [230, 35, '#ffb86b'],
          [210, 98, '#7fe3c0'],
          [90, 95, '#4f8cff'],
        ].map(([x, y, c], i) => (
          <circle key={i} cx={x as number} cy={y as number} r={i === 1 ? 10 : 7} fill={c as string} opacity=".9" />
        ))}
      </svg>
    ),
  },
];
