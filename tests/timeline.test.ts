import { describe, expect, it } from 'vitest';
import { loadPike } from './helpers';
import { extractEvents, fmtMinutes } from '../src/core/timeExtract';
import { orderEvents } from '../src/core/timeline';

describe('time extraction + timeline order', () => {
  const { docs, passages } = loadPike();
  const events = orderEvents(docs.flatMap((d) => extractEvents(d, passages.filter((p) => p.documentId === d.id))));
  it('extracts times exactly as written with certainty', () => {
    const clerk = events.find((e) => e.code === 'WS-01' && e.kind === 'incident')!;
    expect(clerk.timeText).toBe('Around 9:40 PM');
    expect(fmtMinutes(clerk.minutes)).toBe('21:40');
    expect(clerk.certainty).toBe('approx');
    const w2 = events.find((e) => e.code === 'WS-02' && e.kind === 'incident')!;
    expect(fmtMinutes(w2.minutes)).toBe('22:10');
    expect(w2.assumption).toMatch(/PM assumed/);
    const call = events.find((e) => e.code === '911-01' && e.label === '911 call received')!;
    expect(fmtMinutes(call.minutes)).toBe('21:52');
    expect(call.certainty).toBe('exact');
  });
  it('orders events chronologically and every event carries a verified ref', () => {
    const mins = events.filter((e) => e.minutes != null).map((e) => e.minutes!);
    expect(mins).toEqual([...mins].sort((a, b) => a - b));
    expect(events.map((e) => e.kind)).toContain('dispatch');
    for (const e of events) expect(e.refs[0].verified).toBe(true);
  });
  it('never extracts dates as times', () => {
    expect(events.some((e) => e.timeText.includes('/'))).toBe(false);
  });
});
