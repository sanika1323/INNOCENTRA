import type { DocumentRecord, Finding, Passage, SourceRef } from './types';
import { sentenceAround } from './timeExtract';

/**
 * Missing-record check: finds records that a document says exist (recordings, footage, photos)
 * and diffs them against the disclosure log. Code decides "absent"; the AI may add mentions
 * (see ai/tasks/extract.ts) but every mention still needs a verified quote.
 */

export interface RecordMention {
  key: string; // canonical type, e.g. "dashcam"
  qualifier?: string; // e.g. "unit 14"
  name: string; // human label as written
  ref: SourceRef;
  negated: boolean;
}

const SPECIFIC: [string, RegExp][] = [
  ['dashcam', /dash[\s-]?cam(?:era)?/i],
  ['bodycam', /body[\s-]?(?:worn[\s-]?)?cam(?:era)?/i],
  ['cctv', /\bcctv\b/i],
  ['surveillance', /surveillance (?:video|footage|camera)/i],
  ['photographs', /\bphoto(?:graph)?s\b/i],
];
const GENERIC = /\b(recording|footage|video|audio)\b/i;
const QUALIFIER = /\b(unit|car|camera|exhibit|item|badge)\s*#?\s*([0-9]+[a-z]?)\b/i;
const NEGATION = /\b(no|not|never|without|malfunction(?:ed)?)\b[^.]{0,40}$/i;

export function findMentions(doc: DocumentRecord, passages: Passage[]): RecordMention[] {
  if (doc.kind === 'disclosure_log') return [];
  const out: RecordMention[] = [];
  for (const p of passages) {
    const sentences = splitSentences(p.text);
    for (const s of sentences) {
      let key: string | undefined;
      let at = -1;
      for (const [k, re] of SPECIFIC) {
        const m = s.text.match(re);
        if (m) {
          key = k;
          at = m.index!;
          break;
        }
      }
      const qual = s.text.match(QUALIFIER);
      if (!key) {
        const g = s.text.match(GENERIC);
        if (!g || !qual) continue; // a generic word needs a qualifier to identify a specific record
        key = g[1].toLowerCase();
        at = g.index!;
      }
      const before = s.text.slice(0, at);
      const negated = NEGATION.test(before) && !/\breviewed|retained|shows\b/i.test(s.text);
      const qualifier = qual ? `${qual[1].toLowerCase()} ${qual[2].toLowerCase()}` : undefined;
      const nameMatch = s.text.slice(qual && qual.index! < at ? qual.index! : at).match(/^[^,.;]{0,60}/);
      out.push({
        key,
        qualifier,
        name: (nameMatch?.[0] ?? key).replace(/\s+(from|which|that|was|is)\b.*$/i, '').trim(),
        negated,
        ref: {
          passageId: p.id,
          documentId: doc.id,
          quote: s.text,
          page: p.page,
          para: p.para,
          startOffset: s.start,
          endOffset: s.start + s.text.length,
          verified: true,
        },
      });
    }
  }
  return out;
}

function splitSentences(text: string): { text: string; start: number }[] {
  const out: { text: string; start: number }[] = [];
  let i = 0;
  while (i < text.length) {
    const s = sentenceAround(text, i);
    if (s.text) out.push(s);
    let e = s.start + s.text.length;
    if (e <= i) e = i + 1;
    i = e;
    while (i < text.length && /[\s.!?]/.test(text[i])) i++;
  }
  return out;
}

const ALIASES: Record<string, RegExp> = {
  dashcam: /dash[\s-]?cam/i,
  bodycam: /body[\s-]?(?:worn[\s-]?)?cam/i,
  cctv: /\bcctv\b/i,
  surveillance: /surveillance/i,
  photographs: /photo/i,
  recording: /recording/i,
  footage: /footage/i,
  video: /video/i,
  audio: /audio/i,
};

export function listedInLog(m: RecordMention, logText: string): boolean {
  const re = ALIASES[m.key] ?? new RegExp(m.key, 'i');
  const lines = logText.split('\n').filter((l) => re.test(l));
  if (!lines.length) return false;
  if (!m.qualifier) return true;
  const q = new RegExp(m.qualifier.replace(/\s+/, '\\s*#?\\s*'), 'i');
  return lines.some((l) => q.test(l));
}

export function detectMissingRecords(
  caseId: string,
  docs: DocumentRecord[],
  passagesByDoc: Map<string, Passage[]>,
  extraMentions: RecordMention[] = [],
  now = new Date().toISOString(),
): Finding[] {
  const logs = docs.filter((d) => d.kind === 'disclosure_log');
  if (!logs.length) return [];
  const logText = logs.map((d) => d.text).join('\n');
  const mentions = [
    ...docs.flatMap((d) => findMentions(d, passagesByDoc.get(d.id) ?? [])),
    ...extraMentions,
  ].filter((m) => !m.negated);

  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const m of mentions) {
    const id = `MISSING:${m.key}:${m.qualifier ?? ''}`;
    if (seen.has(id) || listedInLog(m, logText)) continue;
    seen.add(id);
    const code = m.ref.passageId.split('·')[0];
    out.push({
      id,
      caseId,
      type: 'MISSING',
      label: 'MISSING',
      title: `${cap(m.name)} cited, not disclosed`,
      explanation: `${code} refers to "${m.name}". No matching item appears in ${logs.map((l) => l.code).join(', ')}. It is not present in the provided materials.`,
      question: 'Was this record produced, and if not, why?',
      refs: [m.ref],
      origin: 'rules',
      data: { record: m.name, citedIn: code, logs: logs.map((l) => l.code) },
      createdAt: now,
    });
  }
  return out;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
