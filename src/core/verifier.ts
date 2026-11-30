import type { Finding, FindingLabel, Passage, SourceRef } from './types';

/** Normalises quotes, dashes and whitespace, and lower-cases for comparison. */
export function normalise(s: string): string {
  return s
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Finds `quote` inside `text` after normalisation and returns offsets into the ORIGINAL text,
 * so the viewer can highlight the exact range. Returns null if absent.
 */
export function locate(text: string, quote: string): { start: number; end: number } | null {
  const q = normalise(quote).replace(/^\.{3}|\.{3}$/g, '').trim();
  if (q.length < 3) return null;
  // Build normalised text with a map back to original indices.
  const map: number[] = [];
  let norm = '';
  let prevSpace = true;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i];
    if (/\s/.test(ch)) {
      if (prevSpace) continue;
      ch = ' ';
      prevSpace = true;
    } else {
      prevSpace = false;
      ch = normalise(ch) || ch;
      if (ch === '') continue;
    }
    for (const c of ch) {
      norm += c.toLowerCase();
      map.push(i);
    }
  }
  const idx = norm.indexOf(q);
  if (idx < 0) return null;
  return { start: map[idx], end: map[idx + q.length - 1] + 1 };
}

/** Verifies one reference against the passage store. Returns a new ref with offsets + verified flag. */
export function verifyRef(ref: SourceRef, passages: Map<string, Passage>): SourceRef {
  const p = passages.get(ref.passageId);
  if (!p) return { ...ref, verified: false, startOffset: undefined, endOffset: undefined };
  const loc = locate(p.text, ref.quote);
  if (!loc) return { ...ref, verified: false, startOffset: undefined, endOffset: undefined };
  return {
    ...ref,
    documentId: p.documentId,
    page: p.page,
    para: p.para,
    quote: p.text.slice(loc.start, loc.end),
    startOffset: loc.start,
    endOffset: loc.end,
    verified: true,
  };
}

/**
 * Some models cite the wrong paragraph id but quote correctly. If the quote is found in exactly one
 * passage of the same document, re-anchor it there; never guess across documents or ambiguous hits.
 */
export function reanchor(ref: SourceRef, passages: Passage[]): SourceRef {
  const code = ref.passageId.split('·')[0];
  const hits = passages.filter((p) => p.code === code && locate(p.text, ref.quote));
  if (hits.length !== 1) return ref;
  return { ...ref, passageId: hits[0].id };
}

export function verifyRefs(refs: SourceRef[], all: Passage[]): SourceRef[] {
  const map = new Map(all.map((p) => [p.id, p]));
  return refs.map((r) => {
    const v = verifyRef(r, map);
    if (v.verified) return v;
    return verifyRef(reanchor(r, all), map);
  });
}

/**
 * Labelling rules (also enforced in tests):
 *  - no verified ref           → UNVERIFIED (question only, cannot be confirmed)
 *  - MISSING finding           → MISSING (the record is absent from the materials)
 *  - LEAD finding              → HYPOTHESIS ("question, not proof")
 *  - curated DISPUTED/HYPOTHESIS keeps that status when all quotes verify
 *  - TIME / DIFF, all verified → FACT (the sources say this; the conflict itself is for a human)
 *  - TIME / DIFF, some failed  → UNVERIFIED
 */
export function labelFor(f: Pick<Finding, 'type' | 'refs'> & { label?: FindingLabel }): FindingLabel {
  const verified = f.refs.filter((r) => r.verified);
  if (verified.length === 0) return 'UNVERIFIED';
  // A claimed status (FACT / DISPUTED / HYPOTHESIS) survives only if every cited quote verified.
  if (f.label && f.label !== 'MISSING' && f.label !== 'UNVERIFIED' && verified.length === f.refs.length) return f.label;
  if (f.type === 'MISSING') return 'MISSING';
  if (f.type === 'LEAD') return 'HYPOTHESIS';
  return verified.length === f.refs.length ? 'FACT' : 'UNVERIFIED';
}

/** Applies verification + labelling to a finding; drops unverified refs from display but keeps the label honest. */
export function groundFinding(f: Finding, passages: Passage[]): Finding {
  const refs = verifyRefs(f.refs, passages);
  return { ...f, refs, label: labelFor({ type: f.type, refs, label: f.label }) };
}

export const canConfirm = (f: Pick<Finding, 'label'>) => f.label !== 'UNVERIFIED';
