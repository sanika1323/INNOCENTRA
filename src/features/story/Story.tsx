import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useCase, useDocuments, useEntities, useEvents, useFindings, usePassages, useRelations, useReviewQueue } from '@/data/hooks';
import { categoryOf, CATEGORY_META, priorityOf } from '@/core/categories';
import type { FindingCategory } from '@/core/types';
import { CasePoster } from '@/components/art/CasePoster';
import { KindBadge } from '@/components/shell/CaseLayout';
import { ArtIcon, CATEGORY_ART, type ArtIconName } from '@/components/shared/ArtIcon';
import { Icon } from '@/components/shared/Icon';
import { buildStory, PHASES } from './storyModel';
import { StoryTimeline } from './StoryTimeline';

const CATS: FindingCategory[] = ['overlooked', 'contradiction', 'alternative', 'unresolved'];
const CAT_SHORT: Record<FindingCategory, string> = { overlooked: 'Overlooked', contradiction: 'Contradictions', alternative: 'Alternatives', unresolved: 'Open questions' };

/** Story: the case at a glance. Banner with four numbers, the storyline, four finding tiles. Few words. */
export default function Story() {
  const { caseId } = useParams();
  const c = useCase(caseId);
  const docs = useDocuments(caseId);
  const entities = useEntities(caseId);
  const events = useEvents(caseId);
  const findings = useFindings(caseId);
  const passages = usePassages(caseId);
  const relations = useRelations(caseId) ?? [];
  const queue = useReviewQueue(caseId) ?? [];
  const nav = useNavigate();
  const go = (p: string) => nav(`/case/${caseId}/${p}`);

  const beats = useMemo(
    () => (docs && entities && events && findings && passages ? buildStory({ docs, entities, events, findings, passages }) : []),
    [docs, entities, events, findings, passages],
  );
  const byCat = useMemo(() => {
    const m: Record<FindingCategory, typeof queue> = { overlooked: [], contradiction: [], alternative: [], unresolved: [] };
    queue.forEach((q) => m[categoryOf(q.finding)].push(q));
    CATS.forEach((k) => m[k].sort((a, b) => ['high', 'medium', 'low'].indexOf(priorityOf(a.finding)) - ['high', 'medium', 'low'].indexOf(priorityOf(b.finding))));
    return m;
  }, [queue]);
  const supports = relations.filter((r) => r.kind === 'supports').length;
  const challenges = relations.filter((r) => r.kind === 'contradicts').length + byCat.contradiction.length + byCat.overlooked.length;
  const people = (entities ?? []).filter((e) => e.type === 'person');
  const usedPhases = [...new Set(beats.map((b) => b.phase))];

  if (!c || !caseId) return null;
  const tilt = supports + challenges ? challenges / (supports + challenges) : 0;
  const STATS: { label: string; value: number; art: ArtIconName; color: string; to: string; id: string }[] = [
    { label: 'Evidence', value: docs?.length ?? 0, art: 'evidence', color: '#3B82F6', to: 'evidence', id: 'evidence' },
    { label: 'People', value: people.length, art: 'story', color: '#4CFF3A', to: 'evidence?view=people', id: 'people' },
    { label: 'Conflicts', value: byCat.contradiction.length, art: 'alert', color: '#FF3B4E', to: 'fairness', id: 'contradictions' },
    { label: 'Questions', value: byCat.unresolved.length + byCat.overlooked.length, art: 'warn', color: '#FBBF24', to: 'fairness', id: 'open-questions' },
  ];
  return (
    <div className="h-full overflow-y-auto" data-testid="story">
      <div className="mx-auto max-w-[1600px] space-y-7 px-6 pb-16 pt-5">
        {/* banner */}
        <motion.section initial={{ opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} className="relative overflow-hidden rounded-[30px] ring-1 ring-white/10">
          <CasePoster theme={c.theme} seed={c.id} className="absolute inset-0 h-full w-full [filter:saturate(1.5)_brightness(1.3)]" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,11,15,.95)_0%,rgba(11,11,15,.7)_45%,rgba(11,11,15,.35)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#4cff3a] via-[#3b82f6] via-60% to-[#a855f7]" />
          <div className="relative grid grid-cols-1 items-center gap-6 p-8 xl:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <KindBadge kind={c.kind} />
              <h2 className="font-display mt-3 text-[clamp(30px,3.2vw,50px)] font-bold leading-[1.02]">{c.title}</h2>
              {c.tagline && <p className="mt-2 text-[17px] text-[#e4e4ec]">{c.tagline}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {c.outcome && (
                  <span className="inline-flex items-center gap-2 rounded-full bg-[rgba(76,255,58,.16)] px-3.5 py-1.5 text-[13px] font-medium text-[#b6ff9e] ring-1 ring-[rgba(76,255,58,.5)]">
                    <Icon name="shield" size={14} /> {c.outcome}
                  </span>
                )}
                <button onClick={() => go('fairness')} className="inline-flex items-center gap-2.5 rounded-full bg-black/40 px-3.5 py-1.5 text-[12.5px] ring-1 ring-white/15 hover:ring-white/40" title="Sourced links that support vs challenge the original theory" data-testid="story-theory">
                  <span className="text-[#7cc4ff]">✓ {supports}</span>
                  <span className="flex h-2 w-28 overflow-hidden rounded-full bg-white/10">
                    <span className="h-full bg-gradient-to-r from-[#2a6fff] to-[#58d8ff]" style={{ width: `${(1 - tilt) * 100}%` }} />
                    <span className="h-full bg-gradient-to-r from-[#ff3b4e] to-[#ff8a3d]" style={{ width: `${tilt * 100}%` }} />
                  </span>
                  <span className="text-[#ff8a8a]">✕ {challenges}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {STATS.map((s, i) => (
                <motion.button
                  key={s.label}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.06 }}
                  whileHover={{ y: -4 }}
                  onClick={() => go(s.to)}
                  className="flex w-[124px] flex-col items-center rounded-3xl bg-black/45 px-3 pb-3 pt-4 backdrop-blur ring-1"
                  style={{ ['--tw-ring-color' as string]: `${s.color}77`, boxShadow: `0 12px 40px ${s.color}30` }}
                  data-testid={`metric-${s.id}`}
                >
                  <ArtIcon name={s.art} size={52} />
                  <span className="font-display mt-2 text-[34px] font-bold leading-none" style={{ color: s.color }}>
                    {s.value}
                  </span>
                  <span className="mt-1 text-[12px] text-[#d4d4de]">{s.label}</span>
                </motion.button>
              ))}
            </div>
          </div>
        </motion.section>

        {/* storyline */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ArtIcon name="story" size={38} />
              <h3 className="font-display text-[24px] font-semibold">
                The <span className="text-parrot">story</span>
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {usedPhases.map((p) => (
                <span key={p} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium" style={{ color: PHASES[p].color, background: `${PHASES[p].color}1f` }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: PHASES[p].color, boxShadow: `0 0 8px ${PHASES[p].glow}` }} />
                  {PHASES[p].label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(255,59,78,.15)] px-3 py-1 text-[12px] font-medium text-[#ff8a95]">⚡ conflict</span>
            </div>
          </div>
          <StoryTimeline beats={beats} caseId={caseId} />
        </section>

        {/* what the review found */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ArtIcon name="scales" size={38} />
              <h3 className="font-display text-[24px] font-semibold">Second look</h3>
            </div>
            <button className="btn btn-primary" onClick={() => go('fairness')} data-testid="story-fairness">
              Fairness Review →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {CATS.map((k, i) => {
              const m = CATEGORY_META[k];
              const top = byCat[k][0]?.finding;
              return (
                <motion.button
                  key={k}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                  whileHover={{ y: -5 }}
                  onClick={() => nav(`/case/${caseId}/fairness${top ? `#${encodeURIComponent(top.id)}` : ''}`)}
                  className="shine relative flex items-center gap-4 overflow-hidden rounded-3xl p-5 text-left"
                  style={{ background: `linear-gradient(130deg, ${m.color}40, ${m.color}10 55%, #131318)`, boxShadow: `inset 0 0 0 1px ${m.color}55` }}
                  data-testid={`story-cat-${k}`}
                >
                  <ArtIcon name={CATEGORY_ART[k]} size={60} />
                  <div className="min-w-0">
                    <div className="font-display text-[38px] font-bold leading-none" style={{ color: m.color }}>
                      {byCat[k].length}
                    </div>
                    <div className="mt-1 text-[14px] font-medium">{CAT_SHORT[k]}</div>
                    {top && <div className="mt-1 truncate text-[12px] text-[#b9b9c6]">{top.title}</div>}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {c.sources && c.sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--muted)]">
            <Icon name="link" size={13} />
            {c.sources.map((s) => (
              <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="chip hover:text-white">
                {s.title} ↗
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
