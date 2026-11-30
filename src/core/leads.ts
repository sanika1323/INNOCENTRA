import type { DocumentRecord, Finding, Passage } from './types';
import { sentenceAround } from './timeExtract';

/**
 * Single-source mention check: a vehicle described in exactly one document is surfaced as an
 * open question for a human ("was it identified?"). It is a HYPOTHESIS, never proof of anything.
 */

const VEHICLE =
  /\b((?:(?:grey|gray|black|white|red|blue|silver|green|dark|light|brown|tan|maroon)\s+){0,2})(pickup(?:\s+truck)?|truck|sedan|van|suv|hatchback|motorcycle|car)\b/gi;
const EXCLUDE_BEFORE = /\b(responding|patrol|police|squad|unit|any|no)\s+$/i;
const NEGATED_SENTENCE = /\b(did not|didn't|never|no)\b[^.]*$/i;

export interface VehicleMention {
  canonical: string;
  phrase: string;
  documentId: string;
  code: string;
  passage: Passage;
  sentence: { text: string; start: number };
}

export function vehicleMentions(doc: DocumentRecord, passages: Passage[]): VehicleMention[] {
  const out: VehicleMention[] = [];
  for (const p of passages) {
    VEHICLE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = VEHICLE.exec(p.text))) {
      const before = p.text.slice(Math.max(0, m.index - 14), m.index);
      if (EXCLUDE_BEFORE.test(before)) continue;
      const sent = sentenceAround(p.text, m.index);
      const pre = p.text.slice(sent.start, m.index);
      if (NEGATED_SENTENCE.test(pre)) continue;
      const colour = m[1].trim().toLowerCase().replace('gray', 'grey');
      const type = m[2].toLowerCase().replace(/\s+truck/, '');
      out.push({
        canonical: `${colour} ${type}`.trim(),
        phrase: m[0].trim(),
        documentId: doc.id,
        code: doc.code,
        passage: p,
        sentence: sent,
      });
    }
  }
  return out;
}

export function detectSingleSourceLeads(
  caseId: string,
  docs: DocumentRecord[],
  passagesByDoc: Map<string, Passage[]>,
  now = new Date().toISOString(),
): Finding[] {
  const all = docs
    .filter((d) => d.kind !== 'disclosure_log')
    .flatMap((d) => vehicleMentions(d, passagesByDoc.get(d.id) ?? []));
  const byCanon = new Map<string, VehicleMention[]>();
  for (const v of all) byCanon.set(v.canonical, [...(byCanon.get(v.canonical) ?? []), v]);
  const out: Finding[] = [];
  for (const [canon, list] of byCanon) {
    const docsWith = new Set(list.map((l) => l.documentId));
    if (docsWith.size !== 1) continue;
    const v = list[0];
    const others = docs.filter((d) => d.id !== v.documentId && d.kind !== 'disclosure_log').map((d) => d.code);
    out.push({
      id: `LEAD:vehicle:${canon}`,
      caseId,
      type: 'LEAD',
      label: 'HYPOTHESIS',
      title: `${cap(v.phrase)} seen by one source`,
      explanation: `Only ${v.code} mentions a ${v.phrase}. It does not appear in ${others.join(', ')}.`,
      question: `Was the ${v.phrase} identified or followed up?`,
      refs: [
        {
          passageId: v.passage.id,
          documentId: v.documentId,
          quote: v.sentence.text,
          page: v.passage.page,
          para: v.passage.para,
          startOffset: v.sentence.start,
          endOffset: v.sentence.start + v.sentence.text.length,
          verified: true,
        },
      ],
      origin: 'rules',
      data: { subject: v.phrase, notIn: others },
      createdAt: now,
    });
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
