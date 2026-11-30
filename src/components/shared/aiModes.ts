import type { PrivacyMode } from '@/core/types';

/** The three ways a case may use AI. Shown in the New-case form and the case header switch. */
export const AI_MODES: Record<PrivacyMode, { label: string; short: string; color: string; icon: string; line: string; sdk: string }> = {
  local_only: { label: 'Local only', short: 'Local', color: '#FBBF24', icon: 'lock', line: 'Gemini Nano on this device. Nothing is ever sent to the cloud.', sdk: 'ONLY_ON_DEVICE' },
  ask: { label: 'Ask before cloud', short: 'Ask', color: '#A855F7', icon: 'cloud', line: 'Nano first. The cloud only after you approve exactly which passages are sent.', sdk: 'ONLY_ON_DEVICE → Privacy Gate → PREFER_IN_CLOUD' },
  auto: { label: 'Auto hybrid', short: 'Auto', color: '#4CFF3A', icon: 'sparkle', line: 'The SDK picks: Nano when available, Gemini in the cloud otherwise. For public or synthetic material.', sdk: 'PREFER_ON_DEVICE / PREFER_IN_CLOUD' },
};
export const AI_MODE_ORDER: PrivacyMode[] = ['local_only', 'ask', 'auto'];
