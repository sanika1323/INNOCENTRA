import type { CaseEvent, DocumentRecord, Passage, SourceRef } from '@/core/types';
import { locate } from '@/core/verifier';
import { KIND_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';
import { useInvestigation } from '@/store/investigation.store';
import { useNavigate, useParams } from 'react-router-dom';

/** Two source passages side by side with their own context and timestamps. Differences are marked, not resolved. */
export function StatementCompare({
  pair,
  passages,
  docs,
  events,
  onClose,
}: {
  pair: [SourceRef, SourceRef];
  passages: Map<string, Passage>;
  docs: DocumentRecord[];
  events: CaseEvent[];
  onClose: () => void;
}) {
  const selectSource = useInvestigation((s) => s.selectSource);
  const nav = useNavigate();
  const { caseId } = useParams();
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="statement-compare">
      <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-3">
        <div>
          <div className="eyebrow" style={{ color: 'var(--amber)' }}>
            Statement comparison · differences marked, not resolved
          </div>
          <div className="font-display text-[17px]">
            {pair[0].passageId.split('·')[0]} ⇄ {pair[1].passageId.split('·')[0]}
          </div>
        </div>
        <button className="btn" onClick={onClose}>
          <Icon name="close" size={14} /> Close comparison
        </button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-4 overflow-auto p-5">
        {pair.map((ref, side) => {
          const p = passages.get(ref.passageId);
          const doc = docs.find((d) => d.id === (p?.documentId ?? ref.documentId));
          const docPs = p ? [...passages.values()].filter((x) => x.documentId === p.documentId).sort((a, b) => a.page - b.page || a.para - b.para) : [];
          const idx = docPs.findIndex((x) => x.id === p?.id);
          const ctx = docPs.slice(Math.max(0, idx - 1), idx + 2);
          const evs = events.filter((e) => e.refs.some((r) => r.passageId === ref.passageId));
          return (
            <div key={side} className="flex min-h-0 flex-col">
              <div className="mb-2 flex items-center gap-2">
                {doc && (
                  <span style={{ color: KIND_META[doc.kind].color }}>
                    <Icon name={KIND_META[doc.kind].icon} size={15} />
                  </span>
                )}
                <span className="mono text-[12px] font-semibold">{ref.passageId}</span>
                <span className="truncate text-[12px] text-[var(--muted)]">{doc?.title}</span>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {evs.length ? (
                  evs.map((e) => (
                    <span key={e.id} className="chip" style={{ color: 'var(--amber)', borderColor: 'rgba(255,184,107,.5)' }}>
                      ◷ {e.timeText}
                      {e.assumption ? ' *' : ''}
                    </span>
                  ))
                ) : (
                  <span className="mono text-[10.5px] text-[var(--muted)]">no timestamp in this passage</span>
                )}
              </div>
              <div className="source-paper flex-1 rounded-xl p-5">
                {!p && <p className="text-[var(--red)]">Passage {ref.passageId} not found.</p>}
                {ctx.map((cp) => {
                  const isT = cp.id === p?.id;
                  const loc = isT ? locate(cp.text, ref.quote) : null;
                  return (
                    <div key={cp.id} className={`mb-3 grid grid-cols-[40px_1fr] gap-2 ${isT ? '' : 'opacity-55'}`}>
                      <span className="mono pt-1 text-right text-[10px] text-[#5f7590]">¶{cp.para}</span>
                      <p className="m-0">
                        {loc ? (
                          <>
                            {cp.text.slice(0, loc.start)}
                            <mark className="hl-amber text-inherit">{cp.text.slice(loc.start, loc.end)}</mark>
                            {cp.text.slice(loc.end)}
                          </>
                        ) : (
                          cp.text
                        )}
                      </p>
                    </div>
                  );
                })}
              </div>
              <button className="btn-ghost mono mt-2 self-start rounded px-1.5 text-[11px] text-[var(--cyan)]" onClick={() => (selectSource(ref), nav(`/case/${caseId}/evidence`))}>
                open full document at this passage →
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
