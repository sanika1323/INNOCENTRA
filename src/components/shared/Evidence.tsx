import { useId } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Decision, DocumentKind, Finding, FindingLabel, FindingType, SourceRef } from '@/core/types';
import { useInvestigation } from '@/store/investigation.store';
import { Icon } from './Icon';

export const TYPE_META: Record<FindingType, { label: string; color: string; icon: string; short: string }> = {
  TIME: { label: 'Potential time conflict', short: 'Time conflict', color: 'var(--amber)', icon: 'clock' },
  MISSING: { label: 'Missing record', short: 'Missing record', color: '#93a4b8', icon: 'ghost' },
  LEAD: { label: 'Open question', short: 'Open question', color: 'var(--violet)', icon: 'question' },
  DIFF: { label: 'Statement difference', short: 'Statement diff', color: 'var(--cyan)', icon: 'split' },
};

const LABEL_META: Record<FindingLabel, { text: string; color: string; title: string }> = {
  FACT: { text: 'Established fact', color: '#7fe3c0', title: 'Stated by the cited record; every quote was found verbatim in the source.' },
  DISPUTED: { text: 'Disputed claim', color: '#ffb86b', title: 'A contested position. The source records that it was claimed, not that it is true.' },
  HYPOTHESIS: { text: 'AI hypothesis', color: 'var(--violet)', title: 'An AI-, rule- or analyst-suggested question for a human. Not an established fact.' },
  MISSING: { text: 'Not in materials', color: '#b8c4d2', title: 'The record is referenced but absent from the provided materials.' },
  UNVERIFIED: { text: 'Unverified', color: 'var(--red)', title: 'At least one quote could not be found in the source. Cannot be confirmed until a source is attached.' },
};

export function LabelTag({ label }: { label: FindingLabel }) {
  const m = LABEL_META[label];
  return (
    <span className="tag" style={{ color: m.color }} title={m.title}>
      {m.text}
    </span>
  );
}

export function TypeTag({ type }: { type: FindingType }) {
  const m = TYPE_META[type];
  return (
    <span className="eyebrow inline-flex items-center gap-1.5" style={{ color: m.color }}>
      <Icon name={m.icon} size={13} /> {m.short}
    </span>
  );
}

export const KIND_META: Record<DocumentKind, { label: string; icon: string; color: string }> = {
  incident_report: { label: 'Incident report', icon: 'doc', color: '#58D8FF' },
  witness_statement: { label: 'Witness statement', icon: 'person', color: '#A78BFA' },
  call_transcript: { label: 'Call transcript', icon: 'wave', color: '#7FE3C0' },
  forensic_summary: { label: 'Forensic summary', icon: 'sparkle', color: '#FFB86B' },
  disclosure_log: { label: 'Disclosure log', icon: 'report', color: '#9EB0C4' },
  record_summary: { label: 'Record summary', icon: 'report', color: '#8fb4ff' },
  interrogation_record: { label: 'Interrogation record', icon: 'person', color: '#A78BFA' },
  court_record: { label: 'Court record', icon: 'shield', color: '#7FE3C0' },
  other: { label: 'Document', icon: 'doc', color: '#9EB0C4' },
};

/** Citation chip. Selecting it sets the shared source and navigates the Case Desk to the exact passage. */
export function SourceCitation({ refData, compact = false, navigate: doNav = true }: { refData: SourceRef; compact?: boolean; navigate?: boolean }) {
  const selectSource = useInvestigation((s) => s.selectSource);
  const nav = useNavigate();
  const { caseId } = useParams();
  const id = `cite-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const code = refData.passageId.split('·')[0];
  return (
    <button
      type="button"
      id={id}
      className="chip"
      style={refData.verified === false ? { borderColor: 'var(--red)', color: 'var(--red)' } : undefined}
      title={refData.verified === false ? 'Quote not found in this passage' : `“${refData.quote}”`}
      onClick={(e) => {
        e.stopPropagation();
        selectSource(refData, id);
        if (doNav && caseId) nav(`/case/${caseId}/evidence`);
      }}
    >
      {refData.verified === false ? '⚠ ' : ''}
      {compact ? `${code}·¶${refData.para}` : `${code} · p${refData.page} · ¶${refData.para}`}
    </button>
  );
}

const DECISION_META: Record<string, { text: string; color: string; icon: string }> = {
  confirmed: { text: 'Confirmed', color: 'var(--green)', icon: 'check' },
  rejected: { text: 'Rejected', color: '#ff9aa2', icon: 'x' },
  needs_review: { text: 'Needs review', color: 'var(--amber)', icon: 'flag' },
  resolved: { text: 'Resolved', color: '#9ad7ff', icon: 'check' },
};

export function ReviewStatus({ decision }: { decision: Decision | null }) {
  if (!decision)
    return (
      <span className="tag" style={{ color: 'var(--muted)' }}>
        Review required
      </span>
    );
  const m = DECISION_META[decision.decision];
  return (
    <span className="tag" style={{ color: m.color }} title={`${decision.reviewerName} · ${decision.createdAt.slice(0, 16).replace('T', ' ')}`}>
      <Icon name={m.icon} size={11} /> {m.text}
    </span>
  );
}

export function OriginBadge({ origin }: { origin: Finding['origin'] }) {
  const map = {
    rules: { t: 'Deterministic rule', c: 'var(--amber)' },
    on_device: { t: 'Gemini Nano · on device', c: 'var(--green)' },
    in_cloud: { t: 'Gemini · cloud', c: 'var(--cyan)' },
    human: { t: 'Reviewer', c: 'var(--green)' },
    curated: { t: 'Illustrative analysis (sample case)', c: 'var(--violet)' },
  } as const;
  const m = map[origin];
  return (
    <span className="mono text-[10.5px]" style={{ color: m.c }}>
      ● {m.t}
    </span>
  );
}
