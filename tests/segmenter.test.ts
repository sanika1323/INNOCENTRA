import { describe, expect, it } from 'vitest';
import { parseFrontMatter, segment } from '../src/core/segmenter';

describe('segmenter', () => {
  it('parses front matter and keeps the body', () => {
    const d = parseFrontMatter('CODE: WS-01\nKIND: witness_statement\nTITLE: T\n---\nHello.\n\nWorld.');
    expect(d.code).toBe('WS-01');
    expect(d.kind).toBe('witness_statement');
    expect(d.body).toBe('Hello.\n\nWorld.');
  });
  it('assigns stable page/paragraph ids and exact offsets', () => {
    const body = 'First para.\n\nSecond\ncontinued.\n[[page 2]]\nThird.';
    const ps = segment('c', 'c:X', 'X-1', body);
    expect(ps.map((p) => p.id)).toEqual(['X-1·p1·¶1', 'X-1·p1·¶2', 'X-1·p2·¶1']);
    for (const p of ps) expect(body.slice(p.charStart, p.charEnd)).toBe(p.text);
    expect(segment('c', 'c:X', 'X-1', body).map((p) => p.id)).toEqual(ps.map((p) => p.id));
  });
  it('handles form-feed page breaks from pdf extraction', () => {
    const ps = segment('c', 'c:X', 'P', 'a\n\f\nb');
    expect(ps.map((p) => [p.page, p.para])).toEqual([[1, 1], [2, 1]]);
  });
});
