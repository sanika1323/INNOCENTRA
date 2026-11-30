import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { createContext, useContext } from 'react';

/** Stable DOM layer for drei <Html> so its nodes never depend on R3F's event-target swap. */
const PortalCtx = createContext<React.RefObject<HTMLDivElement | null> | null>(null);
const usePortal = () => useContext(PortalCtx) ?? undefined;
import type { OrbitControls as OrbitImpl } from 'three-stdlib';
import type { GEdge, GNode } from './model';
import { NODE_COLOR } from './model';

/**
 * Deterministic orbital layout: documents on a ring, people float above the documents they wrote or
 * are quoted in, events hang below their source document ordered by time, places/objects on an outer ring.
 */
function layout(nodes: GNode[], edges: GEdge[]): Map<string, THREE.Vector3> {
  const pos = new Map<string, THREE.Vector3>();
  const docs = nodes.filter((n) => n.type === 'document' || n.type === 'recording');
  const ang = new Map<string, number>();
  docs.forEach((d, i) => {
    const a = (i / Math.max(1, docs.length)) * Math.PI * 2;
    ang.set(d.id, a);
    pos.set(d.id, new THREE.Vector3(Math.cos(a) * 5.2, 0, Math.sin(a) * 5.2));
  });
  const anchorOf = (n: GNode) => {
    if (n.documentId && ang.has(n.documentId)) return n.documentId;
    const e = edges.find((x) => (x.source === n.id && ang.has(x.target)) || (x.target === n.id && ang.has(x.source)));
    return e ? (ang.has(e.target) ? e.target : e.source) : null;
  };
  const groups = new Map<string, GNode[]>();
  for (const n of nodes) {
    if (pos.has(n.id)) continue;
    const key = `${n.type === 'event' ? 'ev' : n.type === 'person' ? 'p' : 'o'}:${anchorOf(n) ?? 'none'}`;
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }
  for (const [key, list] of groups) {
    const [kind, anchor] = key.split(/:(.*)/s);
    const base = anchor !== 'none' ? ang.get(anchor) ?? 0 : Math.PI / 4;
    list.sort((a, b) => (a.minutes ?? 0) - (b.minutes ?? 0));
    list.forEach((n, i) => {
      const spread = (i - (list.length - 1) / 2) * 0.32;
      if (kind === 'ev') pos.set(n.id, new THREE.Vector3(Math.cos(base + spread) * 6.4, -2.6 - (i % 2) * 0.5, Math.sin(base + spread) * 6.4));
      else if (kind === 'p') pos.set(n.id, new THREE.Vector3(Math.cos(base + spread) * 3.6, 2.6, Math.sin(base + spread) * 3.6));
      else pos.set(n.id, new THREE.Vector3(Math.cos(base + spread + 0.4) * 8, 1.2, Math.sin(base + spread + 0.4) * 8));
    });
  }
  return pos;
}

function NodeMesh({ n, p, dim, selected, onClick }: { n: GNode; p: THREE.Vector3; dim: boolean; selected: boolean; onClick: () => void }) {
  const portal = usePortal() as React.MutableRefObject<HTMLElement> | undefined;
  const ref = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const c = new THREE.Color(NODE_COLOR[n.type]);
  useFrame((s) => {
    if (!ref.current) return;
    const k = hover || selected ? 1.25 : 1;
    ref.current.scale.lerp(new THREE.Vector3(k, k, k), 0.15);
    if (n.type === 'event') ref.current.rotation.y = s.clock.elapsedTime * 0.8;
  });
  const mat = <meshStandardMaterial color={n.type === 'event' ? c : '#0d1a2a'} emissive={c} emissiveIntensity={hover || selected ? 1.1 : 0.45} transparent opacity={dim ? 0.15 : 1} />;
  return (
    <group
      ref={ref}
      position={p}
      onClick={(e) => (e.stopPropagation(), onClick())}
      onPointerOver={(e) => (e.stopPropagation(), setHover(true), (document.body.style.cursor = 'pointer'))}
      onPointerOut={() => (setHover(false), (document.body.style.cursor = ''))}
    >
      {n.type === 'person' && (
        <mesh>
          <sphereGeometry args={[0.26, 32, 32]} />
          {mat}
        </mesh>
      )}
      {(n.type === 'document' || n.type === 'recording') && (
        <mesh>
          <boxGeometry args={[0.5, 0.64, 0.05]} />
          {mat}
        </mesh>
      )}
      {n.type === 'recording' &&
        [0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} position={[-0.16 + i * 0.08, 0, 0.04]}>
            <boxGeometry args={[0.03, 0.12 + ((i * 37) % 5) * 0.05, 0.01]} />
            <meshBasicMaterial color={c} transparent opacity={dim ? 0.15 : 1} />
          </mesh>
        ))}
      {n.type === 'event' && (
        <mesh>
          <octahedronGeometry args={[0.16]} />
          {mat}
        </mesh>
      )}
      {n.type === 'location' && (
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.16, 0.4, 16]} />
          {mat}
        </mesh>
      )}
      {n.type === 'object' && (
        <mesh>
          <torusGeometry args={[0.18, 0.05, 12, 32]} />
          {mat}
        </mesh>
      )}
      <Html portal={portal} center distanceFactor={12} zIndexRange={[5, 0]} position={[0, -0.5, 0]} style={{ pointerEvents: 'none', opacity: dim ? 0.2 : 1 }}>
        <div className="mono" style={{ fontSize: 11, color: '#E6F1FB', whiteSpace: 'nowrap', textShadow: '0 1px 6px #000' }}>
          {n.label}
        </div>
      </Html>
    </group>
  );
}

function Field() {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const a = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) a.set([(Math.random() - 0.5) * 34, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 34], i * 3);
    return a;
  }, []);
  useFrame((_, dt) => ref.current && (ref.current.rotation.y += dt * 0.01));
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.035} color="#7fb8ff" transparent opacity={0.4} depthWrite={false} />
    </points>
  );
}

function Rig({ target, controls, reduce }: { target: THREE.Vector3 | null; controls: React.RefObject<OrbitImpl | null>; reduce: boolean }) {
  useFrame(({ camera }) => {
    if (!target || !controls.current) return;
    controls.current.target.lerp(target, reduce ? 1 : 0.08);
    const desired = target.clone().add(new THREE.Vector3(0, 1.2, 4.2));
    camera.position.lerp(desired, reduce ? 1 : 0.05);
    controls.current.update();
  });
  return null;
}

export default function SpatialEvidenceScene({
  nodes,
  edges,
  focus,
  selectedEdge,
  onNode,
  onEdge,
  resetKey,
  reduce,
}: {
  nodes: GNode[];
  edges: GEdge[];
  focus: string | null;
  selectedEdge: string | null;
  onNode: (id: string | null) => void;
  onEdge: (id: string) => void;
  resetKey: number;
  reduce: boolean;
}) {
  const pos = useMemo(() => layout(nodes, edges), [nodes, edges]);
  const controls = useRef<OrbitImpl | null>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(!document.hidden);
  useEffect(() => {
    const h = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  const related = useMemo(() => {
    if (!focus) return null;
    const s = new Set([focus]);
    edges.forEach((e) => (e.source === focus ? s.add(e.target) : e.target === focus && s.add(e.source)));
    return s;
  }, [focus, edges]);
  return (
    <div className="absolute inset-0">
    <PortalCtx.Provider value={portalRef}>
    <Canvas key={resetKey} camera={{ position: [0, 6, 14], fov: 50 }} dpr={[1, 1.6]} frameloop={visible ? 'always' : 'never'} onPointerMissed={() => onNode(null)}>
      <color attach="background" args={['#070D16']} />
      <fog attach="fog" args={['#070D16', 10, 28]} />
      <ambientLight intensity={0.6} />
      <pointLight position={[3, 6, 5]} intensity={40} color="#58D8FF" />
      <pointLight position={[-6, -3, -4]} intensity={25} color="#A78BFA" />
      <OrbitControls ref={controls} enableDamping makeDefault maxDistance={26} minDistance={3} />
      <gridHelper args={[30, 30, '#16324a', '#0e1d2e']} position={[0, -4, 0]} />
      {!reduce && <Field />}
      <Rig target={focus ? (pos.get(focus) ?? null) : null} controls={controls} reduce={reduce} />
      {edges.map((e) => {
        const a = pos.get(e.source);
        const b = pos.get(e.target);
        if (!a || !b) return null;
        const lit = !related || (related.has(e.source) && related.has(e.target));
        const color = e.relation.startsWith('potential') ? '#FFB86B' : e.solid ? '#58D8FF' : '#A78BFA';
        return (
          <Line
            key={e.id}
            points={[a, b]}
            color={color}
            lineWidth={e.id === selectedEdge ? 3 : lit && related ? 2 : 1}
            dashed={!e.solid}
            dashSize={0.14}
            gapSize={0.1}
            transparent
            opacity={lit ? 0.9 : 0.07}
            onClick={(ev) => (ev.stopPropagation(), onEdge(e.id))}
          />
        );
      })}
      {nodes.map((n) => (
        <NodeMesh key={n.id} n={n} p={pos.get(n.id)!} dim={!!related && !related.has(n.id)} selected={focus === n.id} onClick={() => onNode(n.id)} />
      ))}
    </Canvas>
    </PortalCtx.Provider>
    <div ref={portalRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
