import type { CaseEvent, Certainty, DocumentRecord, EventKind, Passage } from './types';

/**
 * Deterministic event extraction: finds clock times in passages and classifies the sentence
 * that contains them. It never invents a time; ambiguous 12-hour times are resolved only from
 * explicit context in the same document, and the assumption is recorded on the event.
 */

const APPROX = /(around|about|approximately|approx\.?|roughly|maybe|perhaps|circa|just after|just before|shortly after|shortly before|~)\s*$/i;
const TIME_RE = /\b([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\s*(a\.?\s?m\.?|p\.?\s?m\.?|hours|hrs)?(?![\d:])/gi;

const KIND_RULES: [EventKind, RegExp][] = [
  ['call', /\b(911|call received|called|phoned|call ended)\b/i],
  ['dispatch', /\bdispatched\b/i],
  ['arrival', /\barrived\b|\bon scene\b/i],
  ['detention', /\b(detained|located|arrested|apprehended)\b/i],
  [
    'incident',
    /\b(robbed|robbery|demanded|took the cash|open the register|gave him the cash|heard shouting|assault(?:ed)?|struck|hit me|shot|stabbed|crash(?:ed)?)\b/i,
  ],
];

export function classify(sentence: string): EventKind {
  for (const [k, re] of KIND_RULES) if (re.test(sentence)) return k;
  return 'other';
}

export function sentenceAround(text: string, index: number): { text: string; start: number } {
  let s = index;
  while (s > 0 && !/[.!?\n]/.test(text[s - 1])) s--;
  let e = index;
  while (e < text.length && !/[.!?\n]/.test(text[e])) e++;
  // keep "9:40 PM." style abbreviations intact: extend past a period that follows a.m./p.m.
  const raw = text.slice(s, Math.min(text.length, e + 1));
  const lead = raw.length - raw.trimStart().length;
  return { text: raw.trim(), start: s + lead };
}

function docPmHint(docText: string): boolean {
  return /\b(p\.?m\.?|evening|night|tonight)\b/i.test(docText) || /\b(1[3-9]|2[0-3]):[0-5]\d\b/.test(docText);
}

export function extractEvents(doc: DocumentRecord, passages: Passage[]): CaseEvent[] {
  if (doc.kind === 'disclosure_log') return [];
  const pmHint = docPmHint(doc.text);
  const events: CaseEvent[] = [];
  for (const p of passages) {
    TIME_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TIME_RE.exec(p.text))) {
      const [full, hh, mm, , suffixRaw] = m;
      let hour = Number(hh);
      const minute = Number(mm);
      const suffix = (suffixRaw || '').toLowerCase().replace(/[\s.]/g, '');
      let assumption: string | undefined;
      let certainty: Certainty = 'exact';
      const before = p.text.slice(Math.max(0, m.index - 24), m.index);
      if (APPROX.test(before)) certainty = 'approx';

      if (suffix === 'pm' && hour < 12) hour += 12;
      else if (suffix === 'am' && hour === 12) hour = 0;
      else if (!suffix && hour >= 1 && hour <= 11 && !hh.startsWith('0')) {
        if (pmHint) {
          hour += 12;
          assumption = 'PM assumed from evening/24-hour context in the same document';
        } else {
          certainty = 'unknown';
          assumption = 'AM/PM not stated';
        }
      }
      const sent = sentenceAround(p.text, m.index);
      const kind = classify(sent.text);
      const approxPhrase = before.match(APPROX)?.[0]?.trim();
      const timeText = (approxPhrase ? approxPhrase + ' ' : '') + full.trim();
      const quoteStart = sent.start;
      const quote = sent.text;
      events.push({
        id: `${p.id}@${m.index}`,
        caseId: doc.caseId,
        documentId: doc.id,
        code: doc.code,
        kind,
        label: labelFor(kind, sent.text),
        timeText,
        minutes: certainty === 'unknown' ? null : hour * 60 + minute,
        certainty,
        assumption,
        date: doc.eventDate,
        refs: [
          {
            passageId: p.id,
            documentId: doc.id,
            quote,
            page: p.page,
            para: p.para,
            startOffset: quoteStart,
            endOffset: quoteStart + quote.length,
            verified: true,
          },
        ],
        origin: 'rules',
      });
    }
  }
  return events;
}

const KIND_LABEL: Record<EventKind, string> = {
  incident: 'Incident',
  call: 'Call',
  dispatch: 'Dispatch',
  arrival: 'Arrival',
  detention: 'Detention',
  other: 'Event',
};

function labelFor(kind: EventKind, sentence: string): string {
  if (kind === 'call' && /ended/i.test(sentence)) return 'Call ended';
  if (kind === 'call' && /received/i.test(sentence)) return '911 call received';
  return KIND_LABEL[kind];
}

export function fmtMinutes(min: number | null): string {
  if (min == null) return '??:??';
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Parses a time phrase written by a model (e.g. "around 9:40 PM") using the same rules as extraction. */
export function parseClock(timeText: string, docText: string): { minutes: number | null; certainty: Certainty; assumption?: string } | null {
  TIME_RE.lastIndex = 0;
  const m = TIME_RE.exec(timeText);
  TIME_RE.lastIndex = 0;
  if (!m) return null;
  const [, hh, mm, , suffixRaw] = m;
  let hour = Number(hh);
  const suffix = (suffixRaw || '').toLowerCase().replace(/[\s.]/g, '');
  let certainty: Certainty = APPROX.test(timeText.slice(0, m.index)) ? 'approx' : 'exact';
  let assumption: string | undefined;
  if (suffix === 'pm' && hour < 12) hour += 12;
  else if (suffix === 'am' && hour === 12) hour = 0;
  else if (!suffix && hour >= 1 && hour <= 11 && !hh.startsWith('0')) {
    if (docPmHint(docText)) {
      hour += 12;
      assumption = 'PM assumed from evening/24-hour context in the same document';
    } else {
      certainty = 'unknown';
      assumption = 'AM/PM not stated';
    }
  }
  return { minutes: certainty === 'unknown' ? null : hour * 60 + Number(mm), certainty, assumption };
}
