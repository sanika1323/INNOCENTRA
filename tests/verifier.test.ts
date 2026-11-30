import { describe, expect, it } from 'vitest';
import { labelFor, locate, verifyRefs, canConfirm } from '../src/core/verifier';
import type { Passage } from '../src/core/types';

const p: Passage = { id: 'WS-02·p1·¶2', caseId: 'c', documentId: 'c:WS-02', code: 'WS-02', page: 1, para: 2,
  text: 'I was walking past the lot just after ten,  maybe 10:10, when I heard “shouting” from inside the store.', charStart: 0, charEnd: 0 };

describe('citation verifier', () => {
  it('accepts a quote with different whitespace and quote marks and returns original offsets', () => {
    const loc = locate(p.text, 'just after ten, maybe 10:10');
    expect(loc).not.toBeNull();
    expect(p.text.slice(loc!.start, loc!.end)).toBe('just after ten,  maybe 10:10');
    expect(locate(p.text, 'heard "shouting"')).not.toBeNull();
  });
  it('rejects a fabricated quote', () => {
    const [r] = verifyRefs([{ passageId: p.id, documentId: p.documentId, quote: 'a grey pickup sped away', page: 1, para: 2 }], [p]);
    expect(r.verified).toBe(false);
  });
  it('rejects a quote cited to an unknown passage in another document', () => {
    const [r] = verifyRefs([{ passageId: 'IR-01·p1·¶9', documentId: 'x', quote: 'maybe 10:10', page: 1, para: 9 }], [p]);
    expect(r.verified).toBe(false);
  });
  it('re-anchors a correct quote cited to the wrong paragraph of the same document', () => {
    const [r] = verifyRefs([{ passageId: 'WS-02·p1·¶7', documentId: 'x', quote: 'maybe 10:10', page: 1, para: 7 }], [p]);
    expect(r.verified).toBe(true);
    expect(r.passageId).toBe(p.id);
  });
  it('labels findings by rule', () => {
    const v = { passageId: 'a', documentId: 'a', quote: 'q', page: 1, para: 1, verified: true };
    const u = { ...v, verified: false };
    expect(labelFor({ type: 'TIME', refs: [v, v] })).toBe('FACT');
    expect(labelFor({ type: 'TIME', refs: [v, u] })).toBe('UNVERIFIED');
    expect(labelFor({ type: 'DIFF', refs: [u] })).toBe('UNVERIFIED');
    expect(labelFor({ type: 'MISSING', refs: [v] })).toBe('MISSING');
    expect(labelFor({ type: 'LEAD', refs: [v] })).toBe('HYPOTHESIS');
    expect(canConfirm({ label: 'UNVERIFIED' })).toBe(false);
  });
});
