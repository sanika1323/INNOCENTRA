import type { CaseEvent, DocumentRecord, Finding, Passage } from '@/core/types';
import type { EntityRecord } from '@/data/db';
import { fmtMinutes } from '@/core/timeExtract';
import { orderEvents } from '@/core/timeline';
import { categoryOf } from '@/core/categories';

export type Phase = 'incident' | 'investigation' | 'court' | 'review';

export const PHASES: Record<Phase, { label: string; color: string; glow: string }> = {
  incident: { label: 'Incident', color: '#FF3B4E', glow: 'rgba(255,59,78,.5)' },
  investigation: { label: 'Investigation', color: '#3B9BFF', glow: 'rgba(59,155,255,.5)' },
  court: { label: 'Court', color: '#FBBF24', glow: 'rgba(251,191,36,.5)' },
  review: { label: 'Second look', color: '#4CFF3A', glow: 'rgba(76,255,58,.5)' },
};

export interface BeatSide {
  event: CaseEvent;
  when: string;
  who?: EntityRecord;
  doc?: DocumentRecord;
}

export interface Beat {
  id: string;
  phase: Phase;
  when: string;
  title: string;
  sides: BeatSide[]; // 1 = single event, 2 = conflicting accounts of the same moment
  conflict?: Finding; // TIME finding that pairs the two sides
  people: EntityRecord[];
  evidence: { id: string; label: string; docId?: string; kind: 'document' | 'object'; docKind?: DocumentRecord['kind'] }[];
  flags: Finding[]; // other findings citing this moment (sequence problems, contradictions…)
  disputed: boolean; // drawn from a source of disputed positions
  gapBefore?: string; // "8 years later"
  year?: string;
  dateLabel?: string; // calendar date shown above a clock time
}

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function phaseOf(e: CaseEvent, text: string): Phase {
  const t = `${e.label} ${text}`.toLowerCase();
  if (/pardon|vacat|exonerat|settle|reinvestig|innocen|dna match|cleared|overturn|freed|released/.test(t)) return 'review';
  if (/convict|trial|pleads?|plea|sentenc|verdict|indict|jury|court/.test(t)) return 'court';
  if (e.kind === 'incident' || /\bkill|attack|murder|rape|robb|assault|body|found|shot|stab|incident/.test(t)) return 'incident';
  return 'investigation';
}

const whenOf = (e: CaseEvent) => e.dateText ?? (e.minutes != null ? `${e.certainty === 'approx' ? '~' : ''}${fmtMinutes(e.minutes)}` : e.timeText);

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
/** Generic rule events ("Event", "Incident") get a title from their own sentence, minus the time and date. */
export function titleOf(e: CaseEvent, passage: string) {
  if (!/^(event|incident)$/i.test(e.label)) return e.label;
  const q = e.refs[0]?.quote ?? '';
  const i = Math.max(0, passage.indexOf(q));
  const sentence = (passage.slice(i).split(/(?<=[a-z0-9]\.)\s+(?=[A-Z])/)[0] || q)
    .replace(new RegExp(`\\b(at\\s+)?(about|around|approximately|roughly|maybe|just after|just before)?\\s*\\d{1,2}(:\\d{2})?\\s*(a\\.?m\\.?|p\\.?m\\.?)`, 'gi'), '')
    .replace(new RegExp(`\\b(on\\s+)?(${MONTHS})\\s+\\d{1,2}(,\\s*\\d{4})?`, 'gi'), '')
    .replace(/["“”]/g, '')
    .replace(/^[\s,.;:–-]+/, '')
    .replace(/\s+,/g, ',')
    .trim();
  const words = sentence.split(/\s+/).filter(Boolean);
  if (!words.length) return e.label;
  return (words.slice(0, 9).join(' ').replace(/[,;:]$/, '') + (words.length > 9 ? '…' : '')).replace(/^./, (c) => c.toUpperCase());
}

const fmtDate = (iso?: string) => (iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : undefined);

function yearsBetween(a?: string, b?: string) {
  if (!a || !b) return 0;
  return (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);
}

/**
 * Turns timed/dated events into a visual storyline: chronological beats with the people and evidence
 * they involve. Two events that a TIME finding marks as conflicting accounts become one "versus" beat.
 * Everything comes from records already in the case; nothing is invented.
 */
export function buildStory(args: { events: CaseEvent[]; docs: DocumentRecord[]; entities: EntityRecord[]; findings: Finding[]; passages: Passage[] }): Beat[] {
  const { docs, entities, findings } = args;
  const ptext = new Map(args.passages.map((p) => [p.id, p.text]));
  const docById = new Map(docs.map((d) => [d.id, d]));
  const people = entities.filter((e) => e.type === 'person');
  const things = entities.filter((e) => e.type !== 'person' && e.type !== 'place');
  const events = orderEvents(args.events.filter((e) => e.minutes != null || e.date));
  const authorOf = (docId: string) => {
    const d = docById.get(docId);
    const name = d?.author?.split(',')[0].trim().toLowerCase();
    return people.find((p) => p.statementDocs?.includes(docId) || (name && p.name.toLowerCase() === name));
  };
  const textOf = (e: CaseEvent) => ptext.get(e.refs[0]?.passageId) ?? e.refs[0]?.quote ?? '';
  const peopleIn = (e: CaseEvent) => {
    const t = textOf(e);
    const out = people.filter((p) => {
      const last = p.name.split(' ').filter((w) => w.length > 2 && !/^(jr\.?|officer|det\.?)$/i.test(w)).at(-1);
      return last && new RegExp(`\\b${esc(last)}\\b`, 'i').test(t);
    });
    const a = authorOf(e.documentId);
    if (a && !out.includes(a)) out.unshift(a);
    return out;
  };
  const thingsIn = (e: CaseEvent) => {
    const t = textOf(e).toLowerCase();
    return things.filter((x) => {
      const words = x.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
      return words.length > 0 && words.every((w) => t.includes(w));
    });
  };

  const timeConflicts = findings.filter((f) => f.type === 'TIME' && f.id.startsWith('TIME:') && f.refs.length >= 2);
  const byPassage = new Map(events.map((e) => [e.refs[0]?.passageId, e]));
  const paired = new Map<string, { other: CaseEvent; f: Finding }>();
  for (const f of timeConflicts) {
    const a = byPassage.get(f.refs[0].passageId);
    const b = byPassage.get(f.refs[f.refs.length - 1].passageId);
    if (a && b && a.id !== b.id && !paired.has(a.id) && !paired.has(b.id)) {
      paired.set(a.id, { other: b, f });
      paired.set(b.id, { other: a, f });
    }
  }

  const beats: Beat[] = [];
  const used = new Set<string>();
  for (const e of events) {
    if (used.has(e.id)) continue;
    const pair = paired.get(e.id);
    const evs = pair ? [e, pair.other] : [e];
    evs.forEach((x) => used.add(x.id));
    const passages = new Set(evs.map((x) => x.refs[0]?.passageId));
    const ppl: EntityRecord[] = [];
    evs.flatMap(peopleIn).forEach((p) => !ppl.includes(p) && ppl.push(p));
    const evidence: Beat['evidence'] = [];
    evs.forEach((x) => {
      const d = docById.get(x.documentId);
      if (d && !evidence.some((v) => v.docId === d.id)) evidence.push({ id: d.id, label: d.code, docId: d.id, kind: 'document', docKind: d.kind });
    });
    evs.flatMap(thingsIn).forEach((t) => !evidence.some((v) => v.id === t.id) && evidence.push({ id: t.id, label: t.name, kind: 'object' }));
    const flags = findings.filter((f) => f !== pair?.f && f.refs.some((r) => passages.has(r.passageId)) && (f.type === 'TIME' || categoryOf(f) === 'contradiction' || f.label === 'DISPUTED'));
    beats.push({
      id: e.id,
      phase: phaseOf(e, textOf(e)),
      when: whenOf(e),
      title: pair ? 'Conflicting accounts' : titleOf(e, textOf(e)),
      sides: evs.map((x) => ({ event: x, when: whenOf(x), who: authorOf(x.documentId), doc: docById.get(x.documentId) })),
      conflict: pair?.f,
      people: ppl,
      evidence,
      flags,
      disputed: evs.some((x) => docById.get(x.documentId)?.basis === 'disputed'),
      year: e.date?.slice(0, 4),
      dateLabel: !e.dateText && e.minutes != null ? fmtDate(e.date) : undefined,
    });
  }
  // a story moves forward: what precedes the first incident belongs to it, and phases never step back
  const ORDER: Phase[] = ['incident', 'investigation', 'court', 'review'];
  const firstIncident = beats.findIndex((b) => b.phase === 'incident');
  let floor = 0;
  beats.forEach((b, i) => {
    if (i < firstIncident) b.phase = 'incident';
    const k = Math.max(floor, ORDER.indexOf(b.phase));
    b.phase = ORDER[k];
    floor = k;
  });
  for (let i = 1; i < beats.length; i++) {
    const y = yearsBetween(beats[i - 1].sides[0].event.date, beats[i].sides[0].event.date);
    if (y >= 1) beats[i].gapBefore = `${Math.round(y)} year${Math.round(y) === 1 ? '' : 's'} later`;
  }
  return beats;
}

export const initials = (s: string) =>
  s
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !/^(officer|det\.?|jr\.?|the|r\.)$/i.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** Colour for a person by role (consistent across Story, Evidence and Network). */
export function personColor(role?: string) {
  const r = (role ?? '').toLowerCase();
  if (/defendant|accused|suspect\b(?!.*alternative)|exonerated|pardoned/.test(r)) return '#A78BFA';
  if (/alternative/.test(r)) return '#FF8A3D';
  if (/victim/.test(r)) return '#FF6B7A';
  if (/witness|clerk|passer|neighbor|caller/.test(r)) return '#58D8FF';
  if (/detective|officer|prosecutor|investigat|police|lead/.test(r)) return '#4F8CFF';
  return '#2DD4BF';
}
