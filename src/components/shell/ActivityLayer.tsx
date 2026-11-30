import { AnimatePresence, motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { useJobs, useLedger } from '@/data/hooks';
import { useInvestigation } from '@/store/investigation.store';
import { Icon } from '@/components/shared/Icon';

const SRC_COLOR: Record<string, string> = { on_device: 'var(--green)', in_cloud: 'var(--cyan)', cache: 'var(--muted)', none: 'var(--amber)' };
const SRC_TEXT: Record<string, string> = { on_device: 'ON_DEVICE', in_cloud: 'IN_CLOUD', cache: 'CACHE', none: '—' };

/** Collapsible activity layer: real jobs and the Route Ledger (route, reason, latency, inferenceSource). */
export function ActivityLayer() {
  const { caseId } = useParams();
  const open = useInvestigation((s) => s.activityOpen);
  const setOpen = useInvestigation((s) => s.setActivityOpen);
  const jobs = useJobs(caseId);
  const ledger = useLedger(caseId);
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ duration: 0.26 }}
          className="glass-panel fixed bottom-4 right-4 top-[76px] z-40 flex w-[380px] flex-col rounded-2xl"
          aria-label="Activity"
          data-testid="activity"
        >
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <span className="font-display text-[15px]">Activity</span>
            <button className="btn-ghost rounded p-1" onClick={() => setOpen(false)} aria-label="Close activity">
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <div className="eyebrow mb-2">Route ledger</div>
            {(ledger ?? []).length === 0 && <p className="text-[12.5px] text-[var(--muted)]">No AI calls yet.</p>}
            <div className="space-y-1.5">
              {(ledger ?? []).slice(0, 40).map((e) => (
                <div key={e.id} className="rounded-lg border border-white/5 bg-black/25 p-2.5" data-testid="ledger-entry">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium">{e.task}</span>
                    <span className="mono text-[10.5px]" style={{ color: SRC_COLOR[e.inferenceSource] }}>
                      {SRC_TEXT[e.inferenceSource]}
                    </span>
                  </div>
                  <div className="mono mt-0.5 text-[10.5px] text-[var(--muted)]">
                    {e.outcome} · {e.reason}
                    {e.ms ? ` · ${e.ms} ms` : ''}
                    {e.passagesSent ? ` · ${e.passagesSent} passages sent` : ''}
                  </div>
                </div>
              ))}
            </div>
            <div className="eyebrow mb-2 mt-5">Jobs</div>
            <div className="space-y-1.5">
              {(jobs ?? []).slice(0, 25).map((j) => (
                <div key={j.id} className="rounded-lg border border-white/5 bg-black/25 p-2.5">
                  <div className="flex justify-between text-[12.5px]">
                    <span>{j.message}</span>
                    <span className="mono text-[10.5px]" style={{ color: j.status === 'failed' ? 'var(--red)' : j.status === 'running' ? 'var(--cyan)' : 'var(--muted)' }}>
                      {j.status}
                    </span>
                  </div>
                  {j.status === 'running' && (
                    <div className="mt-1.5 h-1 overflow-hidden rounded bg-white/10">
                      <div className="h-full bg-[var(--cyan)] transition-all" style={{ width: `${Math.round(j.progress * 100)}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
