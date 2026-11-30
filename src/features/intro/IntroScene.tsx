import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import gsap from 'gsap';

/**
 * Launch sequence (~4.5 s), driven by one GSAP timeline:
 *  0.0–0.4  black · a thin cyan sound-wave of light
 *  0.4–1.15 thousands of particles gather into the INNOCENTRA mark
 *  1.15–1.75 the mark unfolds into an evidence network; document / audio / image glyphs emerge
 *  1.7–2.6  camera pushes forward through the network into the evidence field (the hero plate),
 *           holographic evidence screens stream past the camera
 *  2.5–4.5  the field lives (slow push, parallax, sphere shimmer, pulsing floor ring, drifting screens)
 *           and the title appears; then the camera dives into the sphere and the workspace resolves
 */

const N = 4200;
export const HERO_SRC = '/intro/evidence-field.webp';

type Drive = { p: number; cam: number; fade: number; world: number; warp: number };

/* ---------------- particle formations ---------------- */
function formations() {
  const wave = new Float32Array(N * 3);
  const mark = new Float32Array(N * 3);
  const net = new Float32Array(N * 3);
  const rnd = (a: number) => (Math.random() - 0.5) * a;
  const hubs: [number, number, number][] = [
    [0, 0, 0], [0, 1.9, -0.4], [1.7, -0.95, 0.3], [-1.7, -0.95, 0.2], [2.7, 1.4, -1], [-2.8, 1.3, -0.8],
    [0.4, -2.5, -0.6], [-1.1, 2.9, -1.4], [3.5, -0.3, -1.6], [-3.4, -0.6, -1.2], [1.6, 2.6, -2], [-2, -2.3, -1.5],
  ];
  for (let i = 0; i < N; i++) {
    const t = i / N;
    const x = (t - 0.5) * 8;
    const env = Math.exp(-x * x * 0.35);
    wave.set([x, Math.sin(x * 5.5) * 0.24 * env * Math.sin(x * 1.3 + 1) + rnd(0.004), rnd(0.01)], i * 3);
    const r = Math.random();
    if (r < 0.55) {
      const a = Math.random() * Math.PI * 2;
      const on = Math.floor((a / (Math.PI * 2)) * 28) % 2 === 0;
      const rr = 1.9 + rnd(on ? 0.05 : 0.02);
      mark.set([Math.cos(a) * rr, Math.sin(a) * rr, rnd(0.06)], i * 3);
    } else if (r < 0.74) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * 0.55;
      mark.set([Math.cos(a) * rr, Math.sin(a) * rr, rnd(0.1)], i * 3);
    } else if (r < 0.88) {
      const s = hubs[1 + (i % 3)];
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * 0.24;
      mark.set([s[0] + Math.cos(a) * rr, s[1] + Math.sin(a) * rr, rnd(0.08)], i * 3);
    } else {
      const s = hubs[1 + (i % 3)];
      const k = 0.3 + Math.random() * 0.7;
      mark.set([s[0] * k + rnd(0.02), s[1] * k + rnd(0.02), rnd(0.03)], i * 3);
    }
    const h = hubs[i % hubs.length];
    if (i % 3 === 0) {
      const k = Math.random();
      net.set([h[0] * k + rnd(0.04), h[1] * k + rnd(0.04), h[2] * k + rnd(0.04)], i * 3);
    } else {
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(2 * Math.random() - 1);
      const rr = 0.1 + Math.random() * 0.3;
      net.set([h[0] + rr * Math.sin(b) * Math.cos(a), h[1] + rr * Math.sin(b) * Math.sin(a), h[2] + rr * Math.cos(b)], i * 3);
    }
  }
  return { wave, mark, net };
}

function Particles({ drive }: { drive: React.MutableRefObject<Drive> }) {
  const ref = useRef<THREE.Points>(null);
  const { wave, mark, net } = useMemo(formations, []);
  const scatter = useMemo(() => {
    const a = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) a[i] = (Math.random() - 0.5) * 18;
    return a;
  }, []);
  const pos = useMemo(() => new Float32Array(wave), [wave]);
  const colors = useMemo(() => {
    const c = new Float32Array(N * 3);
    const cy = new THREE.Color('#58D8FF');
    const vi = new THREE.Color('#A78BFA');
    const wh = new THREE.Color('#E8FBFF');
    for (let i = 0; i < N; i++) {
      const col = Math.random() < 0.12 ? wh : cy.clone().lerp(vi, Math.random() * 0.7);
      c.set([col.r, col.g, col.b], i * 3);
    }
    return c;
  }, []);
  const { camera } = useThree();
  useFrame((state) => {
    const { p, cam, fade } = drive.current;
    const g = ref.current?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!g || !ref.current) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < N * 3; i++) {
      let v: number;
      if (p < 1) {
        // the wave breathes, a few stray particles drift in from the dark
        const k = Math.max(0, p - 0.5) * 2;
        v = wave[i] + (i % 3 === 1 ? Math.sin(i * 0.05 + k * 6) * 0.02 * k : 0);
      } else if (p < 2) {
        const k = THREE.MathUtils.smootherstep(p - 1, 0, 1);
        const mid = scatter[i] * 0.22 * Math.sin(Math.PI * k); // particles swirl in rather than sliding
        v = wave[i] * (1 - k) + mark[i] * k + mid;
      } else {
        const k = THREE.MathUtils.smootherstep(Math.min(1, p - 2), 0, 1);
        v = mark[i] * (1 - k) + net[i] * k;
      }
      pos[i] = v + (i % 3 === 2 ? 0 : Math.sin(t * 1.7 + i * 0.37) * 0.005);
    }
    g.array.set(pos);
    g.needsUpdate = true;
    ref.current.rotation.y = (p > 2 ? (p - 2) * 0.6 : 0) + Math.sin(t * 0.25) * 0.04;
    ref.current.rotation.z = p > 2 ? (p - 2) * 0.08 : 0;
    (ref.current.material as THREE.PointsMaterial).opacity = 1 - fade;
    ref.current.visible = fade < 0.999;
    camera.position.z = 8 - cam * 7.4;
    camera.lookAt(0, 0, 0);
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.026} vertexColors transparent opacity={1} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>
  );
}

/* ---------------- holographic evidence screens ---------------- */
function screenTexture(kind: number): THREE.CanvasTexture {
  const w = 256;
  const h = kind % 3 === 0 ? 180 : kind % 3 === 1 ? 320 : 200;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0b2a3a');
  bg.addColorStop(1, '#06121c');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(140,230,255,.95)';
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  g.fillStyle = 'rgba(120,220,255,.85)';
  if (kind === 0 || kind === 3) {
    // document: header + text lines
    g.fillRect(18, 18, w * 0.55, 12);
    for (let y = 44; y < h - 14; y += 13) g.fillRect(18, y, (w - 36) * (0.55 + Math.random() * 0.45), 5);
  } else if (kind === 1 || kind === 4) {
    // phone: image block + list
    g.fillStyle = 'rgba(88,216,255,.55)';
    g.fillRect(16, 16, w - 32, h * 0.38);
    g.fillStyle = 'rgba(200,245,255,.8)';
    for (let y = h * 0.45; y < h - 16; y += 22) {
      g.fillRect(16, y, 26, 14);
      g.fillRect(52, y + 3, (w - 70) * (0.5 + Math.random() * 0.5), 7);
    }
  } else {
    // audio waveform / chart
    g.strokeStyle = 'rgba(160,240,255,.95)';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = 14; x < w - 14; x += 4) {
      const a = Math.sin(x * 0.11) * Math.sin(x * 0.031) * (h * 0.32) * Math.random();
      g.moveTo(x, h / 2 - a);
      g.lineTo(x, h / 2 + a);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SCREENS = 46;

function EvidenceScreens({ drive }: { drive: React.MutableRefObject<Drive> }) {
  const group = useRef<THREE.Group>(null);
  const textures = useMemo(() => Array.from({ length: 6 }, (_, i) => screenTexture(i)), []);
  const items = useMemo(
    () =>
      Array.from({ length: SCREENS }, (_, i) => {
        const a = Math.random() * Math.PI * 2;
        const r = 2.7 + Math.random() * 3.8;
        const kind = i % 6;
        const s = 0.18 + Math.random() * 0.42;
        const aspect = kind % 3 === 0 ? 256 / 180 : kind % 3 === 1 ? 256 / 320 : 256 / 200;
        return {
          kind,
          x: Math.cos(a) * r,
          y: Math.sin(a) * r * 0.7 + 0.4,
          z: -24 + Math.random() * 26,
          w: s * aspect,
          h: s,
          rx: (Math.random() - 0.5) * 0.9,
          ry: (Math.random() - 0.5) * 1.2,
          spin: (Math.random() - 0.5) * 0.35,
          bob: Math.random() * 6,
        };
      }),
    [],
  );
  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    const { world, warp } = drive.current;
    g.visible = world > 0.01;
    const speed = 0.35 + warp * 26;
    g.children.forEach((m, i) => {
      const it = items[i];
      it.z += speed * dt;
      if (it.z > 4.5) it.z -= 28;
      const mesh = m as THREE.Mesh;
      mesh.position.set(it.x, it.y + Math.sin(state.clock.elapsedTime * 0.6 + it.bob) * 0.06, it.z);
      mesh.rotation.set(it.rx, it.ry + state.clock.elapsedTime * it.spin * 0.2, it.spin * 0.3);
      // fade in from the dark and out as they pass the lens
      const near = THREE.MathUtils.clamp((4.5 - it.z) / 2.5, 0, 1);
      const far = THREE.MathUtils.clamp((it.z + 24) / 8, 0, 1);
      (mesh.material as THREE.MeshBasicMaterial).opacity = world * near * far * (0.35 + drive.current.warp * 0.5);
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <mesh key={i}>
          <planeGeometry args={[it.w, it.h]} />
          <meshBasicMaterial map={textures[it.kind]} transparent opacity={0} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Dust({ drive }: { drive: React.MutableRefObject<Drive> }) {
  const ref = useRef<THREE.Points>(null);
  const pos = useMemo(() => {
    const a = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) a.set([(Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, -18 + Math.random() * 20], i * 3);
    return a;
  }, []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const { world, warp } = drive.current;
    ref.current.visible = world > 0.01;
    const g = ref.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = g.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 2] += (0.25 + warp * 30) * dt;
      arr[i + 1] += Math.sin(arr[i] + arr[i + 2]) * 0.0015;
      if (arr[i + 2] > 3) arr[i + 2] -= 21;
    }
    g.needsUpdate = true;
    (ref.current.material as THREE.PointsMaterial).opacity = world * 0.75;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.03} color="#9fe8ff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/* ---------------- composition ---------------- */
export default function IntroScene({ onDone }: { onDone: () => void }) {
  const drive = useRef<Drive>({ p: 0, cam: 0, fade: 0, world: 0, warp: 0 });
  const root = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const glyphs = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);

  // pointer parallax on the living plate
  useEffect(() => {
    const h = (e: PointerEvent) => {
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      gsap.to(plate.current, { xPercent: -x * 1.6, yPercent: -y * 1.2, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
      gsap.to(floor.current, { xPercent: -x * 3.2, yPercent: -y * 1.6, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
    };
    window.addEventListener('pointermove', h);
    return () => window.removeEventListener('pointermove', h);
  }, []);

  useEffect(() => {
    const d = drive.current;
    // sphere centre in the plate (fraction of the image) — the camera dives there at the end
    const origin = '48.6% 50.4%';
    gsap.set(world.current, { opacity: 0, scale: 1.65, filter: 'blur(14px) brightness(1.6)', transformOrigin: origin });
    const tl = gsap.timeline({ onComplete: onDone });
    tl.to(d, { p: 1, duration: 0.4, ease: 'sine.inOut' }, 0)
      .to(d, { p: 2, duration: 0.75, ease: 'power3.out' }, 0.4)
      .to(d, { p: 3, duration: 0.6, ease: 'power2.inOut' }, 1.15)
      .fromTo(glyphs.current, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' }, 1.25)
      // camera pushes forward through the network
      .to(d, { cam: 1, duration: 0.75, ease: 'power3.in' }, 1.7)
      .to(glyphs.current, { opacity: 0, scale: 2.2, duration: 0.5, ease: 'power2.in' }, 1.8)
      .to(d, { fade: 1, duration: 0.4, ease: 'power1.in' }, 2.05)
      .to(d, { warp: 1, duration: 0.35, ease: 'power2.in' }, 1.85)
      .fromTo(flash.current, { opacity: 0 }, { opacity: 0.5, duration: 0.16, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 2.2)
      // arrive in the evidence field
      .to(d, { world: 1, duration: 0.5, ease: 'power2.out' }, 2.15)
      .to(world.current, { opacity: 1, scale: 1.06, filter: 'blur(0px) brightness(1)', duration: 0.7, ease: 'power3.out' }, 2.2)
      .to(d, { warp: 0, duration: 0.7, ease: 'power3.out' }, 2.35)
      .to(world.current, { scale: 1.13, duration: 1.15, ease: 'none' }, 2.9)
      .fromTo(title.current, { opacity: 0, y: 18, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.55, ease: 'power3.out' }, 2.5)
      .fromTo(title.current!.querySelector('[data-sub]'), { opacity: 0 }, { opacity: 1, duration: 0.45 }, 2.7)
      // dive into the sphere → workspace
      .to(title.current, { opacity: 0, y: -10, duration: 0.3, ease: 'power2.in' }, 4.0)
      .to(world.current, { scale: 3.2, opacity: 0, filter: 'blur(10px) brightness(1.5)', duration: 0.45, ease: 'power3.in' }, 4.05)
      .to(d, { world: 0, warp: 0.6, duration: 0.4, ease: 'power2.in' }, 4.05)
      .to(root.current, { opacity: 0, duration: 0.2, ease: 'power1.in' }, 4.3);
    return () => {
      tl.kill();
    };
  }, [onDone]);

  return (
    <div ref={root} className="absolute inset-0 overflow-hidden bg-black">
      {/* the living evidence field (hero plate) */}
      <div ref={world} className="absolute inset-0 will-change-transform">
        <div className="intro-stage">
        <div ref={plate} className="intro-plate absolute -inset-[3%]" style={{ backgroundImage: `url(${HERO_SRC})` }} />
        {/* floor papers on their own parallax layer for depth */}
        <div ref={floor} className="intro-plate intro-floor absolute -inset-[3%]" style={{ backgroundImage: `url(${HERO_SRC})` }} />
        {/* volumetric beam from the ceiling lamp */}
        <div className="intro-beam absolute" />
        {/* glass sphere shimmer + caustic sweep */}
        <div className="intro-sphere absolute" />
        {/* pulsing ring of light at the sphere's base */}
        <div className="intro-ring absolute" />
        <div className="intro-ring intro-ring-2 absolute" />
        {/* scanning light sweep across the field */}
        <div className="intro-sweep absolute inset-0" />
        </div>
        <div className="intro-vignette absolute inset-0" />
      </div>

      <Canvas className="!absolute inset-0" camera={{ position: [0, 0, 8], fov: 50 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}>
        <Particles drive={drive} />
        <EvidenceScreens drive={drive} />
        <Dust drive={drive} />
      </Canvas>

      <div ref={glyphs} className="pointer-events-none absolute inset-0 opacity-0">
        {[
          { x: '63%', y: '29%', g: <DocGlyph />, l: 'document' },
          { x: '33%', y: '32%', g: <WaveGlyph />, l: 'audio' },
          { x: '68%', y: '63%', g: <ImageGlyph />, l: 'image' },
          { x: '30%', y: '66%', g: <DocGlyph />, l: 'statement' },
          { x: '50%', y: '17%', g: <WaveGlyph />, l: '911 call' },
        ].map((o) => (
          <div key={o.l} className="absolute -translate-x-1/2 -translate-y-1/2 text-center" style={{ left: o.x, top: o.y }}>
            <div className="intro-glyph mx-auto">{o.g}</div>
            <div className="mono mt-1 text-[9.5px] uppercase tracking-[.22em] text-[#9EB0C4]">{o.l}</div>
          </div>
        ))}
      </div>

      <div ref={flash} className="pointer-events-none absolute inset-0 opacity-0" style={{ background: 'radial-gradient(circle at 50% 50%, rgba(160,240,255,.9), rgba(88,216,255,.15) 45%, transparent 70%)' }} />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]" style={{ background: 'linear-gradient(to top, rgba(2,6,12,.85), rgba(2,6,12,.45) 45%, transparent)' }} />
      <div ref={title} className="pointer-events-none absolute inset-x-0 bottom-[11%] text-center opacity-0">
        <div className="font-display text-[clamp(28px,3.8vw,52px)] font-medium tracking-tight text-white" style={{ textShadow: '0 4px 40px rgba(0,0,0,.85), 0 0 30px rgba(88,216,255,.35)' }}>
          Every piece of evidence tells a story.
        </div>
        <div data-sub className="mt-3 text-[clamp(14px,1.45vw,19px)] text-[#cfe6f5]" style={{ textShadow: '0 2px 20px rgba(0,0,0,.9)' }}>
          <span className="font-display tracking-[0.18em] text-[var(--cyan)]">INNOCENTRA</span> helps you discover how they connect.
        </div>
      </div>
    </div>
  );
}

const DocGlyph = () => (
  <svg width="30" height="36" viewBox="0 0 30 36" fill="none" stroke="#7FE6FF" strokeWidth="1.6">
    <path d="M3 2h16l8 8v24H3z" fill="rgba(88,216,255,.12)" />
    <path d="M19 2v8h8M8 16h14M8 21h14M8 26h9" />
  </svg>
);
const WaveGlyph = () => (
  <svg width="40" height="26" viewBox="0 0 40 26" fill="none" stroke="#7FE6FF" strokeWidth="1.8" strokeLinecap="round">
    {[3, 8, 13, 18, 23, 28, 33, 37].map((x, i) => {
      const h = [4, 10, 16, 22, 14, 8, 18, 6][i];
      return <path key={x} d={`M${x} ${13 - h / 2}v${h}`} />;
    })}
  </svg>
);
const ImageGlyph = () => (
  <svg width="36" height="30" viewBox="0 0 36 30" fill="none" stroke="#7FE6FF" strokeWidth="1.6">
    <rect x="2" y="2" width="32" height="26" rx="2" fill="rgba(88,216,255,.12)" />
    <circle cx="11" cy="10" r="3" />
    <path d="M2 24l10-9 7 6 5-4 10 8" />
  </svg>
);
