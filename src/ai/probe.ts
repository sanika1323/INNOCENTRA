/** Chrome Prompt API availability probe (Chrome Desktop 139+). */
export type NanoState = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'no-api';

export const TEXT_IO = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};

interface LanguageModelStatic {
  availability(opts?: unknown): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
}

export async function probeNano(): Promise<NanoState> {
  const LM = (globalThis as unknown as { LanguageModel?: LanguageModelStatic }).LanguageModel;
  if (!LM?.availability) return 'no-api';
  try {
    return await LM.availability(TEXT_IO);
  } catch {
    return 'unavailable';
  }
}

export function explainProbe(s: NanoState): string {
  switch (s) {
    case 'available':
      return 'Gemini Nano ready';
    case 'downloadable':
      return 'Gemini Nano not downloaded yet: use "Enable local AI"';
    case 'downloading':
      return 'Gemini Nano still downloading';
    case 'unavailable':
      return 'Gemini Nano unavailable on this device';
    case 'no-api':
      return 'This browser has no Prompt API (needs Chrome Desktop 139+ with the flag on)';
  }
}
