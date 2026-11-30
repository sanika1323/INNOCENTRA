import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAllCaseStats, useCases } from '@/data/hooks';
import type { CaseRecord } from '@/core/types';
import type { CaseStats } from '@/data/hooks';
import { CasePoster } from '@/components/art/CasePoster';
import { KindBadge } from '@/components/shell/CaseLayout';
import { openCreateCase } from '@/components/shell/AppShell';
import { Icon } from '@/components/shared/Icon';
import { CaseCard, NewCaseCard } from '@/features/discovery/CaseCard';

const ACCENTS = [
  { c: '#22C55E', glow: 'rgba(34,197,94,.45)' },
  { c: '#E50914', glow: 'rgba(229,9,20,.45)' },
  { c: '#FBBF24', glow: 'rgba(251,191,36,.45)' },
  { c: '#A855F7', glow: 'rgba(168,85,247,.45)' },
];

function ago(iso?: string) {
  if (!iso) return '';
  const m = Math.max(0, (Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)}m ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

/** Home: bright, cinematic and simple. Purpose in five seconds, then cases. */
export default function Home({ scrollTo }: { scrollTo?: string }) {
  const nav = useNavigate();
  const cases = useCases() ?? [];
  const stats = useAllCaseStats() ?? {};
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'all' | 'historical' | 'fictional' | 'user'>('all');
  const featured = useMemo(() => cases.filter((c) => c.featured).sort((a, b) => Number(a.kind !== 'historical') - Number(b.kind !== 'historical') || a.title.localeCompare(b.title)), [cases]);
  const recent = cases.filter((c) => c.lastOpenedAt).sort((a, b) => (b.lastOpenedAt ?? '').localeCompare(a.lastOpenedAt ?? ''));
  const all = cases.filter((c) => (kind === 'all' || (c.kind ?? 'user') === kind) && (!q || `${c.title} ${c.tagline} ${c.location}`.toLowerCase().includes(q.toLowerCase())));
  const focusCase = recent[0] ?? featured[0];
  const open = (section: string) => focusCase && nav(`/case/${focusCase.id}${section ? `/${section}` : ''}`);
  const scroll = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  useEffect(() => {
    if (scrollTo) setTimeout(() => scroll(scrollTo), 300);
    else document.getElementById('main')?.scrollTo({ top: 0 });
  }, [scrollTo]);

  const TILES = [
    { title: 'Find Key Evidence', line: 'Discover what matters', icon: 'search', cls: 'tile-green', color: '#22C55E', go: () => open('evidence') },
    { title: 'Fairness Review', line: 'Look beyond the theory', icon: 'review', cls: 'tile-red', color: '#FF2D3A', go: () => open('fairness') },
    { title: 'Visualize Connections', line: 'See the bigger picture', icon: 'chart', cls: 'tile-gold', color: '#FBBF24', go: () => open('network') },
    { title: 'Generate Reports', line: 'Source-linked insights', icon: 'report', cls: 'tile-purple', color: '#A855F7', go: () => open('report') },
  ];

  return (
    <div className="pb-16">
      {/* hero */}
      <section className="relative overflow-hidden">
        <motion.img
          src="/brand/hero-court.webp"
          alt=""
          className="absolute right-0 top-0 h-full w-[62%] object-cover object-left"
          style={{ WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 28%), linear-gradient(180deg, #000 70%, transparent)', maskImage: 'linear-gradient(90deg, transparent 0%, #000 28%)' }}
          initial={{ scale: 1.08, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.6, ease: [0.2, 0.8, 0.2, 1] }}
        />
        <div className="laser left-[30%] top-[-20%] h-[160%] w-[3px] rotate-[35deg] bg-gradient-to-b from-transparent via-[#ff1f2d] to-transparent opacity-80" />
        <div className="laser left-[38%] top-[-30%] h-[160%] w-[2px] rotate-[28deg] bg-gradient-to-b from-transparent via-[#22c55e] to-transparent opacity-70" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0b0b0f] to-transparent" />
        <div className="relative max-w-[820px] px-10 pb-14 pt-16">
          <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="font-display whitespace-nowrap text-[clamp(30px,3.3vw,56px)] font-bold leading-[1.08] tracking-tight text-white">
            Every Piece of Evidence
            <br />
            Deserves a <span className="text-gold">Second Look.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-4 max-w-[520px] text-[clamp(15px,1.2vw,18px)] leading-relaxed text-[#e4e4ec]">
            AI-powered case review that connects evidence, uncovers contradictions and finds what others miss.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-8 flex flex-wrap gap-4">
            <button className="btn btn-primary rounded-xl px-7 py-3.5 text-[15px]" onClick={() => scroll('rows')} data-testid="explore-cases">
              <Icon name="play" size={16} fill="currentColor" /> Explore Cases
            </button>
            <button className="btn rounded-xl border-white/70 bg-transparent px-7 py-3.5 text-[15px] hover:bg-white/10" onClick={openCreateCase} data-testid="landing-create">
              + Create New Case
            </button>
          </motion.div>
        </div>
      </section>

      <div className="space-y-12 px-8">
        {/* colourful action tiles */}
        <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {TILES.map((t, i) => (
            <motion.button
              key={t.title}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.07 }}
              onClick={t.go}
              disabled={!focusCase}
              className={`tile ${t.cls} flex items-center gap-4 p-5 text-left`}
              data-testid={`home-tile-${i}`}
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl" style={{ color: t.color, background: `${t.color}22`, boxShadow: `0 0 28px ${t.color}55` }}>
                <Icon name={t.icon} size={30} strokeWidth={2.2} />
              </span>
              <div>
                <div className="font-display text-[18px] font-semibold">{t.title}</div>
                <div className="text-[13px] text-[#d4d4de]">{t.line}</div>
              </div>
            </motion.button>
          ))}
        </section>

        {/* featured + recent */}
        <section id="rows" className="grid scroll-mt-6 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div data-testid="row-featured" className="min-w-0">
            <h2 className="font-display mb-4 text-[22px] font-semibold">Featured Investigations</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="featured">
              {featured.map((c, i) => (
                <FeaturedCard key={c.id} c={c} s={stats[c.id]} accent={ACCENTS[i % ACCENTS.length]} />
              ))}
              {featured.length === 0 && <p className="text-[var(--muted)]">Preparing sample cases…</p>}
            </div>
          </div>
          <div data-testid="row-continue">
            <div className="mb-4 flex items-end justify-between">
              <h2 className="font-display text-[22px] font-semibold">Your Recent Cases</h2>
              <button className="text-[13px] text-[#FBBF24] hover:underline" onClick={() => scroll('all-cases')}>
                View All →
              </button>
            </div>
            <div className="space-y-2.5">
              {recent.slice(0, 4).map((c, i) => (
                <motion.button
                  key={c.id}
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => nav(`/case/${c.id}`)}
                  className="group flex w-full items-center gap-3.5 rounded-2xl border border-white/[.08] bg-[#17171d] p-2.5 pr-4 text-left transition hover:border-white/25 hover:bg-[#1e1e26]"
                  style={{ borderLeft: `3px solid ${ACCENTS[(i + 2) % ACCENTS.length].c}` }}
                  aria-label={`Open ${c.title}`}
                >
                  <div className="relative h-[54px] w-[76px] shrink-0 overflow-hidden rounded-xl">
                    <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full" animated={false} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold">{c.title}</div>
                    <div className="text-[11.5px] text-[var(--muted)]">Last opened {ago(c.lastOpenedAt)}</div>
                  </div>
                  <span className="text-[20px] text-[var(--muted)] transition group-hover:translate-x-1 group-hover:text-white">›</span>
                </motion.button>
              ))}
              {recent.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-[13px] text-[var(--muted)]">Cases you open appear here.</div>
              )}
            </div>
          </div>
        </section>

        {/* insights */}
        <section>
          <h2 className="font-display mb-4 text-[22px] font-semibold">Powerful Insights at Your Fingertips</h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {INSIGHTS.map((x, i) => (
              <motion.button
                key={x.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                onClick={() => open(x.section)}
                disabled={!focusCase}
                className="tile group text-left"
                style={{ background: '#141418' }}
              >
                <div className="relative h-[150px] overflow-hidden">
                  <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-110">{x.art}</div>
                </div>
                <div className="p-4">
                  <div className="font-display text-[17px] font-semibold" style={{ color: x.color }}>
                    {x.title}
                  </div>
                  <div className="text-[12.5px] text-[#c9c9d4]">{x.line}</div>
                </div>
              </motion.button>
            ))}
          </div>
        </section>

        {/* all cases */}
        <section id="all-cases" className="scroll-mt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-[22px] font-semibold">All Cases</h2>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'historical', 'fictional', 'user'] as const).map((k) => (
                <button key={k} className="chip" style={kind === k ? { borderColor: '#E50914', color: '#fff', background: 'rgba(229,9,20,.25)' } : undefined} onClick={() => setKind(k)}>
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

function FeaturedCard({ c, s, accent }: { c: CaseRecord; s?: CaseStats; accent: { c: string; glow: string } }) {
  const nav = useNavigate();
  return (
    <motion.button
      whileHover={{ y: -6 }}
      onClick={() => nav(`/case/${c.id}`)}
      className="group relative flex w-full flex-col overflow-hidden rounded-2xl bg-[#141418] text-left"
      style={{ boxShadow: `inset 0 3px 0 ${accent.c}, inset 0 0 0 1px rgba(255,255,255,.08), 0 20px 50px rgba(0,0,0,.45)` }}
      data-testid="case-card"
      aria-label={`Open ${c.title}`}
    >
      <div className="relative h-[150px] overflow-hidden">
        <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full transition-transform duration-700 [filter:saturate(1.5)_brightness(1.35)] group-hover:scale-110" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 40%, #141418), linear-gradient(0deg, ${accent.c}30, transparent 70%)` }} />
        <div className="absolute left-3 top-3">
          <KindBadge kind={c.kind} />
        </div>
        <span className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-white opacity-0 transition group-hover:opacity-100" style={{ background: accent.c, boxShadow: `0 0 24px ${accent.glow}` }}>
          <Icon name="play" size={15} fill="currentColor" />
        </span>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-4">
        <div className="font-display text-[19px] font-semibold leading-tight">{c.title}</div>
        <div className="mt-1 line-clamp-2 min-h-[36px] text-[12.5px] text-[#c9c9d4]">{c.tagline}</div>
        <div className="mt-3 flex items-center gap-3 text-[12px]">
          <span className="inline-flex items-center gap-1.5 text-[#93c5fd]">
            <Icon name="doc" size={13} /> {s?.docs ?? 0}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#86efac]">
            <Icon name="person" size={13} /> {s?.people ?? 0}
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#ff8a95]">
            <Icon name="split" size={13} /> {s?.contradictions ?? 0}
          </span>
          <span className="ml-auto text-[12.5px] font-semibold" style={{ color: accent.c }}>
            Explore →
          </span>
        </div>
      </div>
    </motion.button>
  );
}

const neon = (c: string) => ({ filter: `drop-shadow(0 0 6px ${c})` });

const INSIGHTS = [
  {
    title: 'Evidence Network',
    line: 'People, evidence and events, connected',
    color: '#22D3EE',
    section: 'network',
    art: (
      <svg viewBox="0 0 300 150" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="300" height="150" fill="#0a1020" />
        {[
          [40, 40, 120, 80, '#22C55E'],
          [120, 80, 210, 40, '#E50914'],
          [120, 80, 190, 120, '#22D3EE'],
          [210, 40, 270, 90, '#FBBF24'],
          [190, 120, 270, 90, '#A855F7'],
          [40, 40, 60, 120, '#22D3EE'],
          [60, 120, 120, 80, '#FBBF24'],
        ].map(([a, b, c, d, col], i) => (
          <line key={i} x1={a} y1={b} x2={c} y2={d} stroke={col as string} strokeWidth="2" style={neon(col as string)} />
        ))}
        {[
          [40, 40, '#22C55E'],
          [120, 80, '#fff'],
          [210, 40, '#E50914'],
          [190, 120, '#22D3EE'],
          [270, 90, '#FBBF24'],
          [60, 120, '#A855F7'],
        ].map(([x, y, col], i) => (
          <circle key={i} cx={x as number} cy={y as number} r={i === 1 ? 9 : 6} fill={col as string} style={neon(col as string)} />
        ))}
      </svg>
    ),
  },
  {
    title: 'The Story',
    line: 'The whole case on one colourful timeline',
    color: '#FBBF24',
    section: '',
    art: (
      <svg viewBox="0 0 300 150" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="300" height="150" fill="#1a1206" />
        {['#E50914', '#3B82F6', '#A855F7', '#22C55E'].map((c, i) => (
          <rect key={c} x={20 + i * 66} y="72" width="62" height="7" rx="3.5" fill={c} style={neon(c)} />
        ))}
        {[40, 95, 150, 205, 260].map((x, i) => (
          <circle key={x} cx={x} cy="75.5" r={i === 1 ? 11 : 7} fill={i === 1 ? '#FB923C' : '#fff'} style={neon(i === 1 ? '#FB923C' : '#fff')} />
        ))}
        <path d="M95 69 91 77h4l-2 6 6-9h-4l2-5z" fill="#fff" />
        {[40, 150, 205, 260].map((x) => (
          <rect key={x} x={x - 22} y="96" width="44" height="30" rx="6" fill="rgba(255,255,255,.08)" stroke="rgba(255,255,255,.2)" />
        ))}
      </svg>
    ),
  },
  {
    title: 'Contradictions',
    line: 'Accounts that disagree, side by side',
    color: '#FF4757',
    section: 'evidence?view=people',
    art: (
      <svg viewBox="0 0 300 150" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="300" height="150" fill="#1c0709" />
        <rect x="24" y="30" width="110" height="90" rx="12" fill="rgba(229,9,20,.18)" stroke="#E50914" style={neon('#E50914')} />
        <rect x="166" y="30" width="110" height="90" rx="12" fill="rgba(251,191,36,.14)" stroke="#FBBF24" style={neon('#FBBF24')} />
        <text x="79" y="84" textAnchor="middle" fontSize="26" fontWeight="700" fill="#ff8a8a">21:40</text>
        <text x="221" y="84" textAnchor="middle" fontSize="26" fontWeight="700" fill="#ffd166">22:10</text>
        <circle cx="150" cy="75" r="17" fill="#0b0b0f" stroke="#fff" />
        <text x="150" y="80" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">VS</text>
      </svg>
    ),
  },
  {
    title: 'Fairness Review',
    line: 'The original theory vs a second look',
    color: '#A855F7',
    section: 'fairness',
    art: (
      <svg viewBox="0 0 300 150" className="h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="300" height="150" fill="#130a22" />
        <g stroke="#FBBF24" strokeWidth="3" fill="none" style={neon('#FBBF24')}>
          <path d="M150 28v90M110 46h80M120 128h60" />
          <path d="M110 46 92 86h36zM190 46l-18 40h36z" />
        </g>
        <path d="M92 86a18 8 0 0 0 36 0zM172 86a18 8 0 0 0 36 0z" fill="#FBBF24" />
        <circle cx="60" cy="40" r="4" fill="#A855F7" style={neon('#A855F7')} />
        <circle cx="250" cy="110" r="5" fill="#22D3EE" style={neon('#22D3EE')} />
        <circle cx="245" cy="35" r="3" fill="#E50914" style={neon('#E50914')} />
      </svg>
    ),
  },
];
