import { describe, expect, it } from 'vitest';
import { loadPike } from './helpers';
import { runRules } from '../src/core/pipeline';

describe('golden: State v. Jordan Pike seeded issues', () => {
  const { docs, passages } = loadPike();
  const { findings } = runRules('pike', docs, passages);
  it('finds the robbery time discrepancy (21:40 vs 22:10) citing both statements', () => {
    const t = findings.find((f) => f.type === 'TIME' && f.id.startsWith('TIME:'))!;
    expect(t).toBeDefined();
    expect(t.refs.map((r) => r.passageId).sort()).toEqual(['WS-01·p1·¶2', 'WS-02·p1·¶2']);
    expect((t.data as any).diffMin).toBe(30);
    expect(t.label).toBe('FACT');
  });
  it('finds the sequence conflict with the 911 call', () => {
    expect(findings.some((f) => f.id.startsWith('SEQ:') && f.refs.some((r) => r.passageId.startsWith('911-01')))).toBe(true);
  });
  it('finds the undisclosed Unit 14 dashcam cited in IR-01 ¶6', () => {
    const m = findings.filter((f) => f.type === 'MISSING');
    expect(m).toHaveLength(1);
    expect(m[0].refs[0].passageId).toBe('IR-01·p1·¶6');
    expect(m[0].title.toLowerCase()).toContain('dashcam');
  });
  it('surfaces the grey pickup as a question, not proof', () => {
    const l = findings.filter((f) => f.type === 'LEAD');
    expect(l).toHaveLength(1);
    expect(l[0].label).toBe('HYPOTHESIS');
    expect(l[0].refs[0].passageId).toBe('WS-02·p1·¶5');
  });
  it('has no FACT finding without verified sources and no verdict language', () => {
    for (const f of findings) {
      if (f.label === 'FACT') expect(f.refs.every((r) => r.verified)).toBe(true);
      expect(`${f.title} ${f.explanation}`).not.toMatch(/\b(guilty|innocent|lying|liar|credib|verdict|proves?)\b/i);
    }
  });
  it('is deterministic', () => {
    expect(runRules('pike', docs, passages).findings.map((f) => f.id)).toEqual(findings.map((f) => f.id));
  });
});
