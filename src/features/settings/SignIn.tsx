import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '@/services/auth';
import { isFirebaseConfigured } from '@/services/firebase';
import { Mark } from '@/components/shared/Mark';

/** Reviewer identity. Firebase Auth (Google or anonymous) when configured; a named local reviewer otherwise. */
export function SignIn() {
  const { signInGoogle, signInGuest, error } = useAuth();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="relative grid h-full place-items-center overflow-hidden">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(900px 500px at 50% 40%, rgba(88,216,255,.10), transparent 70%), radial-gradient(700px 400px at 70% 70%, rgba(167,139,250,.10), transparent 70%)' }} />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="glass-panel neon-edge relative w-[min(440px,92vw)] rounded-3xl p-8">
        <div className="flex items-center gap-3">
          <Mark size={40} />
          <div>
            <div className="font-display text-[22px] font-semibold tracking-[0.2em]">INNOCENTRA</div>
            <div className="text-[12.5px] text-[var(--muted)]">Find what was overlooked. Show the source.</div>
          </div>
        </div>
        <p className="mt-6 text-[13.5px] text-[#c8d5e3]">Sign in so every review decision is recorded with who made it and when.</p>
        <form
          className="mt-5 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await signInGuest(name);
            setBusy(false);
          }}
        >
          <label className="block">
            <span className="eyebrow">Reviewer name</span>
            <input className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. A. Reviewer" required maxLength={60} data-testid="reviewer-name" />
          </label>
          <button className="btn btn-primary w-full justify-center py-2.5" disabled={busy} data-testid="sign-in">
            {isFirebaseConfigured ? 'Continue as guest reviewer' : 'Continue on this device'}
          </button>
        </form>
        {isFirebaseConfigured && (
          <button className="btn mt-2 w-full justify-center py-2.5" onClick={() => signInGoogle()}>
            Sign in with Google
          </button>
        )}
        {error && <p className="mt-3 text-[12px] text-[var(--red)]">{error}</p>}
        <p className="mt-6 text-[11.5px] leading-relaxed text-[var(--muted)]">
          {isFirebaseConfigured
            ? 'Decisions are saved to Firestore (append-only). Case text stays on this device.'
            : 'Running without a Firebase project: everything is stored on this device and AI routes are disabled.'}{' '}
          Use synthetic or approved case material only. Decision support, not legal advice.
        </p>
      </motion.div>
    </div>
  );
}
