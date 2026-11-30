import { useMemo } from 'react';
import { ReactFlow, Background, Controls, Handle, Position, type Edge, type Node, type NodeProps, MarkerType } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { GEdge, GNode, NodeType } from './model';
import { NODE_COLOR, NODE_GLYPH } from './model';
import { Icon } from '@/components/shared/Icon';

const COL: Record<NodeType, number> = { person: 0, document: 1, recording: 1, event: 2, location: 3, object: 3 };

type NodeData = { g: GNode; dim: boolean; selected: boolean };

function EvidenceNode({ data }: NodeProps<Node<NodeData>>) {
  const { g, dim, selected } = data;
  const c = NODE_COLOR[g.type];
  return (
    <div
      className="glass-panel rounded-xl px-3 py-2 transition"
      style={{ width: 190, opacity: dim ? 0.25 : 1, borderColor: selected ? c : undefined, boxShadow: selected ? `0 0 0 1px ${c}, 0 0 24px ${c}55` : undefined }}
    >
      <Handle type="target" position={Position.Left} style={{ background: c, border: 0, width: 6, height: 6 }} />
      <div className="flex items-center gap-2">
        <span className={`grid h-7 w-7 shrink-0 place-items-center ${g.type === 'person' ? 'rounded-full' : 'rounded-md'}`} style={{ background: `${c}22`, color: c }}>
          {g.type === 'person' ? <span className="text-[11px] font-semibold">{g.label.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span> : <Icon name={NODE_GLYPH[g.type]} size={15} />}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[12.5px] font-medium text-white">{g.label}</div>
          <div className="truncate text-[10.5px] text-[var(--muted)]">{g.sub}</div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: c, border: 0, width: 6, height: 6 }} />
    </div>
  );
}

const nodeTypes = { evidence: EvidenceNode };

export default function EvidenceGraph2D({
  nodes,
  edges,
  focus,
  selectedEdge,
  onNode,
  onEdge,
}: {
  nodes: GNode[];
  edges: GEdge[];
  focus: string | null;
  selectedEdge: string | null;
  onNode: (id: string | null) => void;
  onEdge: (id: string) => void;
}) {
  const related = useMemo(() => {
    if (!focus) return null;
    const s = new Set([focus]);
    edges.forEach((e) => {
      if (e.source === focus) s.add(e.target);
      if (e.target === focus) s.add(e.source);
    });
    return s;
  }, [focus, edges]);
  const rfNodes: Node<NodeData>[] = useMemo(() => {
    const rows: Record<number, number> = {};
    const sorted = [...nodes].sort((a, b) => (a.minutes ?? 0) - (b.minutes ?? 0) || a.label.localeCompare(b.label));
    return sorted.map((g) => {
      const col = COL[g.type];
      const row = (rows[col] = (rows[col] ?? -1) + 1);
      return { id: g.id, type: 'evidence', position: { x: col * 300, y: row * 86 }, data: { g, dim: !!related && !related.has(g.id), selected: focus === g.id } };
    });
  }, [nodes, related, focus]);
  const rfEdges: Edge[] = useMemo(
    () =>
      edges.map((e) => {
        const lit = !related || (related.has(e.source) && related.has(e.target));
        const color = e.relation.startsWith('potential') ? '#FFB86B' : e.review === 'rejected' ? '#ff7a85' : e.solid ? '#58D8FF' : '#A78BFA';
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          animated: !e.solid && lit, // energy trail only on real, unreviewed edges
          label: e.id === selectedEdge ? e.relation : undefined,
          markerEnd: { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
          style: { stroke: color, strokeWidth: e.id === selectedEdge ? 2.6 : 1.4, strokeDasharray: e.solid ? undefined : '6 5', opacity: lit ? 0.95 : 0.1 },
          labelStyle: { fill: '#F1F6FC', fontSize: 11 },
          labelBgStyle: { fill: '#101B2A' },
        };
      }),
    [edges, related, selectedEdge],
  );
  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.12, maxZoom: 0.9 }}
      minZoom={0.2}
      nodesDraggable
      onNodeClick={(_, n) => onNode(n.id)}
      onEdgeClick={(_, e) => onEdge(e.id)}
      onPaneClick={() => onNode(null)}
      proOptions={{ hideAttribution: true }}
    >
      <Background color="#1d2d42" gap={28} />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}
