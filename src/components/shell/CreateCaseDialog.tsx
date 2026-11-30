import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { createCase } from '@/services/intake';
import { CASE_TYPES } from '@/caseTypes';
import type { CaseType, PrivacyMode } from '@/core/types';
import { ArtIcon, type ArtIconName } from '@/components/shared/ArtIcon';
import { Icon } from '@/components/shared/Icon';
import { ScalesMark } from '@/components/shared/Mark';
import { AI_MODE_ORDER, AI_MODES } from '@/components/shared/aiModes';

const EMPTY = { title: '', caseRef: '', caseType: 'robbery' as CaseType, jurisdiction: '', year: String(new Date().getFullYear()), tagline: '', workingTheory: '', mode: 'ask' as PrivacyMode };

function Field({ art, children }: { art: ArtIconName; children: React.ReactNode }) {
  return (
    <div className="group flex items-center gap-3 rounded-2xl bg-[rgba(10,10,20,.65)] px-3 ring-1 ring-white/10 transition focus-within:ring-2 focus-within:ring-[#7c5cff] focus-within:shadow-[0_0_30px_rgba(124,92,255,.35)]">
      <ArtIcon name={art} size={30} />
      {children}
    </div>
  );
}
const input = 'w-full bg-transparent py-3.5 text-[15px] text-white outline-none placeholder:text-[#8f8fa3]';

/** Unlimited new cases. Same data structures and screens as the sample cases. */
export function CreateCaseDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 max-h-[94vh] w-[min(1080px,96vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[32px] ring-1 ring-[rgba(251,191,36,.35)] shadow-[0_0_0_1px_rgba(124,92,255,.25),0_40px_140px_rgba(124,92,255,.35),0_0_80px_rgba(251,191,36,.15)]"
          aria-describedby={undefined}
          data-testid="create-case"
        >
          <div className="grid grid-cols-1 bg-[#0b0b16] md:grid-cols-[380px_1fr]">
            {/* art panel */}
            <div className="relative hidden min-h-[640px] overflow-hidden md:block">
              <img src="/brand/art/justice.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,22,.85)_0%,rgba(11,11,22,.1)_30%,rgba(11,11,22,.1)_60%,rgba(11,11,22,.95)_100%)]" />
              <div className="absolute inset-y-0 right-0 w-24 bg-gradient-to-r from-transparent to-[#0b0b16]" />
              <svg className="absolute inset-0 h-full w-full" viewBox="0 0 380 640" preserveAspectRatio="none" aria-hidden>
                <defs>
                  <linearGradient id="cc-gold" x1="0" x2="1">
                    <stop offset="0" stopColor="#ffe58a" />
                    <stop offset=".5" stopColor="#fbbf24" />
                    <stop offset="1" stopColor="#7c5cff" />
                  </linearGradient>
                </defs>
                <path d="M-20 520 C 120 470, 260 560, 400 470" fill="none" stroke="url(#cc-gold)" strokeWidth="3" opacity=".9" />
                <path d="M-20 545 C 140 500, 250 600, 400 510" fill="none" stroke="url(#cc-gold)" strokeWidth="1.2" opacity=".6" />
              </svg>
              <div className="absolute left-7 top-7 flex items-center gap-3">
                <ScalesMark size={48} />
                <div>
                  <div className="font-display text-[24px] font-bold leading-none tracking-[.02em]">
                    INNO<span className="text-gold">CENTRA</span>
                  </div>
                  <div className="mt-1 text-[12px] italic text-[#e4e4ec]">Review. Uncover. Ensure justice.</div>
                </div>
              </div>
              <div className="absolute bottom-7 left-7 right-7 flex items-center gap-3">
                <ArtIcon name="shield" size={46} />
                <div className="text-[15px] font-semibold leading-snug">
                  AI-powered case review
                  <br />
                  <span className="text-gold">for a fairer tomorrow</span>
                </div>
              </div>
            </div>

            {/* form */}
            <form
              className="relative max-h-[94vh] space-y-3 overflow-y-auto p-7 md:p-9"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const c = await createCase({
                  title: form.title,
                  caseRef: form.caseRef || 'Unnumbered',
                  caseType: form.caseType,
                  jurisdiction: form.jurisdiction || 'Not stated',
                  workingTheory: form.workingTheory,
                  isSynthetic: form.mode === 'auto',
                  privacyMode: form.mode,
                  tagline: form.tagline || undefined,
                  location: form.jurisdiction || undefined,
                  year: form.year || undefined,
                });
                setBusy(false);
                setForm(EMPTY);
                onOpenChange(false);
                onCreated(c.id);
              }}
            >
              <div className="pointer-events-none absolute right-0 top-0 h-40 w-72 bg-[radial-gradient(closest-side,rgba(124,92,255,.35),transparent)]" />
              <div className="relative mb-4 flex items-center gap-4">
                <span className="relative">
                  <ArtIcon name="doc" size={60} glow="rgba(124,92,255,.7)" />
                  <span className="absolute -bottom-1.5 -right-1.5 grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-[#7c5cff] to-[#3b82f6] text-[18px] font-bold text-white ring-2 ring-[#0b0b16]">+</span>
                </span>
                <Dialog.Title className="font-display text-[clamp(26px,2.6vw,36px)] font-bold">
                  Create a <span className="text-gold">New Case</span>
                </Dialog.Title>
                <Dialog.Close className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-white/5 text-[#c9c9d4] hover:bg-white/15" aria-label="Close">
                  <Icon name="close" size={16} />
                </Dialog.Close>
              </div>
              <div className="h-px bg-gradient-to-r from-transparent via-[#fbbf24aa] to-transparent" />

              <Field art="evidence">
                <input className={input} placeholder="Case title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="new-case-title" />
              </Field>
              <Field art="doc">
                <input className={input} placeholder="One-line summary (optional)" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field art="shield">
                  <input className={input} placeholder="Case reference" value={form.caseRef} onChange={(e) => setForm({ ...form, caseRef: e.target.value })} />
                </Field>
                <Field art="map">
                  <input className={input} placeholder="Jurisdiction" value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} />
                </Field>
                <Field art="scales">
                  <select className={`${input} cursor-pointer [&>option]:bg-[#16161c]`} value={form.caseType} onChange={(e) => setForm({ ...form, caseType: e.target.value as CaseType })} aria-label="Case type">
                    {(Object.keys(CASE_TYPES) as CaseType[]).map((k) => (
                      <option key={k} value={k}>
                        {CASE_TYPES[k].label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field art="info">
                  <input className={input} placeholder="Year" inputMode="numeric" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
                </Field>
              </div>
              <div className="group flex gap-3 rounded-2xl bg-[rgba(10,10,20,.65)] px-3 pt-3 ring-1 ring-white/10 transition focus-within:ring-2 focus-within:ring-[#7c5cff]">
                <ArtIcon name="story" size={30} />
                <textarea className={`${input} !pt-1 min-h-[92px] resize-y`} placeholder="Original investigation theory (Fairness Review tests the evidence against it)" value={form.workingTheory} onChange={(e) => setForm({ ...form, workingTheory: e.target.value })} data-testid="new-case-theory" />
              </div>

              <div>
                <div className="mb-2 mt-1 text-[12px] font-semibold uppercase tracking-[.14em] text-[var(--muted)]">AI mode</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="AI mode">
                  {AI_MODE_ORDER.map((k) => {
                    const m = AI_MODES[k];
                    const on = form.mode === k;
                    return (
                      <motion.button
                        type="button"
                        key={k}
                        whileHover={{ y: -2 }}
                        onClick={() => setForm({ ...form, mode: k })}
                        role="radio"
                        aria-checked={on}
                        title={m.line}
                        className="flex items-center gap-2.5 rounded-2xl p-3 text-left transition"
                        style={on ? { background: `linear-gradient(130deg, ${m.color}40, ${m.color}10)`, boxShadow: `inset 0 0 0 1.5px ${m.color}, 0 8px 26px ${m.color}33` } : { background: 'rgba(255,255,255,.04)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}
                        data-testid={`new-case-mode-${k}`}
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: `${m.color}30`, color: m.color }}>
                          <Icon name={m.icon} size={17} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-semibold">{m.label}</span>
                          <span className="line-clamp-2 block text-[11px] leading-snug text-[#a1a1b0]">{m.line}</span>
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-3">
                <Dialog.Close className="inline-flex items-center gap-2 rounded-full bg-white/[.06] px-6 py-3 text-[15px] font-medium ring-1 ring-white/15 hover:bg-white/10" type="button">
                  <Icon name="close" size={15} /> Cancel
                </Dialog.Close>
                <button
                  className="inline-flex items-center gap-2 rounded-full bg-[linear-gradient(100deg,#7c3aed,#4f46e5_40%,#f59e0b)] px-7 py-3 text-[15px] font-semibold text-white shadow-[0_0_0_1px_rgba(251,191,36,.6),0_10px_40px_rgba(124,58,237,.5),0_0_30px_rgba(245,158,11,.35)] transition hover:brightness-110 disabled:opacity-50"
                  disabled={busy}
                  data-testid="create-case-submit"
                >
                  + Create and add evidence →
                </button>
              </div>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
