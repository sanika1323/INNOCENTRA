import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';
import { useAuth } from '@/services/auth';
import { firebase, isFirebaseConfigured } from '@/services/firebase';
import { cloudModel, localCharLimit, remoteConfigStatus } from '@/services/remoteConfig';
import { testCloud, testLocal, type SelfTestResult } from '@/ai/selfTest';
import { useRuntime } from '@/store/runtime.store';
import { useInvestigation } from '@/store/investigation.store';
import { probeNano, explainProbe } from '@/ai/probe';
import { initializeLocalModel } from '@/ai/hybrid';
import { Icon } from '@/components/shared/Icon';

/** Local AI panel, privacy/effects settings and account. */
export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const nano = useRuntime((s) => s.nano);
  const progress = useRuntime((s) => s.nanoProgress);
  const setNano = useRuntime((s) => s.setNano);
  const setProgress = useRuntime((s) => s.setNanoProgress);
  const reviewer = useAuth((s) => s.reviewer);
  const signOut = useAuth((s) => s.signOut);
  const reduceFx = useInvestigation((s) => s.reduceFx);
  const setReduceFx = useInvestigation((s) => s.setReduceFx);
  const [err, setErr] = useState<string | null>(null);
  const [introOn, setIntroOnState] = useState(() => {
    try {
      return localStorage.getItem('innocentra.introEnabled') !== '0';
    } catch {
      return true;
    }
  });
  const setIntroOn = (v: boolean) => {
    setIntroOnState(v);
    try {
      localStorage.setItem('innocentra.introEnabled', v ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (open) probeNano().then(setNano);
  }, [open, setNano]);

  const enable = async () => {
    setErr(null);
    setProgress(0);
    try {
      await initializeLocalModel((v) => setProgress(v));
      setNano(await probeNano());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const fb = firebase();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="glass-panel fixed right-4 top-4 bottom-4 z-50 w-[min(440px,94vw)] overflow-auto rounded-2xl p-6" aria-describedby={undefined}>
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-display text-[20px]">Settings</Dialog.Title>
            <Dialog.Close className="btn-ghost rounded-lg p-1.5" aria-label="Close">
              <Icon name="close" />
            </Dialog.Close>
          </div>

          <section className="mt-6">
            <div className="eyebrow mb-2">Local AI · Gemini Nano</div>
            <div className="solid-panel rounded-xl p-4">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: nano === 'available' ? 'var(--green)' : nano === 'checking' ? 'var(--muted)' : 'var(--amber)' }} />
                <span className="font-medium" data-testid="nano-state">
                  {nano === 'checking' ? 'Checking…' : explainProbe(nano)}
                </span>
              </div>
              {progress != null && (
                <div className="mt-3">
                  <div className="h-1.5 overflow-hidden rounded bg-white/10">
                    <div className="h-full bg-[var(--green)] transition-all" style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                  <div className="mono mt-1 text-[11px] text-[var(--muted)]">Downloading model · {Math.round(progress * 100)}% (reported by Chrome)</div>
                </div>
              )}
              {(nano === 'downloadable' || nano === 'downloading') && (
                <button className="btn btn-primary mt-3" disabled={!isFirebaseConfigured || progress != null} onClick={enable}>
                  Enable local AI
                </button>
              )}
              {(nano === 'no-api' || nano === 'unavailable') && (
                <ol className="mt-3 list-decimal space-y-1 pl-5 text-[12.5px] text-[var(--muted)]">
                  <li>Use Chrome Desktop 139 or newer.</li>
                  <li>
                    Enable <span className="mono text-white">chrome://flags/#prompt-api-for-gemini-nano-multimodal-input</span>
                  </li>
                  <li>Restart Chrome, then return here and click “Enable local AI”.</li>
                </ol>
              )}
              {err && <div className="mt-2 text-[12px] text-[var(--red)]">{err}</div>}
              <p className="mt-3 text-[12px] text-[var(--muted)]">
                Per-document summaries and extraction run on this device when Nano is ready. Cross-document tasks use the cloud, and only after you approve the passages in the Privacy Gate.
              </p>
            </div>
          </section>

          <AiSelfTest />

          <section className="mt-6">
            <div className="eyebrow mb-2">Backend</div>
            <div className="solid-panel space-y-1.5 rounded-xl p-4 text-[13px]">
              <Row k="Firebase project" v={isFirebaseConfigured ? (fb?.app.options.projectId ?? '—') : 'not configured'} ok={isFirebaseConfigured} />
              <Row k="App Check" v={fb?.appCheck ?? 'off'} ok={fb?.appCheck !== 'off' && !!fb} />
              <Row k="Cloud model" v={isFirebaseConfigured ? cloudModel() : '—'} ok={isFirebaseConfigured} />
              <Row k="Remote Config" v={isFirebaseConfigured ? `${remoteConfigStatus()} · Nano limit ${localCharLimit()} chars` : '—'} ok={remoteConfigStatus() === 'fetched'} />
              <Row k="Decisions stored in" v={fb && reviewer?.mode === 'firebase' ? 'Firestore (append-only) + device' : 'this device (IndexedDB)'} ok />
              <Row k="Case text stored in" v="this device only" ok />
              {!isFirebaseConfigured && (
                <p className="pt-2 text-[12px] text-[var(--amber)]">
                  AI routes are disabled until a Firebase project is configured (.env). Deterministic rules, review and reports work fully offline.
                </p>
              )}
            </div>
          </section>

          <section className="mt-6">
            <div className="eyebrow mb-2">Experience</div>
            <label className="solid-panel flex cursor-pointer items-center justify-between rounded-xl p-4 text-[13px]">
              <span>
                Reduce visual effects
                <span className="block text-[12px] text-[var(--muted)]">No particles, camera travel or parallax; 2D graph by default.</span>
              </span>
              <input type="checkbox" checked={reduceFx} onChange={(e) => setReduceFx(e.target.checked)} className="h-4 w-4 accent-[#58D8FF]" />
            </label>
            <label className="solid-panel mt-2 flex cursor-pointer items-center justify-between rounded-xl p-4 text-[13px]">
              <span>
                Play cinematic intro at launch
                <span className="block text-[12px] text-[var(--muted)]">Every time the app opens. Skip anytime with Esc.</span>
              </span>
              <input type="checkbox" checked={introOn} onChange={(e) => setIntroOn(e.target.checked)} className="h-4 w-4 accent-[#58D8FF]" data-testid="intro-toggle" />
            </label>
            <button className="btn mt-2" onClick={() => location.reload()}>
              Replay intro now
            </button>
          </section>

          <section className="mt-6">
            <div className="eyebrow mb-2">Reviewer</div>
            <div className="solid-panel flex items-center justify-between rounded-xl p-4 text-[13px]">
              <span>
                {reviewer?.name}
                <span className="mono block text-[11px] text-[var(--muted)]">
                  {reviewer?.provider} · {reviewer?.uid.slice(0, 12)}
                </span>
              </span>
              <button className="btn" onClick={() => signOut()}>
                Sign out
              </button>
            </div>
          </section>
          <p className="mt-6 text-[11.5px] leading-relaxed text-[var(--muted)]">
            Decision support only. Outputs require independent verification by a qualified legal professional. Not legal advice.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Row({ k, v, ok }: { k: string; v: string; ok: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-[var(--muted)]">{k}</span>
      <span className="mono text-right text-[12px]" style={{ color: ok ? 'var(--text)' : 'var(--amber)' }}>
        {v}
      </span>
    </div>
  );
}

function AiSelfTest() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ local?: SelfTestResult; cloud?: SelfTestResult }>({});
  const run = async () => {
    setBusy(true);
    setRes({});
    const [local, cloud] = await Promise.all([testLocal(), testCloud()]);
    setRes({ local, cloud });
    setBusy(false);
  };
  const line = (label: string, color: string, r?: SelfTestResult, id?: string) => (
    <div className="flex items-start gap-3 rounded-xl bg-black/30 p-3" data-testid={id}>
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: r ? (r.ok ? '#22c55e33' : '#ff475733') : 'rgba(255,255,255,.06)', color: r ? (r.ok ? '#4cff3a' : '#ff6b75') : '#a1a1b0' }}>
        {r ? (r.ok ? '✓' : '✕') : '·'}
      </span>
      <div className="min-w-0 text-[13px]">
        <div className="font-semibold" style={{ color }}>
          {label}
          {r?.source && <span className="mono ml-2 text-[10.5px] text-[#c9c9d4]">inferenceSource = {r.source}</span>}
          {r?.ms != null && <span className="mono ml-2 text-[10.5px] text-[var(--muted)]">{r.ms} ms</span>}
        </div>
        <div className="break-words text-[12px] text-[#b4b4c2]">{r ? r.detail : busy ? 'testing…' : 'not tested yet'}</div>
      </div>
    </div>
  );
  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <div className="eyebrow">AI check · both lanes</div>
        <button className="btn btn-primary py-1.5 text-[12.5px]" onClick={run} disabled={busy} data-testid="ai-selftest">
          {busy ? 'Testing…' : 'Test AI now'}
        </button>
      </div>
      <div className="space-y-2">
        {line('On-device · Gemini Nano (ONLY_ON_DEVICE)', '#4cff3a', res.local, 'selftest-local')}
        {line('Cloud · Gemini via Firebase AI Logic (ONLY_IN_CLOUD)', '#60a5fa', res.cloud, 'selftest-cloud')}
      </div>
      <p className="mt-2 text-[11.5px] text-[var(--muted)]">Sends a one-word test prompt only. No case text leaves the device.</p>
    </section>
  );
}
