import type { Finding, FindingCategory, Priority } from './types';

/** Fairness Review buckets. Curated/AI findings carry a category; rule findings derive one. */
export function categoryOf(f: Finding): FindingCategory {
  if (f.category) return f.category;
  if (f.label === 'UNVERIFIED') return 'unresolved';
  if (f.type === 'TIME' || f.type === 'DIFF') return 'contradiction';
  if (f.type === 'MISSING') return 'overlooked';
  const kind = (f.data as { kind?: string } | undefined)?.kind;
  if (kind === 'alternative_lead') return 'alternative';
  if (kind === 'gap') return 'unresolved';
  return 'overlooked';
}

export function priorityOf(f: Finding): Priority {
  if (f.priority) return f.priority;
  if (f.label === 'UNVERIFIED') return 'low';
  if (f.type === 'MISSING' || (f.type === 'TIME' && f.label === 'FACT')) return 'high';
  return 'medium';
}

export const CATEGORY_META: Record<FindingCategory, { label: string; short: string; color: string; blurb: string }> = {
  overlooked: { label: 'Overlooked Evidence', short: 'Overlooked', color: '#58D8FF', blurb: 'In the record, not followed up' },
  contradiction: { label: 'Contradictions', short: 'Contradictions', color: '#FF8A8A', blurb: 'Sources that disagree' },
  alternative: { label: 'Alternative Explanations', short: 'Alternatives', color: '#A78BFA', blurb: 'Other accounts the evidence allows' },
  unresolved: { label: 'Unresolved Questions', short: 'Unresolved', color: '#FFB86B', blurb: 'What a reviewer still needs to answer' },
};
