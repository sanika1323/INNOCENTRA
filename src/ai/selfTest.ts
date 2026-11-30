import { getGenerativeModel, InferenceMode } from 'firebase/ai';
import { firebase } from '@/services/firebase';
import { cloudModel } from '@/services/remoteConfig';
import { explainProbe, probeNano, TEXT_IO } from './probe';
import { classifyError } from './router';

export interface SelfTestResult {
  ok: boolean;
  source?: 'on_device' | 'in_cloud';
  ms?: number;
  detail: string;
}

const PROMPT = 'Reply with exactly one word: READY';

/**
 * One-click check of both lanes, independent of any case (no case text is sent):
 *  on-device → ONLY_ON_DEVICE (Gemini Nano in Chrome)
 *  cloud     → ONLY_IN_CLOUD (Gemini via Firebase AI Logic, behind App Check)
 */
export async function testLocal(): Promise<SelfTestResult> {
  const fb = firebase();
  if (!fb) return { ok: false, detail: 'Firebase not configured (.env)' };
  const nano = await probeNano();
  if (nano !== 'available') return { ok: false, detail: explainProbe(nano) };
  const t0 = performance.now();
  try {
    const m = getGenerativeModel(fb.ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: { createOptions: { ...TEXT_IO, temperature: 0.1, topK: 1 } } });
    const r = await m.generateContent(PROMPT);
    return { ok: true, source: r.response.inferenceSource ?? 'on_device', ms: Math.round(performance.now() - t0), detail: r.response.text().trim().slice(0, 40) };
  } catch (e) {
    return { ok: false, ms: Math.round(performance.now() - t0), detail: classifyError(e) };
  }
}

export async function testCloud(): Promise<SelfTestResult> {
  const fb = firebase();
  if (!fb) return { ok: false, detail: 'Firebase not configured (.env)' };
  if (!navigator.onLine) return { ok: false, detail: 'Offline' };
  const t0 = performance.now();
  try {
    const m = getGenerativeModel(fb.ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: cloudModel(), generationConfig: { temperature: 0 } } });
    const r = await m.generateContent(PROMPT);
    return { ok: true, source: r.response.inferenceSource ?? 'in_cloud', ms: Math.round(performance.now() - t0), detail: `${cloudModel()} · "${r.response.text().trim().slice(0, 30)}"` };
  } catch (e) {
    return { ok: false, ms: Math.round(performance.now() - t0), detail: classifyError(e) };
  }
}
