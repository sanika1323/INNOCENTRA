import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { createContext, useContext } from 'react';

/** Stable DOM layer for drei <Html> so its nodes never depend on R3F's event-target swap. */
const PortalCtx = createContext<React.RefObject<HTMLDivElement | null> | null>(null);
const usePortal = () => useContext(PortalCtx) ?? undefined;
import type { EntityRecord } from '@/data/db';
import type { DocketNode } from './graph';

function Atmosphere({ active }: { active: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const a = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const r = 6 + Math.random() * 14;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos(2 * Math.random() - 1);
      a.set([r * Math.sin(p) * Math.cos(t), r * Math.cos(p) * 0.6, r * Math.sin(p) * Math.sin(t)], i * 3);
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    if (active && ref.current) ref.current.rotation.y += dt * 0.012;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.03} color="#7fb8ff" transparent opacity={0.45} depthWrite={false} sizeAttenuation />
    </points>
  );
}

function Pulse({ at }: { at: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = (performance.now() - at) / 1400;
    if (!ref.current) return;
    ref.current.visible = t < 1;
    ref.current.scale.setScalar(0.6 + t * 5);
    (ref.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.7 * (1 - t));
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.95, 1, 96]} />
      <meshBasicMaterial color="#58D8FF" transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

function EvidenceObject({
  n,
  dim,
  selected,
  onHover,
  onSelect,
  enterFrom,
  reduce,
}: {
  n: DocketNode;
  dim: boolean;
  selected: boolean;
  onHover: (id: string | null) => void;
  onSelect: (n: DocketNode) => void;
  enterFrom: boolean;
  reduce: boolean;
}) {
  const portal = usePortal() as React.MutableRefObject<HTMLElement> | undefined;
  const g = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  const born = useRef(performance.now());
  const start = useMemo(() => n.pos.clone().normalize().multiplyScalar(14), [n.pos]);
  useFrame((state) => {
    if (!g.current) return;
    const k = enterFrom && !reduce ? Math.min(1, (performance.now() - born.current) / 1100) : 1;
    const e = 1 - Math.pow(1 - k, 3);
    g.current.position.lerpVectors(start, n.pos, e);
    const lift = hover || selected ? 0.18 : 0;
    g.current.position.y += lift + (reduce ? 0 : Math.sin(state.clock.elapsedTime * 0.8 + n.pos.x) * 0.04);
    const s = hover || selected ? 1.18 : 1;
    g.current.scale.lerp(new THREE.Vector3(s, s, s), 0.15);
  });
  const opacity = dim ? 0.18 : 1;
  const analyzing = n.status === 'analyzing';
  const color = new THREE.Color(n.color);
  return (
    <group
      ref={g}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        onHover(n.id);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        onHover(null);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(n);
      }}
    >
      {n.kind === 'document' && (
        <mesh>
          <boxGeometry args={[0.46, 0.6, 0.04]} />
          <meshStandardMaterial color="#0f2236" emissive={color} emissiveIntensity={hover || selected ? 0.75 : analyzing ? 0.55 : 0.22} transparent opacity={opacity * 0.92} metalness={0.5} roughness={0.25} />
        </mesh>
      )}
      {n.kind === 'person' && (
        <mesh>
          <sphereGeometry args={[0.2, 32, 32]} />
          <meshStandardMaterial color="#1a1533" emissive={color} emissiveIntensity={hover || selected ? 1 : 0.45} transparent opacity={opacity} />
        </mesh>
      )}
      {n.kind === 'finding' && (
        <mesh rotation={[0, 0, Math.PI / 4]}>
          <octahedronGeometry args={[0.17]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={hover || selected ? 1.2 : 0.6} transparent opacity={opacity} />
        </mesh>
      )}
      {(hover || selected) && (
        <mesh>
          <ringGeometry args={[0.42, 0.45, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
      <Html portal={portal} center distanceFactor={9} zIndexRange={[5, 0]} position={[0, n.kind === 'document' ? -0.5 : -0.38, 0]} style={{ pointerEvents: 'none', opacity: dim ? 0.25 : 1, transition: 'opacity .3s' }}>
        <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
          <div className="mono" style={{ fontSize: 11, color: '#E6F1FB', textShadow: '0 1px 6px #000' }}>
            {n.kind === 'finding' ? '' : n.label}
          </div>
          {(hover || selected) && (
            <div className="glass-panel" style={{ marginTop: 6, padding: '6px 9px', borderRadius: 8, fontSize: 11, color: '#cfe0f0', maxWidth: 240, whiteSpace: 'normal' }}>
              <div style={{ fontWeight: 600, color: '#fff' }}>{n.label}</div>
              <div>{n.sub}</div>
              {n.status && <div className="mono" style={{ color: n.status === 'analyzed' ? '#39D6A0' : n.status === 'analyzing' ? '#FFB86B' : '#58D8FF' }}>{n.status}</div>}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

function CameraRig({ target, reduce }: { target: THREE.Vector3 | null; reduce: boolean }) {
  const { camera, pointer } = useThree();
  const look = useRef(new THREE.Vector3());
  useFrame(() => {
    const t = target ?? new THREE.Vector3(0, 0, 0);
    const desired = target ? t.clone().add(new THREE.Vector3(0, 2.2, 5.2)) : new THREE.Vector3(0, 3.4, 11);
    if (!reduce) desired.add(new THREE.Vector3(pointer.x * 0.5, pointer.y * 0.3, 0));
    camera.position.lerp(desired, reduce ? 1 : 0.05);
    look.current.lerp(t, reduce ? 1 : 0.07);
    camera.lookAt(look.current);
  });
  return null;
}

export default function DocketScene({
  nodes,
  pulses,
  metrics,
  reduce,
  onSelect,
  focusId,
  setFocusId,
}: {
  nodes: DocketNode[];
  pulses: { id: string; at: number }[];
  metrics: { label: string; value: number; color: string; anchor: [number, number, number] }[];
  reduce: boolean;
  onSelect: (n: DocketNode) => void;
  focusId: string | null;
  setFocusId: (id: string | null) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const portalRef = useRef<HTMLDivElement>(null);
  const portal = portalRef as unknown as React.MutableRefObject<HTMLElement>;
  const [visible, setVisible] = useState(!document.hidden);
  const seen = useRef(new Set<string>());
  const firstPaint = useRef(true);
  useEffect(() => {
    const h = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
  useEffect(() => {
    firstPaint.current = false;
  }, []);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const focus = focusId ? byId.get(focusId) : null;
  const active = focus ?? (hoverId ? byId.get(hoverId) : null);
  const relatedSet = active ? new Set([active.id, ...active.related]) : null;
  const edges = useMemo(() => {
    const out: { a: DocketNode; b: DocketNode }[] = [];
    for (const n of nodes) {
      if (n.kind === 'document') out.push({ a: byId.get('case')!, b: n });
      for (const r of n.related) if (n.id < r && byId.get(r)) out.push({ a: n, b: byId.get(r)! });
    }
    return out;
  }, [nodes, byId]);
  return (
    <div className="absolute inset-0">
    <PortalCtx.Provider value={portalRef}>
    <Canvas camera={{ position: [0, 3.4, 11], fov: 50 }} dpr={[1, 1.6]} frameloop={visible ? 'always' : 'never'} onPointerMissed={() => setFocusId(null)}>
      <color attach="background" args={['#070D16']} />
      <fog attach="fog" args={['#070D16', 9, 26]} />
      <ambientLight intensity={0.5} />
      <pointLight position={[0, 4, 4]} intensity={30} color="#58D8FF" />
      <pointLight position={[-5, -2, -3]} intensity={18} color="#A78BFA" />
      {!reduce && <Atmosphere active={visible} />}
      <CameraRig target={focus ? focus.pos : null} reduce={reduce} />
      {/* central case node */}
      <mesh onClick={() => setFocusId(null)}>
        <icosahedronGeometry args={[0.62, 1]} />
        <meshStandardMaterial color="#0b2a3f" emissive="#58D8FF" emissiveIntensity={0.55} wireframe />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.36, 32, 32]} />
        <meshStandardMaterial color="#58D8FF" emissive="#58D8FF" emissiveIntensity={1.4} />
      </mesh>
      {pulses.map((p) => (
        <Pulse key={p.id} at={p.at} />
      ))}
      {edges.map(({ a, b }, i) => {
        const lit = relatedSet ? relatedSet.has(a.id) && relatedSet.has(b.id) : false;
        const dashed = b.kind === 'person' && b.ref && (b.ref as EntityRecord).origin !== 'rules';
        return (
          <Line
            key={i}
            points={[a.pos, b.pos]}
            color={lit ? '#58D8FF' : a.id === 'case' ? '#2a4866' : '#3a3f70'}
            lineWidth={lit ? 1.6 : 0.8}
            transparent
            opacity={relatedSet ? (lit ? 0.95 : 0.08) : 0.35}
            dashed={!!dashed}
            dashSize={0.12}
            gapSize={0.1}
          />
        );
      })}
      {nodes
        .filter((n) => n.kind !== 'case')
        .map((n) => {
          const isNew = !firstPaint.current && !seen.current.has(n.id);
          seen.current.add(n.id);
          return (
            <EvidenceObject
              key={n.id}
              n={n}
              dim={!!relatedSet && !relatedSet.has(n.id)}
              selected={focusId === n.id}
              onHover={setHoverId}
              onSelect={onSelect}
              enterFrom={isNew}
              reduce={reduce}
            />
          );
        })}
      {metrics.map((m) => (
        <Html portal={portal} key={m.label} position={m.anchor} center distanceFactor={11} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
            <div className="font-display" style={{ fontSize: 30, fontWeight: 500, color: m.color, textShadow: `0 0 24px ${m.color}66` }}>
              {m.value}
            </div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: '.16em', textTransform: 'uppercase', color: '#9EB0C4' }}>
              {m.label}
            </div>
          </div>
        </Html>
      ))}
    </Canvas>
    </PortalCtx.Provider>
    <div ref={portalRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
    </div>
  );
}
