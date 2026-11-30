import { describe, expect, it } from 'vitest';
import { buildAskPrompt, checkCitations, decideAskRoute, retrieve } from '../src/ai/ask';
import { loadPike } from './helpers';

const { passages } = loadPike();

describe('Ask the case', () => {
  it('retrieves the passages that answer the question', () => {
    const top = retrieve('What did the passer-by hear and when, maybe 10:10?', passages, 4);
    expect(top.map((p) => p.id)).toContain('WS-02·p1·¶2');
  });
  it('time questions pull in passages that state times, and always return k passages', () => {
    const top = retrieve('What time did the incident happen, according to each source?', passages, 8);
    expect(top).toHaveLength(8);
    expect(top.map((p) => p.id)).toEqual(expect.arrayContaining(['WS-01·p1·¶2', 'WS-02·p1·¶2']));
  });
  it('verifies quotes and citations against the provided passages', () => {
    const ws1 = passages.find((p) => p.id === 'WS-01·p1·¶2')!;
    const ok = checkCitations('The clerk says a man came in [WS-01·p1·¶2] "told me to open the register".', [ws1]);
    expect(ok.ids).toEqual(['WS-01·p1·¶2']);
    expect(ok.quotes[0].verified).toBe(true);
    const bad = checkCitations('He had a knife [WS-01·p1·¶2] "pulled out a long knife" [XX-99·p1·¶1].', [ws1]);
    expect(bad.quotes[0].verified).toBe(false);
    expect(bad.unknownIds).toEqual(['XX-99·p1·¶1']);
  });
  it('handles several ids in one bracket and mixed quote marks', () => {
    const ws1 = passages.find((p) => p.id === 'WS-01·p1·¶2')!;
    const ws2 = passages.find((p) => p.id === 'WS-02·p1·¶2')!;
    const c = checkCitations('Clerk: "told me to open the register” [WS-01·p1·¶2, WS-02·p1·¶2] and “maybe 10:10".', [ws1, ws2]);
    expect(c.ids).toEqual(['WS-01·p1·¶2', 'WS-02·p1·¶2']);
    expect(c.quotes.map((q) => q.verified)).toEqual([true, true]);
  });
  it('routes short context on device and long context to the cloud', () => {
    const base = { nanoReady: true, nanoWhy: 'Gemini Nano ready', limit: 2000, online: true };
    const short = buildAskPrompt('q', passages.slice(0, 3)).length;
    const long = buildAskPrompt('q', passages).length;
    expect(long).toBeGreaterThan(2000);
    expect(short).toBeLessThan(2000);
    expect(decideAskRoute({ ...base, privacyMode: 'auto', promptChars: short })).toMatchObject({ kind: 'run', mode: 'hybrid', route: { sdkMode: 'PREFER_ON_DEVICE' } });
    expect(decideAskRoute({ ...base, privacyMode: 'auto', promptChars: long })).toMatchObject({ kind: 'run', mode: 'cloud', needsGate: false });
    expect(decideAskRoute({ ...base, privacyMode: 'ask', promptChars: short })).toMatchObject({ kind: 'run', mode: 'local', route: { sdkMode: 'ONLY_ON_DEVICE' } });
    expect(decideAskRoute({ ...base, privacyMode: 'ask', promptChars: long })).toMatchObject({ kind: 'run', mode: 'cloud', needsGate: true });
    expect(decideAskRoute({ ...base, privacyMode: 'local_only', promptChars: long })).toMatchObject({ kind: 'stop', status: 'skipped' });
    expect(decideAskRoute({ ...base, privacyMode: 'auto', nanoReady: false, nanoWhy: 'no Prompt API', promptChars: short, online: false })).toMatchObject({ kind: 'stop', status: 'queued' });
  });
});
