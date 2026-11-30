import type { CaseRecord, Passage } from '@/core/types';
import { locate, normalise } from '@/core/verifier';
import { db, nowIso, uid } from '@/data/db';
import { isFirebaseConfigured } from '@/services/firebase';
import { askTopK, localCharLimit } from '@/services/remoteConfig';
import { useRuntime } from '@/store/runtime.store';
import { textModel, type Mode } from './hybrid';
import { explainProbe, probeNano } from './probe';
import { classifyError } from './router';

/**
 * "Ask the case": grounded question answering with hybrid inference and streamed output.
 *  - scope "relevant": the top-k passages for the question (short → Gemini Nano on device)
 *  - scope "case":     every passage in the case (long → handed to Gemini in the cloud)
 * Privacy mode decides how the SDK is used:
 *  auto       → PREFER_ON_DEVICE for short context, PREFER_IN_CLOUD for long context
 *  ask        → ONLY_ON_DEVICE when Nano is ready and the context fits; otherwise Privacy Gate → PREFER_IN_CLOUD
 *  local_only → ONLY_ON_DEVICE or a stated refusal
 * Every quote in the answer is checked against the cited passage before it is shown as verified.
 */

const STOP = new Set('the a an and or of to in on at for by with from was were is are be been did does do what who when where why how which that this it its as about any there their they he she his her them than then into not no'.split(' '));
const terms = (s: string) => normalise(s).toLowerCase().split(/[^a-z0-9:]+/).filter((w) => w.length > 2 && !STOP.has(w));

/** BM25-lite retrieval over the case's passages (runs on device, no model needed). */
export function retrieve(question: string, passages: Passage[], k: number): Passage[] {
  const q = [...new Set(terms(question))];
  if (!q.length) return passages.slice(0, k);
  const docs = passages.map((p) => terms(p.text));
  const df = new Map<string, number>();
  docs.forEach((d) => new Set(d).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const avg = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, docs.length);
  const scored = passages.map((p, i) => {
    const d = docs[i];
    let score = 0;
    for (const t of q) {
      const tf = d.filter((w) => w === t || (t.length > 4 && w.startsWith(t.slice(0, -1)))).length;
      if (!tf) continue;
      const idf = Math.log(1 + (passages.length - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (d.length / avg)));
    }
    return { p, score };
  });
  const hits = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return (hits.length ? hits.map((x) => x.p) : passages).slice(0, k);
}

export const ASK_SYSTEM =
  'You help a defence-side legal reviewer understand case material. Answer ONLY from the passages provided. ' +
  'Never assess guilt, innocence, credibility or truthfulness and never predict outcomes. ' +
  'After every factual sentence, cite the passage id in square brackets, e.g. [WS-01·p1·¶2], and quote the supporting words exactly in double quotes. ' +
  'If the passages do not answer the question, reply exactly: Not in the provided materials.';

export function buildAskPrompt(question: string, passages: Passage[]) {
  return `PASSAGES:\n${passages.map((p) => `[${p.id}] ${p.text}`).join('\n')}\n\nQUESTION: ${question}\n\nAnswer in 2-5 short sentences with citations and exact quotes.`;
}

export interface CitationCheck {
  ids: string[]; // cited passage ids that exist in the case
  unknownIds: string[]; // cited ids that do not exist
  quotes: { text: string; verified: boolean; passageId?: string }[];
}

/** Checks every [id] and "quote" in an answer against the passages actually provided. */
export function checkCitations(answer: string, provided: Passage[]): CitationCheck {
  const byId = new Map(provided.map((p) => [p.id, p]));
  const cited = [...answer.matchAll(/\[([A-Z0-9-]+·p\d+·¶\d+)\]/g)].map((m) => m[1]);
  const ids = [...new Set(cited.filter((id) => byId.has(id)))];
  const unknownIds = [...new Set(cited.filter((id) => !byId.has(id)))];
  const quotes = [...answer.matchAll(/["“]([^"”]{6,})["”]/g)].map((m) => {
    const text = m[1].trim();
    const where = (ids.length ? ids.map((i) => byId.get(i)!) : provided).find((p) => locate(p.text, text));
    return { text, verified: !!where, passageId: where?.id };
  });
  return { ids, unknownIds, quotes };
}

export interface AskRoute {
  sdkMode: 'ONLY_ON_DEVICE' | 'PREFER_ON_DEVICE' | 'PREFER_IN_CLOUD';
  reason: string;
}

export type AskOutcome =
  | { status: 'ok'; text: string; source: 'on_device' | 'in_cloud'; route: AskRoute; passages: Passage[]; check: CitationCheck; ms: number }
  | { status: 'skipped' | 'failed' | 'queued'; reason: string };

/** Pure routing decision (unit-tested). */
export function decideAskRoute(args: { privacyMode: CaseRecord['privacyMode']; nanoReady: boolean; nanoWhy: string; promptChars: number; limit: number; online: boolean }):
  | { kind: 'run'; mode: Mode; route: AskRoute; needsGate: boolean }
  | { kind: 'stop'; status: 'skipped' | 'queued'; reason: string } {
  const { privacyMode, nanoReady, nanoWhy, promptChars, limit, online } = args;
  const fits = promptChars <= limit;
  const long = `long context (${promptChars.toLocaleString()} chars > ${limit.toLocaleString()} on-device limit)`;
  if (privacyMode === 'local_only') {
    if (!nanoReady) return { kind: 'stop', status: 'skipped', reason: `${nanoWhy} · Local-only mode: cloud disabled` };
    if (!fits) return { kind: 'stop', status: 'skipped', reason: `${long} · Local-only mode: ask about relevant passages instead` };
    return { kind: 'run', mode: 'local', route: { sdkMode: 'ONLY_ON_DEVICE', reason: 'Local-only mode · Gemini Nano' }, needsGate: false };
  }
  if (fits && nanoReady) {
    return privacyMode === 'auto'
      ? { kind: 'run', mode: 'hybrid', route: { sdkMode: 'PREFER_ON_DEVICE', reason: 'Short context · Nano ready' }, needsGate: false }
      : { kind: 'run', mode: 'local', route: { sdkMode: 'ONLY_ON_DEVICE', reason: 'Short context · Nano ready · nothing leaves this device' }, needsGate: false };
  }
  if (!online) {
    if (nanoReady && !fits) return { kind: 'stop', status: 'queued', reason: `Offline and ${long}: ask about relevant passages to stay on device` };
    return { kind: 'stop', status: 'queued', reason: `Offline · ${nanoWhy}` };
  }
  if (privacyMode === 'auto')
    return fits
      ? { kind: 'run', mode: 'hybrid', route: { sdkMode: 'PREFER_ON_DEVICE', reason: `${nanoWhy} · SDK falls back to the cloud` }, needsGate: false }
      : { kind: 'run', mode: 'cloud', route: { sdkMode: 'PREFER_IN_CLOUD', reason: `${long} → cloud` }, needsGate: false };
  return { kind: 'run', mode: 'cloud', route: { sdkMode: 'PREFER_IN_CLOUD', reason: fits ? nanoWhy : long }, needsGate: true };
}

export async function askCase(
  c: CaseRecord,
  question: string,
  scope: 'relevant' | 'case',
  allPassages: Passage[],
  onToken: (textSoFar: string, route: AskRoute) => void,
): Promise<AskOutcome> {
  const ledger = (e: { inferenceSource: 'on_device' | 'in_cloud' | 'none'; outcome: 'ok' | 'failed' | 'skipped' | 'queued'; reason: string; ms: number; passagesSent?: number }) =>
    db.ledger.add({ id: uid(), caseId: c.id, at: nowIso(), task: 'Ask the case', requestedLane: scope === 'case' ? 'cloud' : 'local', ...e });
  if (!isFirebaseConfigured) {
    const reason = 'AI not configured: add your Firebase project to .env (see README)';
    await ledger({ inferenceSource: 'none', outcome: 'skipped', reason, ms: 0 });
    return { status: 'skipped', reason };
  }
  const sorted = [...allPassages].sort((a, b) => a.documentId.localeCompare(b.documentId) || a.page - b.page || a.para - b.para);
  let passages = scope === 'case' ? sorted : retrieve(question, sorted, askTopK());
  const nano = await probeNano();
  useRuntime.getState().setNano(nano);
  const decision = decideAskRoute({
    privacyMode: c.privacyMode,
    nanoReady: nano === 'available',
    nanoWhy: explainProbe(nano),
    promptChars: buildAskPrompt(question, passages).length,
    limit: localCharLimit(),
    online: navigator.onLine,
  });
  if (decision.kind === 'stop') {
    await ledger({ inferenceSource: 'none', outcome: decision.status, reason: decision.reason, ms: 0 });
    return { status: decision.status, reason: decision.reason };
  }
  if (decision.needsGate) {
    const selected = await useRuntime.getState().openGate({ task: 'ask', title: 'Ask the case', reason: decision.route.reason, passages });
    if (!selected?.length) {
      const reason = 'Reviewer declined to send passages to the cloud';
      await ledger({ inferenceSource: 'none', outcome: 'skipped', reason, ms: 0 });
      return { status: 'skipped', reason };
    }
    passages = selected;
  }
  const t0 = performance.now();
  const rt = useRuntime.getState();
  rt.setRunning({ mode: decision.mode, since: Date.now() });
  try {
    const model = textModel(decision.mode, ASK_SYSTEM);
    const res = await model.generateContentStream(buildAskPrompt(question, passages));
    let text = '';
    for await (const chunk of res.stream) {
      text += chunk.text();
      onToken(text, decision.route);
    }
    const final = await res.response;
    const source = final.inferenceSource ?? (decision.mode === 'local' ? 'on_device' : 'in_cloud');
    const ms = Math.round(performance.now() - t0);
    rt.setLastRoute({ source, task: 'Ask the case', ms });
    await ledger({ inferenceSource: source, outcome: 'ok', reason: `${decision.route.sdkMode} · ${decision.route.reason}`, ms, passagesSent: source === 'in_cloud' ? passages.length : undefined });
    return { status: 'ok', text, source, route: decision.route, passages, check: checkCitations(text, passages), ms };
  } catch (e) {
    const reason = classifyError(e);
    await ledger({ inferenceSource: 'none', outcome: 'failed', reason, ms: Math.round(performance.now() - t0) });
    return { status: 'failed', reason };
  } finally {
    rt.setRunning(null);
  }
}
