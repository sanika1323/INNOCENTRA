import { describe, expect, it, vi } from 'vitest';
import { runTask, classifyError, type RouterDeps } from '../src/ai/router';
import { summarizeTask, fairnessTask } from '../src/ai/tasks';
import { loadPike } from './helpers';
import type { LedgerEntry } from '../src/core/types';

const { docs, passages } = loadPike();
const ws1 = docs.find((d) => d.code === 'WS-01')!;
const ws1p = passages.filter((p) => p.documentId === ws1.id);
const good = JSON.stringify({ claims: [{ text: 'Clerk was robbed', passageId: 'WS-01·p1·¶2', quote: 'told me to open the register' }] });
const caseRec = { id: 'pike', title: 'State v. Jordan Pike', caseRef: 'x', caseType: 'robbery' as const, jurisdiction: '', workingTheory: 'theory', isSynthetic: true, privacyMode: 'ask' as const, createdAt: '', updatedAt: '' };

function deps(over: Partial<RouterDeps> = {}) {
  const ledger: Omit<LedgerEntry, 'id' | 'caseId' | 'at'>[] = [];
  const cache = new Map<string, { value: unknown; source: 'on_device' | 'in_cloud' }>();
  const d: RouterDeps = {
    configured: true,
    probe: async () => 'available',
    online: () => true,
    privacyMode: 'ask',
    callModel: vi.fn(async (mode: 'local' | 'cloud' | 'hybrid') => ({ text: good, inferenceSource: (mode === 'local' ? 'on_device' : 'in_cloud') as 'on_device' | 'in_cloud' })),
    gate: vi.fn(async (req) => req.passages),
    cacheGet: async (k) => cache.get(k),
    cachePut: async (k, value, source) => void cache.set(k, { value, source }),
    ledger: async (e) => void ledger.push(e),
    hash: async (s) => String(s.length) + s.slice(0, 50),
    ...over,
  };
  return { d, ledger };
}

describe('hybrid router', () => {
  it('runs local tasks on device without opening the privacy gate', async () => {
    const { d, ledger } = deps();
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.source).toBe('on_device');
    expect(d.gate).not.toHaveBeenCalled();
    expect(ledger[0].inferenceSource).toBe('on_device');
  });
  it('falls back to cloud through the gate with a stated reason when Nano is unavailable', async () => {
    const { d, ledger } = deps({ probe: async () => 'no-api' });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(d.gate).toHaveBeenCalledOnce();
    expect(r.status).toBe('ok');
    if (r.status === 'ok') expect(r.source).toBe('in_cloud');
    expect(ledger.at(-1)!.reason).toMatch(/Prompt API/);
  });
  it('never calls the cloud in local-only mode', async () => {
    const { d } = deps({ probe: async () => 'unavailable', privacyMode: 'local_only' });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('skipped');
    expect(d.callModel).not.toHaveBeenCalled();
  });
  it('sends only the passages the reviewer approved', async () => {
    const sent: string[] = [];
    const { d } = deps({
      gate: vi.fn(async (req) => req.passages.slice(0, 2)),
      callModel: vi.fn(async (_m, _s, prompt: string) => { sent.push(prompt); return { text: JSON.stringify({ items: [] }), inferenceSource: 'in_cloud' as const }; }),
    });
    const r = await runTask(fairnessTask(caseRec, passages), d);
    expect(r.status).toBe('ok');
    const ids = passages.map((p) => p.id).filter((id) => sent[0].includes(`[${id}]`));
    expect(ids).toHaveLength(2);
  });
  it('skips the cloud entirely when the reviewer declines', async () => {
    const { d } = deps({ gate: vi.fn(async () => null) });
    const r = await runTask(fairnessTask(caseRec, passages), d);
    expect(r.status).toBe('skipped');
    expect(d.callModel).not.toHaveBeenCalled();
  });
  it('queues cloud work offline when Nano is not ready', async () => {
    const { d } = deps({ online: () => false, probe: async () => 'downloadable' });
    expect((await runTask(fairnessTask(caseRec, passages), d)).status).toBe('queued');
  });
  it('retries once on invalid JSON then reports invalid', async () => {
    const { d, ledger } = deps({ privacyMode: 'local_only', callModel: vi.fn(async () => ({ text: '{"nope":1}', inferenceSource: 'on_device' as const })) });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(d.callModel).toHaveBeenCalledTimes(2);
    expect(r.status).not.toBe('ok');
    expect(ledger.some((e) => e.outcome === 'invalid')).toBe(true);
  });
  it('reuses cache and labels the original route', async () => {
    const { d, ledger } = deps();
    await runTask(summarizeTask(ws1, ws1p), d);
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status === 'ok' && r.cached).toBe(true);
    expect(ledger.at(-1)!.reason).toBe('cached · originally ON_DEVICE');
  });
  it('is honest when Firebase is not configured', async () => {
    const { d } = deps({ configured: false });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('skipped');
    expect(d.callModel).not.toHaveBeenCalled();
  });
  it('classifies quota and App Check errors', () => {
    expect(classifyError(new Error('429 Resource exhausted'))).toMatch(/quota/);
    expect(classifyError(new Error('App Check token invalid'))).toMatch(/App Check/);
  });

  it('auto mode uses PREFER_ON_DEVICE for short inputs and never opens the gate', async () => {
    const { d, ledger } = deps({ privacyMode: 'auto', callModel: vi.fn(async () => ({ text: good, inferenceSource: 'on_device' as const })) });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('ok');
    expect((d.callModel as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('hybrid');
    expect(d.gate).not.toHaveBeenCalled();
    expect(ledger[0].reason).toMatch(/PREFER_ON_DEVICE[\s\S]*SDK used ON_DEVICE/);
  });
  it('auto mode hands long inputs to the cloud (Remote Config limit)', async () => {
    const { d, ledger } = deps({ privacyMode: 'auto', localLimit: 50 });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('ok');
    expect((d.callModel as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe('cloud');
    expect(d.gate).not.toHaveBeenCalled();
    expect(ledger[0].inferenceSource).toBe('in_cloud');
  });
  it('auto mode offline without Nano queues instead of failing', async () => {
    const { d } = deps({ privacyMode: 'auto', online: () => false, probe: async () => 'no-api' });
    const r = await runTask(summarizeTask(ws1, ws1p), d);
    expect(r.status).toBe('queued');
  });
});
