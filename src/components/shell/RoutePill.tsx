import { useRuntime } from '@/store/runtime.store';

/** Shows the route the SDK actually used (response.inferenceSource), and pulses while inference runs. */
export function RoutePill() {
  const running = useRuntime((s) => s.running);
  const last = useRuntime((s) => s.lastRoute);
  const nano = useRuntime((s) => s.nano);
  let text: string;
  let color: string;
  if (running) {
    text = running.mode === 'local' ? 'LOCAL · running' : running.mode === 'hybrid' ? 'HYBRID · running' : 'CLOUD · running';
    color = running.mode === 'local' ? 'var(--green)' : 'var(--cyan)';
  } else if (last) {
    text =
      last.source === 'on_device'
        ? `LOCAL · Nano · ${(last.ms / 1000).toFixed(1)}s`
        : last.source === 'in_cloud'
          ? `CLOUD · Gemini · ${(last.ms / 1000).toFixed(1)}s`
          : 'CACHED';
    color = last.source === 'on_device' ? 'var(--green)' : last.source === 'in_cloud' ? 'var(--cyan)' : 'var(--muted)';
  } else {
    text = nano === 'available' ? 'LOCAL READY' : 'NO AI CALL YET';
    color = nano === 'available' ? 'var(--green)' : 'var(--muted)';
  }
  return (
    <span
      className={`mono inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[var(--line)] bg-black/40 py-1.5 pl-2.5 pr-3 text-[11px] font-semibold ${running ? 'route-running' : ''}`}
      title={last ? `Last task: ${last.task}` : 'Route of the most recent AI call'}
      aria-live="polite"
      data-testid="route-pill"
    >
      <span className="dot h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 25%, transparent)` }} />
      {text}
    </span>
  );
}
