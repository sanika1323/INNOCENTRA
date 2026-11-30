import { fetchAndActivate, getRemoteConfig, getValue, type RemoteConfig } from 'firebase/remote-config';
import { firebase } from './firebase';

/**
 * Firebase Remote Config: tune the hybrid policy without shipping a new build.
 *  cloud_model       – Gemini model used for in-cloud inference
 *  local_char_limit  – longest prompt sent to Gemini Nano before a task is handed to the cloud
 *  ask_top_k         – passages retrieved for "Ask the case"
 *  ask_enabled       – kill switch for the Ask panel
 * In-code defaults apply until (and unless) a fetched template is activated.
 */
export const RC_DEFAULTS = {
  cloud_model: (import.meta.env.VITE_CLOUD_MODEL as string | undefined) || 'gemini-3.5-flash-lite',
  local_char_limit: 6000,
  ask_top_k: 8,
  ask_enabled: true,
};

let rc: RemoteConfig | null = null;
let status: 'defaults' | 'fetched' | 'failed' = 'defaults';

export async function initRemoteConfig(): Promise<typeof status> {
  const fb = firebase();
  if (!fb) return status;
  try {
    rc = getRemoteConfig(fb.app);
    rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
    rc.defaultConfig = RC_DEFAULTS;
    await fetchAndActivate(rc);
    status = 'fetched';
  } catch (e) {
    status = 'failed';
    console.warn('[INNOCENTRA] Remote Config fetch failed; using in-code defaults', e);
  }
  return status;
}

const num = (k: keyof typeof RC_DEFAULTS) => (rc ? getValue(rc, k).asNumber() || Number(RC_DEFAULTS[k]) : Number(RC_DEFAULTS[k]));
export const remoteConfigStatus = () => status;
export const cloudModel = () => (rc ? getValue(rc, 'cloud_model').asString() || RC_DEFAULTS.cloud_model : RC_DEFAULTS.cloud_model);
export const localCharLimit = () => num('local_char_limit');
export const askTopK = () => num('ask_top_k');
export const askEnabled = () => (rc ? getValue(rc, 'ask_enabled').asBoolean() : RC_DEFAULTS.ask_enabled);
