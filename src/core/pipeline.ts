import type { CaseEvent, DocumentRecord, Finding, Passage } from './types';
import { extractEvents } from './timeExtract';
import { detectTimeConflicts, orderEvents } from './timeline';
import { detectMissingRecords, type RecordMention } from './missingRefs';
import { detectSingleSourceLeads } from './leads';
import { groundFinding } from './verifier';

export interface RulesOutput {
  events: CaseEvent[];
  findings: Finding[];
}

/** Runs every deterministic rule over the case and grounds each finding with the verifier. */
export function runRules(
  caseId: string,
  docs: DocumentRecord[],
  passages: Passage[],
  aiEvents: CaseEvent[] = [],
  aiMentions: RecordMention[] = [],
): RulesOutput {
  const byDoc = new Map<string, Passage[]>();
  for (const p of passages) byDoc.set(p.documentId, [...(byDoc.get(p.documentId) ?? []), p]);
  const ruleEvents = docs.flatMap((d) => extractEvents(d, byDoc.get(d.id) ?? []));
  const events = orderEvents(dedupeEvents([...ruleEvents, ...aiEvents]));
  const findings = [
    ...detectTimeConflicts(caseId, events),
    ...detectMissingRecords(caseId, docs, byDoc, aiMentions),
    ...detectSingleSourceLeads(caseId, docs, byDoc),
  ].map((f) => groundFinding(f, passages));
  return { events, findings };
}

/** AI events that duplicate a rules event (same passage + same minute) are dropped. */
function dedupeEvents(events: CaseEvent[]): CaseEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    const k = `${e.refs[0]?.passageId}|${e.minutes}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
