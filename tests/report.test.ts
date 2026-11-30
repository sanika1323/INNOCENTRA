import { describe, expect, it } from 'vitest';
import { loadPike } from './helpers';
import { runRules } from '../src/core/pipeline';
import { validateReport, reportItems, reportHtml } from '../src/services/report';
import { currentDecision } from '../src/services/review';
import type { Decision } from '../src/core/types';

const { docs, passages } = loadPike();
const { findings } = runRules('pike', docs, passages);
const dec = (targetId: string, decision: Decision['decision'], at: string): Decision => ({
  id: at, caseId: 'pike', targetType: 'finding', targetId, decision, reviewerId: 'u', reviewerName: 'R', createdAt: at, syncedTo: 'local',
});

describe('review decisions (append-only)', () => {
  it('latest entry wins and undo clears', () => {
    const id = findings[0].id;
    const log = [dec(id, 'confirmed', '2026-01-01T00:00:00Z'), dec(id, 'needs_review', '2026-01-01T00:01:00Z')];
    expect(currentDecision(log, id)?.decision).toBe('needs_review');
    expect(currentDecision([...log, dec(id, 'undo', '2026-01-01T00:02:00Z')], id)).toBeNull();
  });
});

describe('report validation', () => {
  it('passes for verified, reviewed findings', () => {
    const items = reportItems(findings, findings.map((f, i) => dec(f.id, 'confirmed', `2026-01-01T00:0${i}:00Z`)));
    expect(validateReport(items, passages).filter((i) => i.severity === 'block')).toEqual([]);
  });
  it('blocks a stale citation whose quote no longer resolves', () => {
    const f = { ...findings[0], refs: [{ ...findings[0].refs[0], quote: 'text that was edited away' }] };
    const issues = validateReport([{ finding: f, decision: null }], passages);
    expect(issues.some((i) => i.severity === 'block')).toBe(true);
    expect(issues.some((i) => i.message === 'Not yet reviewed by a human')).toBe(true);
  });
  it('renders quotes, the disclaimer and escapes HTML', () => {
    const c = { id: 'pike', title: 'State v. <Pike>', caseRef: 'X', caseType: 'robbery' as const, jurisdiction: 'J', workingTheory: '', isSynthetic: true, privacyMode: 'ask' as const, createdAt: '', updatedAt: '' };
    const html = reportHtml(c, docs, reportItems(findings, []), null, 'R');
    expect(html).toContain('State v. &lt;Pike&gt;');
    expect(html).toContain('not legal advice');
    expect(html).toContain('Around 9:40 PM a man came in');
  });
});
