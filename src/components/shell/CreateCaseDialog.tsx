import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { createCase } from '@/services/intake';
import { CASE_TYPES } from '@/caseTypes';
import type { CaseType } from '@/core/types';
import { CasePoster } from '@/components/art/CasePoster';

const EMPTY = { title: '', caseRef: '', caseType: 'robbery' as CaseType, jurisdiction: '', location: '', year: String(new Date().getFullYear()), tagline: '', workingTheory: '', synthetic: true };

/** Unlimited new cases. They use exactly the same data structures and screens as the sample cases. */
export function CreateCaseDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="glass fixed left-1/2 top-1/2 z-50 w-[min(760px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl" aria-describedby={undefined} data-testid="create-case">
          <div className="grid grid-cols-1 md:grid-cols-[260px_1fr]">
            <div className="relative hidden md:block">
              <CasePoster theme="network" seed={form.title || 'new'} className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-x-5 bottom-5">
                <div className="eyebrow" style={{ color: CASE_TYPES[form.caseType].accent }}>
                  {CASE_TYPES[form.caseType].label}
                </div>
                <div className="font-display mt-1 text-[22px] leading-tight">{form.title || 'Untitled case'}</div>
                <div className="mt-1 text-[12px] text-[var(--muted)]">{form.tagline || 'Your case, your evidence.'}</div>
              </div>
            </div>
            <form
              className="space-y-3 p-7"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const c = await createCase({
                  title: form.title,
                  caseRef: form.caseRef || 'Unnumbered',
                  caseType: form.caseType,
                  jurisdiction: form.jurisdiction || 'Not stated',
                  workingTheory: form.workingTheory,
                  isSynthetic: form.synthetic,
                  tagline: form.tagline || undefined,
                  location: form.location || undefined,
                  year: form.year || undefined,
                });
                setBusy(false);
                setForm(EMPTY);
                onOpenChange(false);
                onCreated(c.id);
              }}
            >
              <Dialog.Title className="font-display text-[24px]">Create a new case</Dialog.Title>
              <input className="field" placeholder="Case title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="new-case-title" />
              <input className="field" placeholder="One-line summary (optional)" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <input className="field" placeholder="Case reference" value={form.caseRef} onChange={(e) => setForm({ ...form, caseRef: e.target.value })} />
                <select className="field" value={form.caseType} onChange={(e) => setForm({ ...form, caseType: e.target.value as CaseType })}>
                  {(Object.keys(CASE_TYPES) as CaseType[]).map((k) => (
                    <option key={k} value={k}>
                      {CASE_TYPES[k].label}
                    </option>
                  ))}
                </select>
                <input className="field" placeholder="Jurisdiction" value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} />
                <input className="field" placeholder="Year" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
              </div>
              <textarea className="field min-h-[84px]" placeholder="Original investigation theory (Fairness Review tests the evidence against it)" value={form.workingTheory} onChange={(e) => setForm({ ...form, workingTheory: e.target.value })} data-testid="new-case-theory" />
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
                <input type="checkbox" checked={form.synthetic} onChange={(e) => setForm({ ...form, synthetic: e.target.checked })} /> Synthetic / approved material only
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <Dialog.Close className="btn" type="button">
                  Cancel
                </Dialog.Close>
                <button className="btn btn-primary" disabled={busy} data-testid="create-case-submit">
                  Create and add evidence →
                </button>
              </div>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
