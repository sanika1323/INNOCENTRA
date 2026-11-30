import { db, nowIso, uid } from '@/data/db';
import { sha256 } from '@/core/segmenter';
import type { PrivacyMode } from '@/core/types';
import { isFirebaseConfigured } from '@/services/firebase';
import { useRuntime } from '@/store/runtime.store';
import { hybridModel } from './hybrid';
import { localCharLimit } from '@/services/remoteConfig';
import { probeNano } from './probe';
import { runTask, type RouterDeps, type RunResult } from './router';
import type { TaskSpec } from './tasks';

/** Binds the routing policy to the real browser, Firebase AI Logic, IndexedDB and the UI. */
export function liveDeps(caseId: string, privacyMode: PrivacyMode): RouterDeps {
  const rt = useRuntime.getState();
  return {
    configured: isFirebaseConfigured,
    probe: async () => {
      const s = await probeNano();
      useRuntime.getState().setNano(s);
      return s;
    },
    online: () => navigator.onLine,
    privacyMode,
    localLimit: localCharLimit(),
    callModel: async (mode, spec, prompt) => {
      const model = hybridModel(mode, spec.schemaId, spec.schema, spec.system);
      const t0 = performance.now();
      const result = await model.generateContent(prompt);
      const source = result.response.inferenceSource ?? (mode === 'local' ? 'on_device' : 'in_cloud');
      useRuntime.getState().setLastRoute({ source, task: spec.title, ms: Math.round(performance.now() - t0) });
      return { text: result.response.text(), inferenceSource: source };
    },
    gate: (req) => rt.openGate(req),
    cacheGet: async (key) => {
      const c = await db.cache.get(key);
      return c ? { value: c.value, source: c.source } : undefined;
    },
    cachePut: async (key, value, source) => {
      await db.cache.put({ key, task: 'ai', source, model: source, value, createdAt: nowIso() });
    },
    ledger: async (e) => {
      await db.ledger.add({ ...e, id: uid(), caseId, at: nowIso() });
      if (e.inferenceSource === 'cache') useRuntime.getState().setLastRoute({ source: 'cache', task: e.task, ms: 0 });
    },
    hash: sha256,
    onRunning: (running, mode) => useRuntime.getState().setRunning(running ? { mode, since: Date.now() } : null),
  };
}

export async function runLive<T>(caseId: string, privacyMode: PrivacyMode, spec: TaskSpec<T>): Promise<RunResult<T>> {
  return runTask(spec, liveDeps(caseId, privacyMode));
}
