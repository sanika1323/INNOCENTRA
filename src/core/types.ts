// INNOCENTRA domain model.
// Case → Document → Passage → (Event | Finding via SourceRef) → Decision.
// The passage is the atom: nothing is shown as a finding without a verified SourceRef.

export type CaseType = 'robbery' | 'assault' | 'homicide' | 'dui' | 'sexual_assault' | 'other';
/** auto = SDK hybrid (PREFER_ON_DEVICE, no gate; for public/synthetic material) · ask = Privacy Gate before any cloud call · local_only = never cloud. */
export type PrivacyMode = 'auto' | 'ask' | 'local_only';
/** historical = educational sample grounded in the public record; fictional = synthetic demo; user = created here. */
export type CaseKind = 'historical' | 'fictional' | 'user';
export type PosterTheme = 'park' | 'harbor' | 'street' | 'network';

export interface CaseSource {
  title: string;
  url: string;
}

export interface CaseRecord {
  id: string;
  title: string;
  caseRef: string;
  caseType: CaseType;
  jurisdiction: string;
  workingTheory: string;
  isSynthetic: boolean;
  privacyMode: PrivacyMode;
  createdAt: string;
  updatedAt: string;
  kind?: CaseKind;
  year?: string;
  location?: string;
  tagline?: string;
  synopsis?: string;
  outcome?: string;
  theme?: PosterTheme;
  featured?: boolean;
  sources?: CaseSource[];
  disclaimer?: string;
  packVersion?: number;
  lastOpenedAt?: string;
}

export type DocumentKind =
  | 'incident_report'
  | 'witness_statement'
  | 'call_transcript'
  | 'forensic_summary'
  | 'disclosure_log'
  | 'record_summary'
  | 'interrogation_record'
  | 'court_record'
  | 'other';
/** established = public record / original source · disputed = contested positions · synthetic = fictional demo */
export type DocBasis = 'established' | 'disputed' | 'synthetic' | 'user';

export interface DocumentRecord {
  id: string; // `${caseId}:${code}`
  caseId: string;
  code: string; // IR-01, WS-02 …
  title: string;
  kind: DocumentKind;
  author?: string;
  date?: string;
  sha256: string;
  text: string; // body text (after front matter)
  pageCount: number;
  sourceFormat: 'txt' | 'pdf' | 'paste';
  status: DocStatus;
  addedAt: string;
  basis?: DocBasis;
  eventDate?: string; // ISO date the document's clock times refer to (front matter EVENT_DATE)
}

export type DocStatus = 'received' | 'indexed' | 'analyzing' | 'analyzed' | 'failed';

export interface Passage {
  id: string; // `${code}·p${page}·¶${para}`
  caseId: string;
  documentId: string;
  code: string;
  page: number;
  para: number;
  text: string;
  charStart: number; // offset within DocumentRecord.text
  charEnd: number;
}

/** A citation. `quote` must be found verbatim (after normalisation) inside the passage. */
export interface SourceRef {
  passageId: string;
  documentId: string;
  quote: string;
  page: number;
  para: number;
  startOffset?: number; // offsets within the passage text, set by the verifier
  endOffset?: number;
  verified?: boolean;
}

export type Certainty = 'exact' | 'approx' | 'unknown';
export type EventKind = 'incident' | 'call' | 'dispatch' | 'arrival' | 'detention' | 'other';

export interface CaseEvent {
  id: string;
  caseId: string;
  documentId: string;
  code: string;
  kind: EventKind;
  label: string;
  timeText: string; // exactly as written in the source
  minutes: number | null; // minutes after midnight on the incident day, null if unknown
  certainty: Certainty;
  assumption?: string; // e.g. "PM assumed from 'evening' in the same document"
  refs: SourceRef[];
  origin: Origin;
  date?: string; // ISO date (multi-day / historical timelines)
  dateText?: string; // date exactly as the source states it
  lane?: 'witness' | 'recording' | 'report';
}

/** curated = illustrative analysis written for an educational sample case (never presented as model output). */
export type Origin = 'rules' | 'on_device' | 'in_cloud' | 'human' | 'curated';

export type FindingType = 'TIME' | 'MISSING' | 'LEAD' | 'DIFF';
/** FACT = established by the cited record · DISPUTED = a contested claim · HYPOTHESIS = AI/analyst hypothesis. */
export type FindingLabel = 'FACT' | 'DISPUTED' | 'HYPOTHESIS' | 'MISSING' | 'UNVERIFIED';
export type FindingCategory = 'overlooked' | 'contradiction' | 'alternative' | 'unresolved';
export type Priority = 'high' | 'medium' | 'low';

export interface Finding {
  id: string; // deterministic for rule findings so re-runs don't duplicate
  caseId: string;
  type: FindingType;
  label: FindingLabel;
  title: string; // ≤ 8 words
  explanation: string;
  question?: string;
  refs: SourceRef[];
  origin: Origin;
  model?: string;
  data?: Record<string, unknown>; // widget payload (times, record name …)
  category?: FindingCategory;
  priority?: Priority;
  createdAt: string;
}

/** A relationship on the Evidence Network. Every relation carries its basis and is grounded or marked illustrative. */
export type RelationKind = 'supports' | 'contradicts' | 'neutral';
export type RelationProvenance = 'documented' | 'ai_suggested' | 'illustrative';
export interface Relation {
  id: string;
  caseId: string;
  source: string; // node id
  target: string;
  label: string;
  kind: RelationKind; // relative to the original investigation theory
  provenance: RelationProvenance;
  basis: string;
  refs: SourceRef[];
  directed: boolean;
}

export type DecisionValue = 'confirmed' | 'rejected' | 'needs_review' | 'resolved';
/** Non-status audit entries: flags and reviewer notes. */
export type AuxDecision = 'flagged' | 'unflagged' | 'note';
export type DecisionTarget = 'finding' | 'edge';

/** Append-only audit entry. The latest entry per target is the current state. */
export interface Decision {
  id: string;
  caseId: string;
  targetType: DecisionTarget;
  targetId: string;
  decision: DecisionValue | 'undo' | AuxDecision;
  rationale?: string;
  reviewerId: string;
  reviewerName: string;
  createdAt: string;
  syncedTo: 'local' | 'firestore';
}

export interface LedgerEntry {
  id: string;
  caseId: string;
  task: string;
  requestedLane: 'local' | 'cloud';
  inferenceSource: 'on_device' | 'in_cloud' | 'cache' | 'none';
  cachedFrom?: 'on_device' | 'in_cloud';
  outcome: 'ok' | 'failed' | 'skipped' | 'queued' | 'invalid';
  reason: string;
  ms: number;
  passagesSent?: number;
  at: string;
}

export interface Summary {
  documentId: string;
  claims: { text: string; ref: SourceRef }[];
  origin: Origin;
  createdAt: string;
}

export interface Job {
  id: string;
  caseId: string;
  documentId?: string;
  kind: 'intake' | 'analyze' | 'rules' | 'compare' | 'fairness' | 'report';
  status: 'running' | 'done' | 'failed' | 'queued';
  progress: number; // 0..1, reported by real steps
  message: string;
  startedAt: string;
  endedAt?: string;
}
