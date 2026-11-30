import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, useInternalNode, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import { Icon } from '@/components/shared/Icon';
import { Avatar } from '@/components/shared/Avatar';
import { ArtIcon, type ArtIconName } from '@/components/shared/ArtIcon';
import type { NetEdge, NetNode, NetNodeType } from './model';
import { CARD_H, CARD_W, LANE_META, type Lane } from './layout';

export const NODE_STYLE: Record<NetNodeType, { color: string; label: string }> = {
  person: { color: '#A855F7', label: 'Person' },
  witness: { color: '#22D3EE', label: 'Witness' },
  evidence: { color: '#3B82F6', label: 'Evidence' },
  location: { color: '#4CFF3A', label: 'Place' },
  event: { color: '#FB923C', label: 'Event' },
};

export const EDGE_STYLE = {
  supports: { color: '#22D3EE', dash: undefined as string | undefined, label: 'Supports original theory', mark: '✓' },
  contradicts: { color: '#FF2E55', dash: '9 6', label: 'Contradicts original theory', mark: '✕' },
  neutral: { color: '#9AA6C8', dash: undefined as string | undefined, label: 'Context', mark: '' },
};

export type CardData = { n: NetNode; state: 'normal' | 'focus' | 'near' | 'dim' | 'path'; challenges: number };
export type FlowEdgeData = { e: NetEdge; state: 'normal' | 'hot' | 'dim'; par: number; showLabel: boolean };
export type HeadData = { lane: Lane; count: number };

function evidenceArt(label: string): ArtIconName {
  if (/dna|hair|print|forensic|blood|semen|sock/i.test(label)) return 'story';
  if (/call|911|audio|recording|tape/i.test(label)) return 'audio';
  if (/dashcam|video|cctv|footage|camera|videotaped/i.test(label)) return 'video';
  if (/truck|car|van|vehicle|pickup|scene/i.test(label)) return 'photo';
  if (/court|conviction|pardon|plea|trial|vacat|settlement/i.test(label)) return 'scales';
  return 'doc';
}

export function evidenceIcon(label: string) {
  if (/dna|hair|print|forensic|blood|semen|sock/i.test(label)) return 'sparkle';
  if (/call|911|audio|recording|tape/i.test(label)) return 'wave';
  if (/dashcam|video|cctv|footage|camera/i.test(label)) return 'play';
  if (/truck|car|van|vehicle|pickup/i.test(label)) return 'car';
  if (/court|conviction|pardon|plea|trial|vacat/i.test(label)) return 'shield';
  if (/statement|confession|interview|letter/i.test(label)) return 'person';
  return 'doc';
}

/** Entity card: avatar/icon, name and role, coloured by type. Contradiction count shown as a badge. */
export const CardNode = memo(function CardNode({ data, selected }: NodeProps<Node<CardData>>) {
  const { n, state, challenges } = data;
  const st = NODE_STYLE[n.type];
  const hot = state === 'focus' || state === 'path' || selected;
  const dim = state === 'dim';
  return (
    <div
      className="relative flex items-center gap-2.5 rounded-2xl px-2.5"
      style={{
        width: CARD_W,
        height: CARD_H,
        opacity: dim ? 0.16 : 1,
        transition: 'opacity .25s, box-shadow .25s, transform .2s',
        background: `linear-gradient(120deg, ${st.color}${hot ? 'aa' : '66'}, ${st.color}22 55%, rgba(16,16,22,.96))`,
        boxShadow: hot ? `0 0 0 2px ${st.color}, 0 0 40px ${st.color}aa` : `inset 0 0 0 1.5px ${st.color}aa, 0 10px 30px ${st.color}33`,
        transform: hot ? 'scale(1.04)' : undefined,
      }}
      data-net-node={n.id}
    >
      <Handle type="target" position={Position.Left} className="!pointer-events-none !opacity-0" />
      <Handle type="source" position={Position.Right} className="!pointer-events-none !opacity-0" />
      {n.type === 'person' || n.type === 'witness' ? (
        <Avatar p={{ name: n.label, role: n.entity?.role ?? (n.type === 'witness' ? 'witness' : undefined) }} size={36} />
      ) : n.type === 'event' ? (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `linear-gradient(135deg, #ffe0b3, ${st.color})`, color: '#2a1500', boxShadow: `0 6px 18px ${st.color}55` }}>
          <Icon name="clock" size={17} />
        </span>
      ) : (
        <ArtIcon name={n.type === 'location' ? 'map' : evidenceArt(`${n.label} ${n.sub}`)} size={38} />
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-semibold leading-tight text-white">{n.label}</div>
        <div className="mono mt-0.5 truncate text-[9.5px] uppercase tracking-[.08em]" style={{ color: st.color }}>
          {n.type === 'event' ? n.sub : n.sub.length > 34 ? n.sub.slice(0, 33) + '…' : n.sub}
        </div>
      </div>
      {challenges > 0 && (
        <span className="mono absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[9.5px] font-bold text-white" style={{ background: 'linear-gradient(135deg,#ff4d6d,#ff8a3d)', boxShadow: '0 0 12px rgba(255,77,109,.7)' }} title={`${challenges} contradicting link(s)`}>
          {challenges}
        </span>
      )}
    </div>
  );
});

export const ColumnHead = memo(function ColumnHead({ data }: NodeProps<Node<HeadData>>) {
  const m = LANE_META[data.lane];
  const art: ArtIconName = data.lane === 'people' ? 'story' : data.lane === 'evidence' ? 'evidence' : 'info';
  return (
    <div className="pointer-events-none flex items-center gap-2.5" style={{ width: CARD_W }}>
      <ArtIcon name={art} size={34} />
      <span className="font-display text-[16px] font-bold" style={{ color: m.color }}>
        {m.label}
      </span>
      <span className="font-display rounded-full px-2 text-[13px] font-bold text-black" style={{ background: m.color }}>
        {data.count}
      </span>
      <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, ${m.color}66, transparent)` }} />
    </div>
  );
});

/** Curved link between cards. Leaves from the side facing the other card; arcs outward within a lane. */
export const FlowEdge = memo(function FlowEdge({ id, source, target, data, selected }: EdgeProps<Edge<FlowEdgeData>>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  if (!s || !t || !data) return null;
  const sw = s.measured.width ?? CARD_W;
  const sh = s.measured.height ?? CARD_H;
  const tw = t.measured.width ?? CARD_W;
  const th = t.measured.height ?? CARD_H;
  const sp = s.internals.positionAbsolute;
  const tp = t.internals.positionAbsolute;
  const scx = sp.x + sw / 2;
  const tcx = tp.x + tw / 2;
  const sy0 = sp.y + sh / 2 + data.par * 7;
  const ty0 = tp.y + th / 2 + data.par * 7;
  let path: string;
  let mid: { x: number; y: number };
  let sx: number, tx: number;
  if (Math.abs(tcx - scx) > sw * 0.6) {
    const right = tcx > scx;
    sx = right ? sp.x + sw : sp.x;
    tx = right ? tp.x - 8 : tp.x + tw + 8;
    const k = Math.max(60, Math.abs(tx - sx) * 0.45) * (right ? 1 : -1);
    path = `M${sx},${sy0} C${sx + k},${sy0 + data.par * 10} ${tx - k},${ty0 + data.par * 10} ${tx},${ty0}`;
    mid = { x: (sx + 3 * (sx + k) + 3 * (tx - k) + tx) / 8, y: (sy0 + 3 * (sy0 + data.par * 10) + 3 * (ty0 + data.par * 10) + ty0) / 8 };
  } else {
    // same lane: arc out to the right
    sx = sp.x + sw;
    tx = tp.x + tw + 8;
    const k = 50 + Math.abs(ty0 - sy0) * 0.35 + data.par * 14;
    path = `M${sx},${sy0} C${sx + k},${sy0} ${tx + k},${ty0} ${tx},${ty0}`;
    mid = { x: (sx + 3 * (sx + k) + 3 * (tx + k) + tx) / 8, y: (sy0 + ty0) / 2 };
  }
  const st = EDGE_STYLE[data.e.kind];
  const hot = data.state === 'hot' || selected;
  const dim = data.state === 'dim';
  const illustrative = data.e.provenance === 'illustrative';
  const ai = data.e.provenance === 'ai_suggested';
  const dash = illustrative ? '2 7' : st.dash;
  const opacity = dim ? 0.06 : data.e.rejected ? 0.25 : data.e.kind === 'neutral' && !hot ? 0.45 : 1;
  const width = hot ? 3.6 : data.e.kind === 'neutral' ? 1.4 : 2.6;
  return (
    <>
      {!dim && (hot || data.e.kind !== 'neutral') && <path d={path} fill="none" stroke={st.color} strokeWidth={hot ? 14 : 7} strokeOpacity={hot ? 0.28 : 0.16} style={{ filter: 'blur(4px)' }} />}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={data.e.directed ? `url(#flow-arrow-${data.e.kind}${hot ? '-hot' : ''})` : undefined}
        interactionWidth={18}
        className={ai || (hot && data.e.kind === 'contradicts') ? 'net-dash-flow' : undefined}
        style={{ stroke: st.color, strokeWidth: width, strokeDasharray: ai ? '6 6' : dash, opacity, transition: 'opacity .25s, stroke-width .2s' }}
      />
      {!dim && (hot || data.showLabel) && (
        <EdgeLabelRenderer>
          <div className="nodrag nopan pointer-events-none absolute" style={{ transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)`, zIndex: hot ? 30 : 5 }}>
            <span
              className="mono block whitespace-nowrap rounded-full px-2.5 py-[3px] text-[10.5px] font-medium"
              style={{ color: '#fff', background: hot ? `linear-gradient(90deg, ${st.color}cc, ${st.color}88)` : 'rgba(14,14,18,.92)', boxShadow: `inset 0 0 0 1px ${st.color}aa${hot ? `, 0 0 18px ${st.color}88` : ''}` }}
            >
              {st.mark && `${st.mark} `}
              {data.e.label}
              {illustrative ? ' · illustrative' : ai ? ' · AI' : ''}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
      {!dim && !hot && !data.showLabel && data.e.kind !== 'neutral' && (
        <EdgeLabelRenderer>
          <div className="nodrag nopan pointer-events-none absolute" style={{ transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)` }}>
            <span className="grid h-[18px] w-[18px] place-items-center rounded-full text-[10px] font-bold" style={{ color: st.color, background: 'rgba(14,14,18,.95)', boxShadow: `inset 0 0 0 1px ${st.color}aa` }}>
              {st.mark}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export function FlowArrowDefs() {
  return (
    <svg className="absolute h-0 w-0" aria-hidden>
      <defs>
        {(Object.keys(EDGE_STYLE) as (keyof typeof EDGE_STYLE)[]).flatMap((k) =>
          [false, true].map((hot) => (
            <marker key={k + hot} id={`flow-arrow-${k}${hot ? '-hot' : ''}`} viewBox="0 0 12 12" refX="9" refY="6" markerWidth={hot ? 6 : 5} markerHeight={hot ? 6 : 5} orient="auto-start-reverse">
              <path d="M1,1 L11,6 L1,11 L4,6 z" fill={EDGE_STYLE[k].color} />
            </marker>
          )),
        )}
      </defs>
    </svg>
  );
}
