import Dexie, { type Table } from 'dexie';
import type {
  CaseEvent,
  CaseRecord,
  Decision,
  DocumentRecord,
  Finding,
  Job,
  LedgerEntry,
  Passage,
  Relation,
  SourceRef,
  Summary,
} from '@/core/types';

export interface CacheEntry {
  key: string;
  task: string;
  source: 'on_device' | 'in_cloud';
  model: string;
  value: unknown;
  createdAt: string;
}

export interface EntityRecord {
  id: string; // `${caseId}:${type}:${normalised name}`
  caseId: string;
  name: string;
  type: 'person' | 'place' | 'vehicle' | 'object' | 'record';
  refs: SourceRef[];
  origin: 'rules' | 'on_device' | 'in_cloud' | 'curated';
  /** e.g. witness, defendant, victim, investigator, prosecutor, alternative suspect, physical evidence */
  role?: string;
  /** documents that record this person's own account */
  statementDocs?: string[];
  /** sourced claims shown in Witness Analysis: topic → value, each with a verified quote */
  claims?: { topic: string; value: string; ref: SourceRef }[];
}

export interface SettingRow {
  key: string;
  value: unknown;
}

/** Case text stays on this device. Only case metadata and reviewer decisions are mirrored to Firestore. */
class InnocentraDB extends Dexie {
  cases!: Table<CaseRecord, string>;
  documents!: Table<DocumentRecord, string>;
  // Passage, event, finding and relation ids are only unique within a case (e.g. "WS-01·p1·¶2"),
  // so these tables are keyed by [caseId+id]. Two cases can both have a WS-01 without colliding.
  passages!: Table<Passage, [string, string]>;
  events!: Table<CaseEvent, [string, string]>;
  findings!: Table<Finding, [string, string]>;
  decisions!: Table<Decision, string>;
  summaries!: Table<Summary, string>;
  entities!: Table<EntityRecord, string>;
  relations!: Table<Relation, [string, string]>;
  ledger!: Table<LedgerEntry, string>;
  jobs!: Table<Job, string>;
  cache!: Table<CacheEntry, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super('innocentra');
    this.version(1).stores({
      cases: 'id, updatedAt',
      documents: 'id, caseId, code, status',
      passages: 'id, caseId, documentId',
      events: 'id, caseId, documentId, minutes',
      findings: 'id, caseId, type, label',
      decisions: 'id, caseId, targetId, createdAt',
      summaries: 'documentId',
      entities: 'id, caseId, type',
      ledger: 'id, caseId, at',
      jobs: 'id, caseId, status, startedAt',
      cache: 'key, task',
      settings: 'key',
    });
    this.version(2).stores({ relations: 'id, caseId, source, target' });
    this.version(3)
      .stores({
        casePassages: '[caseId+id], caseId, documentId',
        caseEvents: '[caseId+id], caseId, documentId, minutes',
        caseFindings: '[caseId+id], caseId, type, label',
        caseRelations: '[caseId+id], caseId, source, target',
        passages: null,
        events: null,
        findings: null,
        relations: null,
      })
      .upgrade(async (tx) => {
        for (const [from, to] of [['passages', 'casePassages'], ['events', 'caseEvents'], ['findings', 'caseFindings'], ['relations', 'caseRelations']])
          await tx.table(to).bulkPut(await tx.table(from).toArray());
        // Rows written under the old single-id key may have been overwritten by another case:
        // reinstall the sample packs (decisions are kept) and re-run deterministic checks on user cases.
        await tx.table('cases').toCollection().modify((c: CaseRecord) => {
          if (c.packVersion) c.packVersion = -1;
        });
      });
    this.passages = this.table('casePassages');
    this.events = this.table('caseEvents');
    this.findings = this.table('caseFindings');
    this.relations = this.table('caseRelations');
  }
}

export const db = new InnocentraDB();

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const nowIso = () => new Date().toISOString();

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return (row?.value as T) ?? fallback;
}
export const setSetting = (key: string, value: unknown) => db.settings.put({ key, value });
