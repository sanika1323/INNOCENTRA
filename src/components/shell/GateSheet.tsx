import { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useRuntime } from '@/store/runtime.store';
import { estimateTokens } from '@/ai/tasks';
import { Icon } from '@/components/shared/Icon';

/** Privacy Gate: shown before EVERY cloud call. The reviewer sees and can trim exactly what leaves the device. */
export function GateSheet() {
  const gate = useRuntime((s) => s.gate);
  const resolve = useRuntime((s) => s.resolveGate);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    setChecked(new Set(gate?.passages.map((p) => p.id) ?? []));
    setPreview(false);
  }, [gate]);
  const selected = useMemo(() => gate?.passages.filter((p) => checked.has(p.id)) ?? [], [gate, checked]);
  const tokens = estimateTokens(selected.map((p) => p.text).join('\n'));
  const docs = new Set(selected.map((p) => p.code));
  if (!gate) return null;
  return (
    <Dialog.Root open onOpenChange={(o) => !o && resolve(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="glass-panel neon-edge fixed left-1/2 top-1/2 z-[60] flex max-h-[86vh] w-[min(720px,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl p-6" aria-describedby="gate-desc" style={{ position: 'fixed' }} data-testid="privacy-gate">
          <div className="eyebrow flex items-center gap-2" style={{ color: 'var(--violet)' }}>
            <Icon name="cloud" size={14} /> Privacy gate
          </div>
          <Dialog.Title className="font-display mt-2 text-[22px]">
            Send {selected.length} passage{selected.length === 1 ? '' : 's'} to the cloud?
          </Dialog.Title>
          <div id="gate-desc" className="mono mt-3 grid grid-cols-[130px_1fr] gap-y-1.5 rounded-xl bg-black/40 p-4 text-[12px]">
            <span className="text-[var(--muted)]">Task</span>
            <span>{gate.title}</span>
            <span className="text-[var(--muted)]">Passages</span>
            <span>
              {selected.length} of {gate.passages.length} · {docs.size} document{docs.size === 1 ? '' : 's'} · ~{tokens.toLocaleString()} tok
            </span>
            <span className="text-[var(--muted)]">Why not local</span>
            <span>{gate.reason}</span>
            <span className="text-[var(--muted)]">Destination</span>
            <span>Firebase AI Logic → Gemini (App Check protected)</span>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <button className="btn btn-ghost px-2 text-[var(--cyan)]" onClick={() => setPreview((v) => !v)}>
              {preview ? 'Hide text' : 'Preview text'} ({gate.passages.length})
            </button>
            {preview && (
              <div className="flex gap-2">
                <button className="btn-ghost mono rounded px-2 text-[11px]" onClick={() => setChecked(new Set(gate.passages.map((p) => p.id)))}>
                  all
                </button>
                <button className="btn-ghost mono rounded px-2 text-[11px]" onClick={() => setChecked(new Set())}>
                  none
                </button>
              </div>
            )}
          </div>
          {preview && (
            <div className="mt-2 min-h-0 flex-1 space-y-1.5 overflow-auto pr-1">
              {gate.passages.map((p) => (
                <label key={p.id} className="flex cursor-pointer gap-3 rounded-lg border border-white/5 bg-black/25 p-2.5 hover:border-white/15">
                  <input
                    type="checkbox"
                    className="mt-1 accent-[#A78BFA]"
                    checked={checked.has(p.id)}
                    onChange={(e) =>
                      setChecked((s) => {
                        const n = new Set(s);
                        if (e.target.checked) n.add(p.id);
                        else n.delete(p.id);
                        return n;
                      })
                    }
                  />
                  <span>
                    <span className="mono block text-[10.5px] text-[var(--cyan)]">{p.id}</span>
                    <span className="text-[13px] text-[#d5e0ec]">{p.text}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn" onClick={() => resolve(null)} data-testid="gate-cancel">
              Keep on device
            </button>
            <button className="btn btn-primary" disabled={selected.length === 0} onClick={() => resolve(selected)} data-testid="gate-send">
              Send {selected.length}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
