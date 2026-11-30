import { memo } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position, useInternalNode, useViewport, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import type { NetEdge, NetNode, NetNodeType } from './model';

export const NODE_STYLE: Record<NetNodeType, { color: string; size: number; label: string }> = {
  person: { color: '#A78BFA', size: 62, label: 'Person' },
  witness: { color: '#58D8FF', size: 62, label: 'Witness' },
  evidence: { color: '#4F8CFF', size: 56, label: 'Evidence' },
  location: { color: '#39D6A0', size: 54, label: 'Location' },
  event: { color: '#FFB86B', size: 48, label: 'Event' },
};

export const EDGE_STYLE = {
  supports: { color: '#58D8FF', dash: undefined as string | undefined, label: 'Supports original theory' },
  contradicts: { color: '#FF6B7A', dash: '8 6', label: 'Contradicts original theory' },
  neutral: { color: '#8DA2C0', dash: undefined as string | undefined, label: 'Context' },
};

export type IntelNodeData = { n: NetNode; state: 'normal' | 'focus' | 'near' | 'far' | 'dim' | 'path'; degree: number };
export type IntelEdgeData = { e: NetEdge; state: 'normal' | 'hot' | 'dim'; curv: number; showLabel: boolean };

const initials = (s: string) =>
  s
    .replace(/\(.*?\)/g, '')
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && !/^(officer|jr\.?|the)$/i.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

function Glyph({ type, label }: { type: NetNodeType; label: string }) {
  const c = NODE_STYLE[type].color;
  if (type === 'person' || type === 'witness')
    return <span className="font-display text-[17px] font-semibold text-white">{initials(label) || '?'}</span>;
  if (type === 'location')
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8">
        <path d="M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11Z" />
        <circle cx="12" cy="10" r="2.2" />
      </svg>
    );
  if (type === 'event')
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1b1203" strokeWidth="2.2" style={{ transform: 'rotate(-45deg)' }}>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </svg>
    );
  const dna = /dna|hair|print|forensic/i.test(label);
  const rec = /record|recording|dashcam|letter|statement|confession|report|pardon|conviction|reinvestigation/i.test(label);
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="1.8">
      {dna ? <path d="M7 3c0 6 10 6 10 12s-10 3-10 6M17 3c0 6-10 6-10 12s10 3 10 6M8 7h8M8 17h8" /> : rec ? <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5" /> : <path d="M4 8l8-5 8 5v8l-8 5-8-5z M12 3v18 M4 8l8 5 8-5" />}
    </svg>
  );
}

export const IntelNode = memo(function IntelNode({ data, selected }: NodeProps<Node<IntelNodeData>>) {
  const { n, state, degree } = data;
  const st = NODE_STYLE[n.type];
  const size = st.size + Math.min(14, degree * 1.5);
  const dim = state === 'dim' || state === 'far';
  const hot = state === 'focus' || state === 'path' || selected;
  const shape = n.type === 'event' ? 'rotate(45deg)' : undefined;
  const radius = n.type === 'person' || n.type === 'witness' ? '50%' : n.type === 'event' ? '8px' : '14px';
  return (
    <div style={{ width: size, height: size, opacity: dim ? 0.16 : state === 'near' ? 0.9 : 1, transition: 'opacity .25s' }} className="relative" data-net-node={n.id}>
      <Handle type="target" position={Position.Top} className="!pointer-events-none !opacity-0" />
      <Handle type="source" position={Position.Bottom} className="!pointer-events-none !opacity-0" />
      {hot && <div className="absolute -inset-3 animate-pulse rounded-full" style={{ background: `radial-gradient(circle, ${st.color}55, transparent 70%)` }} />}
      <div
        className="absolute inset-0 grid place-items-center"
        style={{
          transform: shape,
          borderRadius: radius,
          background:
            n.type === 'event'
              ? `linear-gradient(135deg, #ffd7a1, ${st.color})`
              : `radial-gradient(circle at 30% 25%, ${st.color}55, #0b1222 72%)`,
          border: `${hot ? 2.5 : 1.5}px solid ${st.color}`,
          boxShadow: hot ? `0 0 0 4px ${st.color}33, 0 0 28px ${st.color}aa` : `0 0 18px ${st.color}33, inset 0 1px 0 rgba(255,255,255,.12)`,
        }}
      >
        <div style={{ transform: n.type === 'event' ? 'rotate(-45deg)' : undefined }}>
          <Glyph type={n.type} label={n.label} />
        </div>
      </div>
      {n.type === 'witness' && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-[#58D8FF] text-[10px] font-bold text-[#04121c]">W</span>}
      <div className="pointer-events-none absolute left-1/2 top-full mt-2 w-[170px] -translate-x-1/2 text-center">
        <div className="truncate text-[12.5px] font-medium text-white" style={{ textShadow: '0 1px 8px #000' }}>
          {n.label}
        </div>
        <div className="mono truncate text-[9.5px] uppercase tracking-[.08em]" style={{ color: st.color }}>
          {n.sub}
        </div>
      </div>
    </div>
  );
});

/** Floating edge: meets each node at its outline, curves apart when two entities share several links. */
export const IntelEdge = memo(function IntelEdge({ id, source, target, data, selected }: EdgeProps<Edge<IntelEdgeData>>) {
  const s = useInternalNode(source);
  const t = useInternalNode(target);
  const { zoom } = useViewport();
  if (!s || !t || !data) return null;
  const sw = s.measured.width ?? 50;
  const tw = t.measured.width ?? 50;
  const sc = { x: s.internals.positionAbsolute.x + sw / 2, y: s.internals.positionAbsolute.y + (s.measured.height ?? sw) / 2 };
  const tc = { x: t.internals.positionAbsolute.x + tw / 2, y: t.internals.positionAbsolute.y + (t.measured.height ?? tw) / 2 };
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const sx = sc.x + ux * (sw / 2 + 6);
  const sy = sc.y + uy * (sw / 2 + 6);
  const tx = tc.x - ux * (tw / 2 + 10);
  const ty = tc.y - uy * (tw / 2 + 10);
  const off = data.curv * 46;
  const mx = (sx + tx) / 2 - uy * off;
  const my = (sy + ty) / 2 + ux * off;
  const path = data.curv ? `M${sx},${sy} Q${mx},${my} ${tx},${ty}` : `M${sx},${sy} L${tx},${ty}`;
  const lx = data.curv ? (sx + 2 * mx + tx) / 4 : (sx + tx) / 2;
  const ly = data.curv ? (sy + 2 * my + ty) / 4 : (sy + ty) / 2;
  const k = EDGE_STYLE[data.e.kind];
  const hot = data.state === 'hot' || selected;
  const dash = data.e.provenance === 'illustrative' ? '2 6' : k.dash;
  const opacity = data.state === 'dim' ? 0.08 : data.e.rejected ? 0.25 : 1;
  const marker = data.e.directed ? `url(#net-arrow-${data.e.kind}${hot ? '-hot' : ''})` : undefined;
  return (
    <>
      {hot && <path d={path} fill="none" stroke={k.color} strokeWidth={10} strokeOpacity={0.18} style={{ filter: 'blur(3px)' }} />}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={marker}
        interactionWidth={22}
        className={data.e.provenance === 'ai_suggested' ? 'net-edge-ai' : undefined}
        style={{ stroke: k.color, strokeWidth: hot ? 3 : 2, strokeDasharray: dash, opacity, transition: 'opacity .25s' }}
      />
      {!(data.showLabel || hot || zoom >= 1.05) && data.e.kind !== 'neutral' && opacity > 0.2 && (
        <EdgeLabelRenderer>
          <div className="nodrag nopan pointer-events-auto absolute" style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }} title={data.e.label}>
            <span className="grid h-[18px] w-[18px] place-items-center rounded-full border text-[10px] font-bold" style={{ color: k.color, borderColor: `${k.color}99`, background: 'rgba(7,11,22,.92)' }}>
              {data.e.kind === 'contradicts' ? '✕' : '✓'}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
      {(data.showLabel || hot || zoom >= 1.05) && zoom > 0.42 && opacity > 0.2 && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-auto absolute"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, zIndex: hot ? 20 : 5 }}
          >
            <span
              className="mono block whitespace-nowrap rounded-full border px-2 py-[2px] text-[10.5px] font-medium"
              style={{
                color: hot ? '#fff' : '#dbe6f6',
                background: hot ? `${k.color}33` : 'rgba(7,11,22,.88)',
                borderColor: `${k.color}${hot ? 'ff' : '66'}`,
                boxShadow: hot ? `0 0 14px ${k.color}66` : undefined,
              }}
            >
              {data.e.kind === 'contradicts' ? '✕ ' : data.e.kind === 'supports' ? '✓ ' : ''}
              {data.e.label}
              {data.e.provenance === 'illustrative' ? ' · illustrative' : data.e.provenance === 'ai_suggested' ? ' · AI' : ''}
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

export function ArrowDefs() {
  return (
    <svg className="absolute h-0 w-0" aria-hidden>
      <defs>
        {(Object.keys(EDGE_STYLE) as (keyof typeof EDGE_STYLE)[]).flatMap((k) =>
          [false, true].map((hot) => (
            <marker key={k + hot} id={`net-arrow-${k}${hot ? '-hot' : ''}`} viewBox="0 0 12 12" refX="10" refY="6" markerWidth={hot ? 7 : 6} markerHeight={hot ? 7 : 6} orient="auto-start-reverse">
              <path d="M1,1 L11,6 L1,11 L4,6 z" fill={EDGE_STYLE[k].color} />
            </marker>
          )),
        )}
      </defs>
    </svg>
  );
}
