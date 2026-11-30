import type { LedgerEntry, Passage, PrivacyMode } from '@/core/types';
import type { TaskSpec } from './tasks';
import { estimateTokens } from './tasks';
import { explainProbe, type NanoState } from './probe';

/**
 * The routing policy. Pure and dependency-injected so it is unit-tested without a browser.
 *  local task → Nano if ready → else explain why → (privacy mode permitting) Privacy Gate → cloud
 *  cloud task → offline? degrade to Nano if ready, else queue → Privacy Gate → cloud
 * The route shown to the user is always the SDK's own inferenceSource, never our guess.
 */

export interface GateRequest {
  task: string;
  title: string;
  reason: string; // why not local
  passages: Passage[];
}

export interface ModelCall {
  text: string;
  inferenceSource: 'on_device' | 'in_cloud';
}

export interface RouterDeps {
  configured: boolean;
  probe: () => Promise<NanoState>;
  online: () => boolean;
  privacyMode: PrivacyMode;
  callModel: (mode: 'local' | 'cloud' | 'hybrid', spec: TaskSpec<unknown>, prompt: string) => Promise<ModelCall>;
  /** prompt length above which a task is not sent to Gemini Nano (Remote Config: local_char_limit) */
  localLimit?: number;
  gate: (req: GateRequest) => Promise<Passage[] | null>;
  cacheGet: (key: string) => Promise<{ value: unknown; source: 'on_device' | 'in_cloud' } | undefined>;
  cachePut: (key: string, value: unknown, source: 'on_device' | 'in_cloud') => Promise<void>;
  ledger: (e: Omit<LedgerEntry, 'id' | 'caseId' | 'at'>) => Promise<void>;
  hash: (s: string) => Promise<string>;
  onRunning?: (running: boolean, mode: 'local' | 'cloud' | 'hybrid') => void;
}

export type RunResult<T> =
  | { status: 'ok'; value: T; source: 'on_device' | 'in_cloud'; cached: boolean; reason: string; passagesUsed: Passage[] }
  | { status: 'skipped' | 'queued' | 'failed' | 'invalid'; reason: string };

export const LOCAL_CHAR_LIMIT = 6000;

export function classifyError(e: unknown): string {
  const err = e as { code?: string; message?: string; customErrorData?: { status?: number } };
  const msg = (err?.message || String(e)).toLowerCase();
  const status = err?.customErrorData?.status;
  if (status === 429 || /quota|resource.?exhausted|429/.test(msg)) return 'Cloud quota exceeded: try again later';
  if (/app.?check|attestation|401|403|permission/.test(msg) || status === 401 || status === 403)
    return `Rejected by App Check / permissions: ${(err?.message || String(e)).replace(/^FirebaseError:\s*/, '').slice(0, 220)}`;
  if (err?.code === 'fetch-error' || /network|failed to fetch|offline/.test(msg)) return 'Network error reaching Firebase AI Logic';
  if (err?.code === 'api-not-enabled') return 'Firebase AI Logic API not enabled for this project';
  if (err?.code === 'unsupported') return 'On-device model not available for this request';
  return `Model error: ${(err?.message || String(e)).slice(0, 140)}`;
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  return JSON.parse(t);
}

async function execOnce<T>(
  d: RouterDeps,
  mode: 'local' | 'cloud' | 'hybrid',
  spec: TaskSpec<T>,
  passages: Passage[],
): Promise<{ ok: true; value: T; source: 'on_device' | 'in_cloud'; ms: number } | { ok: false; invalid: boolean; reason: string; ms: number }> {
  const t0 = performance.now();
  let prompt = spec.build(passages);
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: ModelCall;
    try {
      d.onRunning?.(true, mode);
      res = await d.callModel(mode, spec as TaskSpec<unknown>, prompt);
    } catch (e) {
      return { ok: false, invalid: false, reason: classifyError(e), ms: performance.now() - t0 };
    } finally {
      d.onRunning?.(false, mode);
    }
    try {
      const parsed = spec.validator.safeParse(parseJson(res.text));
      if (parsed.success) return { ok: true, value: parsed.data, source: res.inferenceSource, ms: performance.now() - t0 };
    } catch {
      /* fall through to retry */
    }
    prompt = spec.build(passages) + '\n\nYour previous answer was not valid JSON for the schema. Return ONLY valid JSON.';
  }
  return { ok: false, invalid: true, reason: 'Model output failed schema validation twice', ms: performance.now() - t0 };
}

export async function runTask<T>(spec: TaskSpec<T>, d: RouterDeps): Promise<RunResult<T>> {
  if (!d.configured) {
    const reason = 'AI not configured: add your Firebase project to .env (see README)';
    await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: 'skipped', reason, ms: 0 });
    return { status: 'skipped', reason };
  }

  // Cache: same task + same passages + same schema → reuse, labelled with its original route.
  const key = await d.hash(`${spec.name}|${spec.schemaId}|${spec.build(spec.passages)}`);
  const hit = await d.cacheGet(key);
  if (hit) {
    const v = spec.validator.safeParse(hit.value);
    if (v.success) {
      const reason = `cached · originally ${hit.source === 'on_device' ? 'ON_DEVICE' : 'IN_CLOUD'}`;
      await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'cache', cachedFrom: hit.source, outcome: 'ok', reason, ms: 0 });
      return { status: 'ok', value: v.data, source: hit.source, cached: true, reason, passagesUsed: spec.passages };
    }
  }

  const nano = await d.probe();
  const inputChars = spec.build(spec.passages).length;
  const limit = d.localLimit ?? LOCAL_CHAR_LIMIT;
  let reason: string;

  // AUTO (public or synthetic material): plain SDK hybrid inference, no Privacy Gate.
  // Short inputs → PREFER_ON_DEVICE (Nano when available, otherwise the cloud); long inputs → PREFER_IN_CLOUD.
  if (d.privacyMode === 'auto') {
    if (!d.online() && (nano !== 'available' || inputChars > limit)) {
      const r = `Offline · queued until connection returns (${nano !== 'available' ? explainProbe(nano) : 'too long for on-device'})`;
      await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: 'queued', reason: r, ms: 0 });
      return { status: 'queued', reason: r };
    }
    const mode = inputChars <= limit ? 'hybrid' : 'cloud';
    const why = mode === 'hybrid' ? `Auto hybrid · PREFER_ON_DEVICE (${nano === 'available' ? 'Nano ready' : explainProbe(nano)})` : `Auto hybrid · long input (${inputChars} chars > ${limit}) → cloud`;
    const r = await execOnce(d, mode, spec, spec.passages);
    if (r.ok) {
      await d.cachePut(key, r.value, r.source);
      await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: r.source, outcome: 'ok', reason: `${why} · SDK used ${r.source === 'on_device' ? 'ON_DEVICE' : 'IN_CLOUD'}`, ms: Math.round(r.ms), passagesSent: r.source === 'in_cloud' ? spec.passages.length : undefined });
      return { status: 'ok', value: r.value, source: r.source, cached: false, reason: why, passagesUsed: spec.passages };
    }
    await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: r.invalid ? 'invalid' : 'failed', reason: r.reason, ms: Math.round(r.ms) });
    return { status: r.invalid ? 'invalid' : 'failed', reason: r.reason };
  }

  const tryLocal = async (why: string): Promise<RunResult<T> | string> => {
    if (nano !== 'available') return explainProbe(nano);
    if (inputChars > limit) return `Too long for on-device (${inputChars} chars > ${limit})`;
    const r = await execOnce(d, 'local', spec, spec.passages);
    if (r.ok) {
      await d.cachePut(key, r.value, r.source);
      await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: r.source, outcome: 'ok', reason: why, ms: Math.round(r.ms) });
      return { status: 'ok', value: r.value, source: r.source, cached: false, reason: why, passagesUsed: spec.passages };
    }
    await d.ledger({
      task: spec.title,
      requestedLane: spec.lane,
      inferenceSource: 'none',
      outcome: r.invalid ? 'invalid' : 'failed',
      reason: `On-device failed: ${r.reason}`,
      ms: Math.round(r.ms),
    });
    return `On-device failed: ${r.reason}`;
  };

  if (spec.lane === 'local') {
    const local = await tryLocal('Nano ready · single document');
    if (typeof local !== 'string') return local;
    reason = local;
  } else {
    reason = spec.whyNotLocal ?? 'cross-document task';
  }

  if (d.privacyMode === 'local_only') {
    const r = `${reason} · Local-only mode: cloud disabled`;
    await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: 'skipped', reason: r, ms: 0 });
    return { status: 'skipped', reason: r };
  }

  if (!d.online()) {
    if (spec.lane === 'cloud') {
      const local = await tryLocal('Offline · degraded to Gemini Nano');
      if (typeof local !== 'string') return local;
    }
    const r = `Offline · queued until connection returns (${reason})`;
    await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: 'queued', reason: r, ms: 0 });
    return { status: 'queued', reason: r };
  }

  const selected = await d.gate({ task: spec.name, title: spec.title, reason, passages: spec.passages });
  if (!selected || selected.length === 0) {
    const r = 'Reviewer declined to send passages to the cloud';
    await d.ledger({ task: spec.title, requestedLane: spec.lane, inferenceSource: 'none', outcome: 'skipped', reason: r, ms: 0 });
    return { status: 'skipped', reason: r };
  }

  const r = await execOnce(d, 'cloud', spec, selected);
  if (r.ok) {
    if (selected.length === spec.passages.length) await d.cachePut(key, r.value, r.source);
    await d.ledger({
      task: spec.title,
      requestedLane: spec.lane,
      inferenceSource: r.source,
      outcome: 'ok',
      reason: `${reason} · ~${estimateTokens(spec.build(selected))} tok`,
      ms: Math.round(r.ms),
      passagesSent: selected.length,
    });
    return { status: 'ok', value: r.value, source: r.source, cached: false, reason, passagesUsed: selected };
  }
  await d.ledger({
    task: spec.title,
    requestedLane: spec.lane,
    inferenceSource: 'none',
    outcome: r.invalid ? 'invalid' : 'failed',
    reason: r.reason,
    ms: Math.round(r.ms),
    passagesSent: selected.length,
  });
  return { status: r.invalid ? 'invalid' : 'failed', reason: r.reason };
}
