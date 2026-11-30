import { NavLink, useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Icon } from '@/components/shared/Icon';
import { useInvestigation } from '@/store/investigation.store';

const ITEMS = [
  { to: '', label: 'Docket', icon: 'docket' },
  { to: 'desk', label: 'Case Desk', icon: 'desk' },
  { to: 'chronoline', label: 'Chronoline', icon: 'chrono' },
  { to: 'board', label: 'String Board', icon: 'board' },
  { to: 'review', label: 'Review Board', icon: 'review' },
  { to: 'report', label: 'Reports', icon: 'report' },
];

export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="mk" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#58D8FF" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="15" fill="none" stroke="url(#mk)" strokeWidth="1.5" strokeDasharray="5 4" />
      <circle cx="20" cy="20" r="5" fill="#58D8FF" />
      <circle cx="20" cy="5" r="2.2" fill="#A78BFA" />
      <circle cx="33" cy="27.5" r="2.2" fill="#58D8FF" />
      <circle cx="7" cy="27.5" r="2.2" fill="#58D8FF" />
      <path d="M20 5 20 15M33 27.5 24.3 22.5M7 27.5 15.7 22.5" stroke="url(#mk)" strokeWidth="1" />
    </svg>
  );
}

export function Sidebar() {
  const { caseId } = useParams();
  const expanded = useInvestigation((s) => s.railExpanded);
  const toggle = useInvestigation((s) => s.toggleRail);
  return (
    <motion.nav
      aria-label="Primary"
      animate={{ width: expanded ? 208 : 68 }}
      transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
      className="relative z-20 flex h-full shrink-0 flex-col border-r border-[var(--line)] bg-[rgba(10,18,30,.92)] py-3"
    >
      <Link to="/" className="mb-4 flex items-center gap-3 px-[19px]" title="All cases">
        <Mark />
        {expanded && <span className="font-display text-[15px] font-semibold tracking-[0.18em]">INNOCENTRA</span>}
      </Link>
      <div className="flex flex-1 flex-col gap-1 px-2.5">
        {caseId &&
          ITEMS.map((it) => (
            <NavLink
              key={it.to}
              to={`/case/${caseId}${it.to ? `/${it.to}` : ''}`}
              end={!it.to}
              title={it.label}
              className={({ isActive }) =>
                `group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[13.5px] transition ${isActive ? 'light-sweep bg-[rgba(88,216,255,.09)] text-white' : 'text-[var(--muted)] hover:bg-white/5 hover:text-white'}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="rail-edge" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full" style={{ background: 'var(--cyan)', boxShadow: '0 0 12px var(--cyan)' }} />}
                  <Icon name={it.icon} size={20} />
                  {expanded && <span className="whitespace-nowrap">{it.label}</span>}
                </>
              )}
            </NavLink>
          ))}
      </div>
      <button className="btn-ghost mx-2.5 flex h-10 items-center gap-3 rounded-xl px-3 text-[var(--muted)] hover:text-white" onClick={toggle} aria-expanded={expanded} aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'}>
        <Icon name="menu" size={20} />
        {expanded && <span className="text-[13px]">Collapse</span>}
      </button>
    </motion.nav>
  );
}
