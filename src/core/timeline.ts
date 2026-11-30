import type { CaseEvent, Finding } from './types';
import { fmtMinutes } from './timeExtract';

/** Stable chronological order: known times first by minute, then unknown times by document/para. */
export function orderEvents(events: CaseEvent[]): CaseEvent[] {
  return [...events].sort((a, b) => {
    const da = a.date ?? '';
    const dbb = b.date ?? '';
    if (da !== dbb) return da.localeCompare(dbb);
    if (a.minutes == null && b.minutes == null) return a.id.localeCompare(b.id);
    if (a.minutes == null) return 1;
    if (b.minutes == null) return -1;
    if (a.minutes !== b.minutes) return a.minutes - b.minutes;
    return a.id.localeCompare(b.id);
  });
}

export const TIME_TOLERANCE_MIN = 15;
export const SEQUENCE_TOLERANCE_MIN = 5;

/**
 * Deterministic conflict rules over cited events:
 *  1. Two sources place the same kind of key event (incident) more than TOLERANCE apart.
 *  2. A source places the incident AFTER the recorded 911 call that reports it.
 * Both times are kept exactly as written; nothing is merged into a guessed timestamp.
 */
export function detectTimeConflicts(caseId: string, events: CaseEvent[], now = new Date().toISOString()): Finding[] {
  const out: Finding[] = [];
  const incidents = events.filter((e) => e.kind === 'incident' && e.minutes != null);
  for (let i = 0; i < incidents.length; i++) {
    for (let j = i + 1; j < incidents.length; j++) {
      const a = incidents[i];
      const b = incidents[j];
      if (a.documentId === b.documentId) continue;
      if ((a.date ?? '') !== (b.date ?? '')) continue;
      const diff = Math.abs(a.minutes! - b.minutes!);
      if (diff <= TIME_TOLERANCE_MIN) continue;
      const [early, late] = a.minutes! <= b.minutes! ? [a, b] : [b, a];
      out.push({
        id: `TIME:${early.id}|${late.id}`,
        caseId,
        type: 'TIME',
        label: 'FACT',
        title: `Incident time differs by ~${diff} min`,
        explanation: `${early.code} places the incident at "${early.timeText}"; ${late.code} places it at "${late.timeText}". The sources disagree; neither time is treated as correct.`,
        question: 'Which account of the time is supported by other records?',
        refs: [...early.refs, ...late.refs],
        origin: 'rules',
        data: {
          kind: 'pair',
          a: { code: early.code, time: fmtMinutes(early.minutes), text: early.timeText, certainty: early.certainty, assumption: early.assumption },
          b: { code: late.code, time: fmtMinutes(late.minutes), text: late.timeText, certainty: late.certainty, assumption: late.assumption },
          diffMin: diff,
        },
        createdAt: now,
      });
    }
  }
  const calls = events.filter((e) => e.kind === 'call' && e.minutes != null && !/ended/i.test(e.label));
  for (const call of calls) {
    for (const inc of incidents) {
      if ((inc.date ?? '') !== (call.date ?? '')) continue;
      if (inc.minutes! > call.minutes! + SEQUENCE_TOLERANCE_MIN) {
        const diff = inc.minutes! - call.minutes!;
        out.push({
          id: `SEQ:${call.id}|${inc.id}`,
          caseId,
          type: 'TIME',
          label: 'FACT',
          title: `Incident placed ${diff} min after 911 call`,
          explanation: `${inc.code} places the incident at "${inc.timeText}", but ${call.code} records the call reporting it at "${call.timeText}".`,
          question: 'Is the sequence of events consistent across the records?',
          refs: [...call.refs, ...inc.refs],
          origin: 'rules',
          data: {
            kind: 'sequence',
            a: { code: call.code, time: fmtMinutes(call.minutes), text: call.timeText, certainty: call.certainty },
            b: { code: inc.code, time: fmtMinutes(inc.minutes), text: inc.timeText, certainty: inc.certainty, assumption: inc.assumption },
            diffMin: diff,
          },
          createdAt: now,
        });
      }
    }
  }
  return out;
}
