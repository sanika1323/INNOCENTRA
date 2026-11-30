import { getGenerativeModel, InferenceMode, type GenerativeModel } from 'firebase/ai';
import { firebase } from '@/services/firebase';
import { cloudModel } from '@/services/remoteConfig';
import { TEXT_IO } from './probe';

/**
 * Firebase AI Logic hybrid models (SDK ≥ 12.5, verified against firebase/ai typings):
 *  - local:  ONLY_ON_DEVICE so a failure is explicit and the UI can explain it before offering cloud.
 *  - cloud:  PREFER_IN_CLOUD so a cloud outage can degrade to Gemini Nano.
 *  - hybrid: PREFER_ON_DEVICE (the SDK picks Nano when available, otherwise the cloud). Used only when
 *            the case's privacy mode is "auto", i.e. public or synthetic material.
 * The same JSON schema is passed to both paths (responseConstraint / responseJsonSchema).
 */

export type JsonSchema = Record<string, unknown>;
export type Mode = 'local' | 'cloud' | 'hybrid';

const cache = new Map<string, GenerativeModel>();

export function hybridModel(mode: Mode, schemaId: string, schema: JsonSchema, systemInstruction: string): GenerativeModel {
  const fb = firebase();
  if (!fb) throw new Error('Firebase is not configured');
  const key = `${mode}:${schemaId}:${cloudModel()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const onDeviceParams = {
    createOptions: { ...TEXT_IO, temperature: 0.2, topK: 3, initialPrompts: [{ role: 'system' as const, content: [{ type: 'text' as const, value: systemInstruction }] }] },
    promptOptions: { responseConstraint: schema },
  };
  const model =
    mode === 'local'
      ? getGenerativeModel(fb.ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams })
      : getGenerativeModel(fb.ai, {
          mode: mode === 'hybrid' ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.PREFER_IN_CLOUD,
          inCloudParams: {
            model: cloudModel(),
            systemInstruction,
            generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseJsonSchema: schema },
          },
          onDeviceParams,
        });
  cache.set(key, model);
  return model;
}

/** Must run on a user gesture. Reports real download progress (0..1) from Chrome. */
export async function initializeLocalModel(onProgress: (v: number) => void): Promise<void> {
  const m = hybridModel('local', 'init', { type: 'object' }, 'You are a careful assistant.');
  await m.initializeDeviceModel(onProgress);
}

/**
 * Free-text model for streaming answers ("Ask the case"). No JSON constraint, so tokens can be shown as
 * they arrive. Modes map 1:1 to the SDK: local → ONLY_ON_DEVICE, hybrid → PREFER_ON_DEVICE,
 * cloud → PREFER_IN_CLOUD.
 */
export function textModel(mode: Mode, systemInstruction: string): GenerativeModel {
  const fb = firebase();
  if (!fb) throw new Error('Firebase is not configured');
  const key = `text:${mode}:${cloudModel()}:${systemInstruction.length}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const onDeviceParams = {
    createOptions: { ...TEXT_IO, temperature: 0.2, topK: 3, initialPrompts: [{ role: 'system' as const, content: [{ type: 'text' as const, value: systemInstruction }] }] },
  };
  const model =
    mode === 'local'
      ? getGenerativeModel(fb.ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams })
      : getGenerativeModel(fb.ai, {
          mode: mode === 'hybrid' ? InferenceMode.PREFER_ON_DEVICE : InferenceMode.PREFER_IN_CLOUD,
          inCloudParams: { model: cloudModel(), systemInstruction, generationConfig: { temperature: 0.2 } },
          onDeviceParams,
        });
  cache.set(key, model);
  return model;
}
