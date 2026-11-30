import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import * as Dialog from '@radix-ui/react-dialog';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { useCases } from '@/data/hooks';
import { createCase, loadDemoCase } from '@/services/intake';
import { currentDecision } from '@/services/review';
import { useRuntime } from '@/store/runtime.store';
import { CASE_TYPES } from '@/caseTypes';
import type { CaseType } from '@/core/types';
import { Icon } from '@/components/shared/Icon';

/** Case list with case-type kits (glyph, accent, progress ring, widget order). */
export function CasesLobby() {
  const cases = useCases();
  const nav = useNavigate();
  const notify = useRuntime((s) => s.notify);
  const [loading, setLoading] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const stats = useLiveQuery(async () => {
    const out: Record<string, { docs: number; findings: number; reviewed: number }> = {};
    for (const c of await db.cases.toArray()) {
      const [docs, findings, decisions] = await Promise.all([
        db.documents.where('caseId').equals(c.id).count(),
        db.findings.where('caseId').equals(c.id).toArray(),
        db.decisions.where('caseId').equals(c.id).toArray(),
      ]);
      out[c.id] = { docs, findings: findings.length, reviewed: findings.filter((f) => currentDecision(decisions, f.id)).length };
    }
    return out;
  }, []);

  const openDemo = async () => {
    setLoading('Loading synthetic case pack…');
    try {
      const c = await loadDemoCase((code) => setLoading(`Indexed ${code}`));
      nav(`/case/${c.id}`);
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="h-full overflow-auto">
      <div className="pointer-events-none fixed inset-0" style={{ background: 'radial-gradient(1000px 500px at 20% 0%, rgba(88,216,255,.08), transparent 60%), radial-gradient(800px 500px at 90% 90%, rgba(167,139,250,.08), transparent 60%)' }} />
      <div className="relative mx-auto max-w-6xl px-8 py-10">
        <div className="eyebrow" style={{ color: 'var(--cyan)' }}>Docket · all cases</div>
        <h1 className="font-display mt-2 text-[40px] font-medium leading-tight">Give every piece of evidence a fair review.</h1>
        <p className="mt-2 max-w-2xl text-[15px] text-[var(--muted)]">
          Open a case to enter its investigation universe. Findings are review prompts tied to exact source passages. The judgment stays with you.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={openDemo} disabled={!!loading} data-testid="open-demo">
            <Icon name="play" size={15} /> {cases?.some((c) => c.id === 'pike') ? 'Open demo case' : 'Load demo case · State v. Pike'}
          </button>
          <button className="btn" onClick={() => setNewOpen(true)}>
            <Icon name="upload" size={15} /> New case
          </button>
          {loading && <span className="mono self-center text-[12px] text-[var(--cyan)]">{loading}</span>}
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(cases ?? []).map((c, i) => {
            const kit = CASE_TYPES[c.caseType];
            const s = stats?.[c.id];
            const pct = s && s.findings ? Math.round((s.reviewed / s.findings) * 100) : 0;
            return (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -3 }}
                onClick={() => nav(`/case/${c.id}`)}
                className="glass-panel relative overflow-hidden rounded-2xl p-5 text-left"
                style={{ borderTop: `2px solid ${kit.accent}` }}
                data-testid="case-tile"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="eyebrow" style={{ color: kit.accent }}>
                      {kit.glyph} {kit.label}
                    </div>
                    <div className="font-display mt-2 text-[19px] font-medium">{c.title}</div>
                    <div className="mono mt-1 text-[11px] text-[var(--muted)]">
                      {c.caseRef} · {s?.docs ?? 0} docs · {s?.findings ?? 0} findings
                    </div>
                  </div>
                  <div className="grid h-16 w-16 place-items-center rounded-full" style={{ background: `conic-gradient(${kit.accent} ${pct}%, rgba(255,255,255,.08) 0)` }}>
                    <span className="mono grid h-12 w-12 place-items-center rounded-full bg-[var(--surface)] text-[12px]">{s?.findings ? `${pct}%` : '—'}</span>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {kit.widgetOrder.map((w) => (
                    <span key={w} className="chip">
                      {w}
                    </span>
                  ))}
                </div>
                {c.isSynthetic && <div className="mono mt-3 text-[10.5px] text-[var(--muted)]">synthetic · fictional</div>}
              </motion.button>
            );
          })}
        </div>

        <h2 className="font-display mt-14 text-[20px]">Case-type kits</h2>
        <p className="mt-1 text-[13px] text-[var(--muted)]">Each type sets the accent, glyph, widget order and review checklist for its cases.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(Object.keys(CASE_TYPES) as CaseType[]).map((k) => (
            <div key={k} className="solid-panel rounded-xl p-4" style={{ borderLeft: `3px solid ${CASE_TYPES[k].accent}` }}>
              <div className="eyebrow" style={{ color: CASE_TYPES[k].accent }}>
                {CASE_TYPES[k].glyph} {CASE_TYPES[k].label}
              </div>
              <ul className="mt-2 space-y-1 text-[12px] text-[var(--muted)]">
                {CASE_TYPES[k].checklist.map((x) => (
                  <li key={x}>· {x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <NewCaseDialog open={newOpen} onOpenChange={setNewOpen} onCreated={(id) => nav(`/case/${id}/desk`)} />
    </div>
  );
}

function NewCaseDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const [form, setForm] = useState({ title: '', caseRef: '', caseType: 'robbery' as CaseType, jurisdiction: 'Fictional', workingTheory: '', synthetic: true });
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="glass-panel fixed left-1/2 top-1/2 z-50 w-[min(560px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6" aria-describedby={undefined}>
          <Dialog.Title className="font-display text-[20px]">New case workspace</Dialog.Title>
          <form
            className="mt-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const c = await createCase({ ...form, isSynthetic: form.synthetic });
              onOpenChange(false);
              onCreated(c.id);
            }}
          >
            <input className="field" placeholder="Case title (e.g. State v. A. Example)" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input className="field" placeholder="Case reference" required value={form.caseRef} onChange={(e) => setForm({ ...form, caseRef: e.target.value })} />
              <select className="field" value={form.caseType} onChange={(e) => setForm({ ...form, caseType: e.target.value as CaseType })}>
                {(Object.keys(CASE_TYPES) as CaseType[]).map((k) => (
                  <option key={k} value={k}>
                    {CASE_TYPES[k].label}
                  </option>
                ))}
              </select>
            </div>
            <input className="field" placeholder="Jurisdiction" value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} />
            <textarea className="field min-h-[90px]" placeholder="Working theory to review against (used by the fairness review)" value={form.workingTheory} onChange={(e) => setForm({ ...form, workingTheory: e.target.value })} />
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={form.synthetic} onChange={(e) => setForm({ ...form, synthetic: e.target.checked })} /> Synthetic / fictional material
            </label>
            <p className="text-[11.5px] text-[var(--amber)]">Do not upload real identifiable case files to a demo deployment.</p>
            <div className="flex justify-end gap-2">
              <Dialog.Close className="btn" type="button">
                Cancel
              </Dialog.Close>
              <button className="btn btn-primary">Create</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
