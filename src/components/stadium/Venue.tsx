'use client';

// The static venue: bowl, stands and crowd, track and pitch, the stage with its LED walls and beams,
// VIP and faculty seating, field screens, the procession gate, gates and the campus skyline.
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { digits, exitName, meta, type Lang } from '@/lib/ceremony';
import { strings } from '@/lib/i18n';
import {
  BOWL, EXITS, GATES, MARCH_GATE, PITCH, ROUTE, SCREEN_X, SCREEN_Z, SOFA_ROWS, STAGE, STAGE_OUTLINE, TRACK,
  bowlLoop, bowlPoint, facultyChairs, type Vec,
} from '@/lib/stadium-layout';
import { glowTexture, grassTexture, ledTexture, pylonTexture, seeded, windowsTexture } from './textures';
import s from './stadium.module.css';

export type Quality = 'high' | 'low';
export const GOLD = '#dac961'; // KFUPM Gold

/* ---------- labels ---------- */

// Labels mount into this fixed div. Without it drei's <Html> re-targets once R3F connects its events,
// and that remount races React 19 ("synchronously unmount a root"), which can drop a label.
export const labelLayer = { current: null as unknown as HTMLElement };
// left: 0 matters: in an RTL page drei's absolutely positioned labels otherwise hang a label-width off their anchor
const LABEL = { left: 0, pointerEvents: 'none' } as const;
export function Label({ at, children }: { at: Vec; children: ReactNode }) {
  return (
    <Html position={at} center zIndexRange={[10, 0]} portal={labelLayer as RefObject<HTMLElement>} style={LABEL}>
      {children}
    </Html>
  );
}

/* ---------- geometry helpers ---------- */

const v3 = (p: Vec) => new THREE.Vector3(...p);
/** closed rounded rectangle in the ground plane */
export function rrect(cx: number, hx: number, hz: number, r: number, y = 0, n = 8): Vec[] {
  const out: Vec[] = [];
  const corners: [number, number, number][] = [[hx - r, hz - r, 0], [-hx + r, hz - r, 90], [-hx + r, -hz + r, 180], [hx - r, -hz + r, 270]];
  for (const [x, z, a0] of corners) for (let i = 0; i <= n; i++) {
    const a = ((a0 + (90 * i) / n) * Math.PI) / 180;
    out.push([cx + x + r * Math.cos(a), y, z + r * Math.sin(a)]);
  }
  return out;
}
const shapeOf = (pts: Vec[]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], -p[2])));
/** a flat piece of ground: outline with optional holes, lying in the xz plane at height y */
function flat(outline: Vec[], holes: Vec[][] = [], y = 0) {
  const sh = shapeOf(outline);
  holes.forEach((h) => sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], -p[2])))));
  return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, y, 0);
}
const closed = (pts: Vec[]) => [...pts, pts[0]];

/* ---------- the venue ---------- */

/** pinnedExit: the graduate's exit, which the route already pins, so its badge is not drawn twice */
export function Venue({ quality, motion, showLabels, pinnedExit, lang }: { quality: Quality; motion: boolean; showLabels: boolean; pinnedExit: number; lang: Lang }) {
  return (
    <group>
      <Ground quality={quality} />
      <Bowl quality={quality} />
      <Field />
      <StageSet motion={motion} quality={quality} lang={lang} />
      <FrontSeating />
      <FieldScreens lang={lang} />
      <MarchGate showLabel={showLabels} lang={lang} />
      <Gates showExits={showLabels} pinned={pinnedExit} lang={lang} />
      {quality === 'high' && <Campus />}
      <Stars count={quality === 'high' ? 700 : 300} />
    </group>
  );
}

/* ---------- ground, plaza, trees ---------- */

function Ground({ quality }: { quality: Quality }) {
  const geo = useMemo(() => ({
    plaza: flat(bowlLoop(46, 0, 160), [bowlLoop(BOWL.depth, 0, 160)], 0.01),
    road: flat(bowlLoop(58, 0, 160), [bowlLoop(50, 0, 160)], 0.02),
  }), []);
  const roadLine = useMemo(() => closed(bowlLoop(54, 0.06, 200)).map(v3), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
        <planeGeometry args={[2400, 2400]} />
        <meshStandardMaterial color="#0a1416" roughness={1} />
      </mesh>
      <mesh geometry={geo.plaza}><meshStandardMaterial color="#1c2629" roughness={0.95} /></mesh>
      <mesh geometry={geo.road}><meshStandardMaterial color="#11191b" roughness={0.9} /></mesh>
      <Line points={roadLine} color="#56656a" lineWidth={1} dashed dashSize={3} gapSize={4} />
      <Trees count={quality === 'high' ? 140 : 70} />
    </group>
  );
}

function Trees({ count }: { count: number }) {
  const crowns = useRef<THREE.InstancedMesh>(null!), trunks = useRef<THREE.InstancedMesh>(null!);
  const spots = useMemo(() => {
    const rand = seeded(3), out: { p: Vec; s: number }[] = [];
    const avoid = [...GATES.map((g) => g.deg), ...EXITS.map((e) => e.deg)];
    while (out.length < count) {
      const deg = rand() * 360;
      if (avoid.some((a) => Math.abs(((deg - a + 540) % 360) - 180) < 7)) continue;
      out.push({ p: bowlPoint(deg, rand() < 0.6 ? 29 + rand() * 14 : 62 + rand() * 20), s: 0.75 + rand() * 0.6 });
    }
    return out;
  }, [count]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    spots.forEach(({ p, s: k }, i) => {
      crowns.current.setMatrixAt(i, m.compose(new THREE.Vector3(p[0], 4.6 * k, p[2]), q, new THREE.Vector3(k, k * 1.1, k)));
      crowns.current.setColorAt(i, c.set(i % 3 ? '#1d4a36' : '#245a40'));
      trunks.current.setMatrixAt(i, m.compose(new THREE.Vector3(p[0], 1.6 * k, p[2]), q, new THREE.Vector3(k, k, k)));
    });
    crowns.current.instanceMatrix.needsUpdate = trunks.current.instanceMatrix.needsUpdate = true;
    crowns.current.instanceColor!.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <instancedMesh ref={crowns} args={[undefined, undefined, spots.length]}>
        <icosahedronGeometry args={[2.6, 1]} /><meshStandardMaterial roughness={0.9} flatShading />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.22, 0.3, 3.2, 6]} /><meshStandardMaterial color="#3b2c26" />
      </instancedMesh>
    </group>
  );
}

/* ---------- bowl: stands, crowd, roof, lights ---------- */

const ROW_D = BOWL.depth / BOWL.rows, RISE = 0.56, WALL = 2.4;
export const STAND_TOP = WALL + (BOWL.rows - 1) * RISE;

function standsGeometry() {
  const N = 200;
  const loops = Array.from({ length: BOWL.rows + 1 }, (_, i) => bowlLoop(i * ROW_D, 0, N));
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Color();
  // a closed band between two loops (or one loop at two heights); vertices are not shared between bands
  const band = (a: Vec[], ya: number, b: Vec[], yb: number, color: string) => {
    const base = pos.length / 3;
    c.set(color);
    for (let k = 0; k < N; k++) {
      pos.push(a[k][0], ya, a[k][2], b[k][0], yb, b[k][2]);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    for (let k = 0; k < N; k++) {
      const i0 = base + k * 2, j0 = base + ((k + 1) % N) * 2;
      idx.push(i0, j0, i0 + 1, i0 + 1, j0, j0 + 1);
    }
  };
  for (let i = 0; i < BOWL.rows; i++) {
    const y = WALL + i * RISE;
    band(loops[i], i ? y - RISE : 0, loops[i], y, i ? '#30302f' : '#262a2c'); // riser, lit warm by the rim lights
    band(loops[i], y, loops[i + 1], y, i % 2 ? '#2f4f5a' : '#365964'); // row of blue seats
  }
  band(loops[BOWL.rows], 0, loops[BOWL.rows], STAND_TOP + 1.4, '#1d2427'); // back wall
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Bowl({ quality }: { quality: Quality }) {
  const geo = useMemo(() => ({ stands: standsGeometry(), floor: flat(bowlLoop(0.2, 0, 160), [], 0) }), []);
  const rim = useMemo(() => closed(bowlLoop(BOWL.depth, STAND_TOP + 1.45, 220)).map(v3), []);
  const front = useMemo(() => closed(bowlLoop(0.02, WALL + 0.04, 220)).map(v3), []);
  return (
    <group>
      <mesh geometry={geo.floor}><meshStandardMaterial color="#3a4245" roughness={0.95} /></mesh>
      <mesh geometry={geo.stands}><meshStandardMaterial vertexColors roughness={0.85} side={THREE.DoubleSide} /></mesh>
      <Line points={front} color="#c6a41a" lineWidth={2} toneMapped={false} />
      <Line points={rim} color="#dac961" lineWidth={2.5} toneMapped={false} />
      <Crowd dense={quality === 'high'} />
      <Roof />
      <RimLights />
    </group>
  );
}

const crowdVert = /* glsl */ `
  attribute vec3 aColor; attribute float aPhase;
  uniform float uScale; varying vec3 vColor; varying float vPhase;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(0.62 * uScale / -mv.z, 1.0, 14.0);
    vColor = aColor; vPhase = aPhase;
  }`;
const crowdFrag = /* glsl */ `
  uniform float uTime; varying vec3 vColor; varying float vPhase;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    float tw = vPhase > 0.0 ? 0.55 + 0.45 * sin(uTime * 2.6 + vPhase * 50.0) : 1.0;
    gl_FragColor = vec4(vColor * tw, 1.0);
  }`;

/** guests in the stands: white thobes, black abayas, a few colours and phone lights */
function Crowd({ dense }: { dense: boolean }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: crowdVert, fragmentShader: crowdFrag, uniforms: { uScale: { value: 400 }, uTime: { value: 0 } },
  }), []);
  const geo = useMemo(() => {
    const rand = seeded(57), pos: number[] = [], color: number[] = [], phase: number[] = [];
    const c = new THREE.Color();
    const gaps = [...GATES.map((g) => g.deg), ...EXITS.map((e) => e.deg)];
    for (let i = 0; i < BOWL.rows; i += dense ? 1 : 2) {
      const n = 640, y = WALL + i * RISE + 0.45;
      for (let k = 0; k < n; k++) {
        if (rand() < (dense ? 0.3 : 0.45)) continue;
        const deg = (k / n) * 360 + rand() * 0.3;
        if (gaps.some((a) => Math.abs(((deg - a + 540) % 360) - 180) < 3.2)) continue;
        const p = bowlPoint(deg, i * ROW_D + ROW_D * 0.55, y);
        pos.push(p[0], p[1], p[2]);
        const r = rand();
        const phone = r > 0.965;
        c.set(phone ? '#e9f2ff' : r < 0.5 ? '#d9d4e4' : r < 0.86 ? '#16131f' : ['#dac961', '#008540', '#e27d5a', '#97a5b9'][Math.floor(rand() * 4)]);
        color.push(c.r, c.g, c.b);
        phase.push(phone ? 0.1 + rand() : 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    return g;
  }, [dense]);
  const pts = useRef<THREE.Points>(null!);
  useFrame(({ gl, clock }) => {
    const u = (pts.current.material as THREE.ShaderMaterial).uniforms;
    u.uScale.value = gl.domElement.height / 2;
    u.uTime.value = clock.elapsedTime;
  });
  return <points ref={pts} geometry={geo} material={mat} frustumCulled={false} />;
}

/** the covered main grandstand on the north side */
function Roof() {
  const { geo, edge, posts } = useMemo(() => {
    const pos: number[] = [], idx: number[] = [], edge: THREE.Vector3[] = [], posts: Vec[] = [];
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const a = 60 + (60 * i) / steps;
      const f = bowlPoint(a, 1, 19.5), b = bowlPoint(a, BOWL.depth + 2, 22.5);
      pos.push(...f, ...b);
      edge.push(v3(f));
      if (i % 4 === 0) posts.push(bowlPoint(a, BOWL.depth + 1, 0));
      if (i < steps) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return { geo: g, edge, posts };
  }, []);
  return (
    <group>
      <mesh geometry={geo}><meshStandardMaterial color="#8f979a" roughness={0.6} side={THREE.DoubleSide} /></mesh>
      <Line points={edge} color="#d9dae4" lineWidth={2.5} toneMapped={false} />
      {posts.map((p, i) => (
        <mesh key={i} position={[p[0], (STAND_TOP + 22.5) / 2, p[2]]}>
          <cylinderGeometry args={[0.35, 0.45, 22.5 - STAND_TOP, 8]} /><meshStandardMaterial color="#d9dae4" />
        </mesh>
      ))}
    </group>
  );
}

/** light masts round the rim, drawn as glowing heads */
function RimLights() {
  const masts = useMemo(() => [20, 140, 165, 195, 220, 250, 290, 320, 345].map((a) => bowlPoint(a, BOWL.depth - 1, 0)), []);
  return (
    <group>
      {masts.map((p, i) => (
        <group key={i} position={[p[0], 0, p[2]]}>
          <mesh position-y={STAND_TOP + 6}><cylinderGeometry args={[0.18, 0.26, 12, 6]} /><meshStandardMaterial color="#3a4042" /></mesh>
          <mesh position-y={STAND_TOP + 12.4}><boxGeometry args={[2.6, 1.2, 0.5]} /><meshBasicMaterial color="#fff4d8" toneMapped={false} /></mesh>
          <sprite position-y={STAND_TOP + 12.4} scale={14}>
            <spriteMaterial map={glowTexture()} color="#ffd9a1" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/* ---------- track and pitch ---------- */

function Field() {
  const { inner: ti, outer: to } = TRACK;
  const geo = useMemo(() => ({
    track: flat(rrect(0, to.hx, to.hz, to.r), [rrect(0, ti.hx, ti.hz, ti.r)], 0.02),
    infield: flat(rrect(0, ti.hx, ti.hz, ti.r), [], 0.015),
    // the procession lane, a carpet on the inner lanes like the purple band on the aerial
    lane: flat(rrect((ROUTE.x0 + ROUTE.x1) / 2, (ROUTE.x1 - ROUTE.x0) / 2 + 1.6, ROUTE.z1 + 1.6, ROUTE.r + 1.6),
      [rrect((ROUTE.x0 + ROUTE.x1) / 2, (ROUTE.x1 - ROUTE.x0) / 2 - 1.6, ROUTE.z1 - 1.6, ROUTE.r - 1.6)], 0.04),
  }), [ti, to]);
  const grass = useMemo(() => grassTexture(), []);
  const lanes = useMemo(() => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
    const o = (k * (to.hx - ti.hx)) / 8;
    return closed(rrect(0, ti.hx + o, ti.hz + o, ti.r + o, 0.035)).map(v3);
  }), [ti, to]);
  const marks = useMemo(() => {
    const { hx, hz } = PITCH, y = 0.03;
    const box = (x0: number, x1: number, z: number) => [[x0, y, -z], [x1, y, -z], [x1, y, z], [x0, y, z]].map((p) => new THREE.Vector3(...p));
    const circle = Array.from({ length: 49 }, (_, i) => new THREE.Vector3(9.15 * Math.cos((i / 48) * Math.PI * 2), y, 9.15 * Math.sin((i / 48) * Math.PI * 2)));
    return [
      closed(box(-hx, hx, hz).map((p) => [p.x, p.y, p.z] as Vec)).map(v3),
      [new THREE.Vector3(0, y, -hz), new THREE.Vector3(0, y, hz)],
      circle,
      ...[-1, 1].flatMap((sgn) => [box(sgn * hx, sgn * (hx - 16.5), 20.15), box(sgn * hx, sgn * (hx - 5.5), 9.16)]),
    ];
  }, []);
  return (
    <group>
      <mesh geometry={geo.infield}><meshStandardMaterial color="#235638" roughness={1} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.025}>
        <planeGeometry args={[PITCH.hx * 2, PITCH.hz * 2]} /><meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      {marks.map((p, i) => <Line key={i} points={p} color="#e8f5e9" lineWidth={1.2} transparent opacity={0.5} />)}
      <mesh geometry={geo.track}><meshStandardMaterial color="#a64b36" roughness={0.9} /></mesh>
      {lanes.map((p, i) => <Line key={i} points={p} color="#f6e7de" lineWidth={1} transparent opacity={0.45} />)}
      <mesh geometry={geo.lane}><meshStandardMaterial color="#003e51" roughness={0.8} /></mesh>
    </group>
  );
}

/* ---------- stage ---------- */

function StageSet({ motion, quality, lang }: { motion: boolean; quality: Quality; lang: Lang }) {
  const geo = useMemo(() => {
    const deck = new THREE.ExtrudeGeometry(new THREE.Shape(STAGE_OUTLINE.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: STAGE.h, bevelEnabled: false });
    deck.rotateX(-Math.PI / 2);
    return { deck };
  }, []);
  const edge = useMemo(() => closed(STAGE_OUTLINE.map(([x, z]) => [x, STAGE.h + 0.03, z] as Vec)).map(v3), []);
  const tex = useMemo(() => {
    const t = strings(lang).led, n = digits(String(meta.batch), lang);
    return { main: ledTexture(t.title(n), t.cheer), side: ledTexture('', t.side(n)), pylon: pylonTexture(t.title(n)) };
  }, [lang]);
  useEffect(() => () => Object.values(tex).forEach((x) => x.dispose()), [tex]);
  const ramps = useMemo(() => [-1, 1].map((sgn) => {
    const a = new THREE.Vector3(-57.4, 0, sgn * 6.6), b = new THREE.Vector3(-61.6, STAGE.h, sgn * 6.2);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize());
    return { mid, q, len: a.distanceTo(b) };
  }), []);
  // side LED walls on the back diagonals of the deck (V5 plan), facing the centre
  const sideWalls = [{ p: [-69.5, 5.6, -11.35] as Vec, ry: 0.93 }, { p: [-69.5, 5.6, 11.35] as Vec, ry: Math.PI - 0.93 }];
  const truss = (pos: Vec, size: Vec) => (
    <mesh key={pos.join()} position={pos}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#6f7779" metalness={0.6} roughness={0.35} />
    </mesh>
  );
  return (
    <group>
      <mesh geometry={geo.deck}>
        <meshStandardMaterial attach="material-0" color="#14262c" roughness={0.3} metalness={0.2} />
        <meshStandardMaterial attach="material-1" color="#0b171b" roughness={0.6} />
      </mesh>
      <Line points={edge} color="#dac961" lineWidth={2.5} toneMapped={false} />
      {/* front stairs and the two ramps graduates use */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-59.2 + i * 0.75, (STAGE.h * (3 - i)) / 6, 0]}>
          <boxGeometry args={[0.75, (STAGE.h * (3 - i)) / 3, 8.8]} /><meshStandardMaterial color="#1a2c32" roughness={0.5} />
        </mesh>
      ))}
      {ramps.map((r, i) => (
        <mesh key={i} position={r.mid} quaternion={r.q}>
          <boxGeometry args={[r.len, 0.12, 2.4]} /><meshStandardMaterial color="#22363c" roughness={0.6} />
        </mesh>
      ))}
      {/* the centre LED wall and its frame */}
      <mesh position={[-75.1, 6.4, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[17.6, 8.4]} /><meshStandardMaterial color="#040808" /></mesh>
      <mesh position={[-74.95, 6.4, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[16.8, 7.6]} /><meshBasicMaterial map={tex.main} toneMapped={false} />
      </mesh>
      {sideWalls.map((w, i) => (
        <group key={i} position={w.p} rotation-y={w.ry}>
          <mesh position-z={-0.12}><boxGeometry args={[11.6, 6.6, 0.2]} /><meshStandardMaterial color="#040808" /></mesh>
          <mesh><planeGeometry args={[11, 6]} /><meshBasicMaterial map={tex.side} toneMapped={false} /></mesh>
        </group>
      ))}
      {/* truss: back towers, header and the front lighting bar */}
      {[-1, 1].map((sgn) => truss([-75.4, 7.2, sgn * 9.6], [0.7, 14.4, 0.7]))}
      {truss([-75.4, 14.4, 0], [0.7, 0.7, 19.9])}
      {[-1, 1].map((sgn) => truss([-63.4, 6.4, sgn * 15.4], [0.6, 12.8, 0.6]))}
      {truss([-63.4, 12.8, 0], [0.6, 0.6, 31.4])}
      {/* lit pylons either side of the stage */}
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[-60.4, 6.2, sgn * 17.2]}>
          <boxGeometry args={[2.2, 12.4, 2.2]} />
          <meshBasicMaterial map={tex.pylon} toneMapped={false} />
        </mesh>
      ))}
      {/* lectern and the certificate table */}
      <mesh position={[-71.4, STAGE.h + 0.6, 3.2]}><boxGeometry args={[0.8, 1.2, 1.1]} /><meshStandardMaterial color="#00573f" roughness={0.35} metalness={0.3} /></mesh>
      <mesh position={[-71.4, STAGE.h + 1.23, 3.2]}><boxGeometry args={[0.84, 0.06, 1.14]} /><meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.3} /></mesh>
      <mesh position={[-70.2, STAGE.h + 0.45, -1.6]}><boxGeometry args={[1, 0.9, 3]} /><meshStandardMaterial color="#003e51" roughness={0.5} /></mesh>
      <mesh position={[-70.2, STAGE.h + 0.92, -1.6]}><boxGeometry args={[1.04, 0.06, 3.04]} /><meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.3} /></mesh>
      <pointLight position={[-62, 13, 0]} color="#fff1d6" intensity={4} distance={60} decay={0} />
      <Beams motion={motion} quality={quality} />
    </group>
  );
}

const beamVert = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const beamFrag = /* glsl */ `
  uniform vec3 uColor; uniform float uStrength; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
    float fade = pow(1.0 - vUv.y, 1.8);
    gl_FragColor = vec4(uColor * uStrength * edge * fade, 1.0);
  }`;

/** moving-head beams from the front truss and searchlights fanning up behind the stage */
function Beams({ motion, quality }: { motion: boolean; quality: Quality }) {
  const beams = useMemo(() => {
    const out: { pos: Vec; yaw: number; tilt: number; len: number; r: number; color: string; k: number }[] = [];
    const heads = quality === 'high' ? 8 : 4;
    for (let i = 0; i < heads; i++) {
      const z = -13 + (26 * i) / (heads - 1);
      out.push({ pos: [-63.4, 12.4, z], yaw: z * 0.03, tilt: 0.55, len: 70, r: 3.6, color: i % 2 ? '#f3efe2' : '#e6d68a', k: i });
    }
    for (let i = 0; i < 6; i++) {
      out.push({ pos: [-82, 1, -22 + 8.8 * i], yaw: (i - 2.5) * 0.18, tilt: 0.12, len: 170, r: 7, color: i % 2 ? '#cfe8da' : '#f3efe2', k: i + 10 });
    }
    return out;
  }, [quality]);
  const geo = useMemo(() => new THREE.CylinderGeometry(1, 0.06, 1, 24, 1, true).translate(0, 0.5, 0), []);
  const mats = useMemo(() => beams.map((b) => new THREE.ShaderMaterial({
    vertexShader: beamVert, fragmentShader: beamFrag, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(b.color) }, uStrength: { value: b.len > 100 ? 0.28 : 0.42 } },
  })), [beams]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = motion ? clock.elapsedTime : 0;
    beams.forEach((b, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.rotation.set(0, b.yaw + Math.sin(t * 0.35 + b.k) * 0.3, 0);
      g.children[0].rotation.z = -(b.tilt + Math.sin(t * 0.5 + b.k * 1.7) * (b.len > 100 ? 0.08 : 0.35));
    });
  });
  return (
    <group>
      {beams.map((b, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g; }} position={b.pos}>
          {/* the cone points up (+y) and tilts towards +x, out over the field */}
          <mesh geometry={geo} material={mats[i]} scale={[b.r, b.len, b.r]} rotation-z={-b.tilt} />
          <sprite scale={b.len > 100 ? 9 : 4}>
            <spriteMaterial map={glowTexture()} color={b.color} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/* ---------- VIP sofas and faculty chairs ---------- */

// a banquet chair with a white cover, facing west (-x): seat block and a back on the east side
export const CHAIR_GEO = mergeGeometries([
  new THREE.BoxGeometry(0.44, 0.46, 0.46).translate(0, 0.23, 0),
  new THREE.BoxGeometry(0.08, 0.56, 0.46).translate(0.2, 0.74, 0),
])!;
const SOFA_GEO = mergeGeometries([
  new THREE.BoxGeometry(0.85, 0.42, 1.6).translate(0, 0.21, 0),
  new THREE.BoxGeometry(0.2, 0.5, 1.6).translate(0.33, 0.67, 0),
  new THREE.BoxGeometry(0.85, 0.22, 0.16).translate(0, 0.53, 0.72),
  new THREE.BoxGeometry(0.85, 0.22, 0.16).translate(0, 0.53, -0.72),
])!;

function FrontSeating() {
  const sofas = useRef<THREE.InstancedMesh>(null!), chairs = useRef<THREE.InstancedMesh>(null!);
  const sofaSpots = useMemo(() => SOFA_ROWS.flatMap((r) => {
    const n = Math.floor((r.z1 - r.z0) / 1.75);
    return Array.from({ length: n }, (_, i) => [r.x, r.z0 + 0.9 + i * 1.75] as const);
  }), []);
  const fac = useMemo(() => facultyChairs(), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), e = new THREE.Euler();
    sofaSpots.forEach(([x, z], i) => sofas.current.setMatrixAt(i, m.makeTranslation(x, 0, z)));
    fac.forEach((c, i) => chairs.current.setMatrixAt(i, m.makeRotationFromEuler(e.set(0, c.rot, 0)).setPosition(c.x, 0, c.z)));
    sofas.current.instanceMatrix.needsUpdate = chairs.current.instanceMatrix.needsUpdate = true;
  }, [sofaSpots, fac]);
  return (
    <group>
      <instancedMesh ref={sofas} args={[SOFA_GEO, undefined, sofaSpots.length]}><meshStandardMaterial color="#efe2c6" roughness={0.6} /></instancedMesh>
      <instancedMesh ref={chairs} args={[CHAIR_GEO, undefined, fac.length]}><meshStandardMaterial color="#d3d6dc" roughness={0.75} /></instancedMesh>
    </group>
  );
}

/* ---------- field screens, procession gate, stadium gates ---------- */

/** copies of one mesh that never move, drawn in a single call: what keeps the draw count low on phones */
type Copy = { p: Vec; ry?: number; s?: Vec };
function Copies({ items, children }: { items: Copy[]; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    items.forEach((c, i) => ref.current.setMatrixAt(i, m.compose(v3(c.p), q.setFromAxisAngle(up, c.ry ?? 0), v3(c.s ?? [1, 1, 1]))));
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>{children}</instancedMesh>;
}
/** a point given in a group's own frame (turned ry about y, placed at p), in world space */
const local = (p: Vec, ry: number, [x, y, z]: Vec): Vec => [p[0] + x * Math.cos(ry) + z * Math.sin(ry), p[1] + y, p[2] - x * Math.sin(ry) + z * Math.cos(ry)];

function FieldScreens({ lang }: { lang: Lang }) {
  const tex = useMemo(() => ledTexture('', strings(lang).led.short, 512, 340), [lang]);
  useEffect(() => () => tex.dispose(), [tex]);
  const parts = useMemo(() => {
    const spots = SCREEN_X.flatMap((x) => [{ p: [x, 0, -SCREEN_Z] as Vec, ry: 0 }, { p: [x, 0, SCREEN_Z] as Vec, ry: Math.PI }]);
    const at = (o: Vec) => spots.map(({ p, ry }) => ({ p: local(p, ry, o), ry }));
    return { posts: [...at([-1.2, 1.3, -0.15]), ...at([1.2, 1.3, -0.15])], backs: at([0, 3.6, -0.08]), faces: at([0, 3.6, 0]) };
  }, []);
  return (
    <group>
      <Copies items={parts.posts}><boxGeometry args={[0.14, 2.6, 0.14]} /><meshStandardMaterial color="#2a3235" /></Copies>
      <Copies items={parts.backs}><boxGeometry args={[3.2, 2.2, 0.12]} /><meshStandardMaterial color="#050909" /></Copies>
      <Copies items={parts.faces}><planeGeometry args={[3, 2]} /><meshBasicMaterial map={tex} toneMapped={false} /></Copies>
    </group>
  );
}

function MarchGate({ showLabel, lang }: { showLabel: boolean; lang: Lang }) {
  const [x, , z] = MARCH_GATE;
  return (
    <group position={[x, 0, z]}>
      {[-2.8, 2.8].map((dz) => (
        <mesh key={dz} position={[0, 2.4, dz]}><boxGeometry args={[0.7, 4.8, 0.7]} /><meshStandardMaterial color="#f2f3f1" roughness={0.4} /></mesh>
      ))}
      <mesh position={[0, 5.1, 0]}><boxGeometry args={[0.9, 0.8, 7]} /><meshStandardMaterial color="#f2f3f1" roughness={0.4} /></mesh>
      <mesh position={[0, 5.1, 0]}><boxGeometry args={[0.95, 0.18, 7.05]} /><meshBasicMaterial color="#dac961" toneMapped={false} /></mesh>
      {[-2.8, 2.8].map((dz) => (
        <mesh key={dz} position={[0, 2.4, dz]}><boxGeometry args={[0.75, 4.6, 0.18]} /><meshBasicMaterial color="#dac961" toneMapped={false} /></mesh>
      ))}
      {showLabel && <Label at={[0, 7.4, 0]}><div className={s.badge}>{strings(lang).marchGate}</div></Label>}
    </group>
  );
}

/** dark tunnel mouths in the front wall of the stands, framed and numbered */
function Gates({ showExits, pinned, lang }: { showExits: boolean; pinned: number; lang: Lang }) {
  const spots = useMemo(() => {
    const at = (deg: number) => {
      const p = bowlPoint(deg, -0.1), q = bowlPoint(deg + 0.5, -0.1);
      return { p, ry: Math.atan2(q[0] - p[0], q[2] - p[2]) + Math.PI / 2 };
    };
    return [
      ...GATES.map((g) => ({ ...at(g.deg), text: digits(String(g.id), lang), exit: false })),
      ...EXITS.map((e, i) => ({ ...at(e.deg), text: exitName(i, lang), exit: true })),
    ];
  }, [lang]);
  const parts = useMemo(() => {
    const frame = (exit: boolean) => spots.filter((g) => g.exit === exit).flatMap(({ p, ry }) =>
      ([[0, 2.45, 5.4, 0.16], [-2.62, 1.2, 0.16, 2.5], [2.62, 1.2, 0.16, 2.5]] as const).map(([x, y, w, h]) => ({ p: local(p, ry, [x, y, 0.06]), ry, s: [w, h, 1] as Vec })));
    return { mouths: spots.map(({ p, ry }) => ({ p: local(p, ry, [0, 1.2, 0.02]), ry })), gold: frame(false), coral: frame(true) };
  }, [spots]);
  return (
    <group>
      <Copies items={parts.mouths}><planeGeometry args={[5, 2.4]} /><meshBasicMaterial color="#020404" /></Copies>
      <Copies items={parts.gold}><planeGeometry /><meshBasicMaterial color={GOLD} toneMapped={false} /></Copies>
      <Copies items={parts.coral}><planeGeometry /><meshBasicMaterial color="#e8835f" toneMapped={false} /></Copies>
      {spots.map((g, i) => (!g.exit || (showExits && i - GATES.length !== pinned)) && (
        <group key={i} position={g.p} rotation-y={g.ry}>
          <Label at={[0, 4.4, 0.5]}><div className={g.exit ? s.exitBadge : s.gateBadge}>{g.text}</div></Label>
        </group>
      ))}
    </group>
  );
}

/* ---------- campus skyline behind the stage, stars ---------- */

function Campus() {
  const win = useMemo(() => windowsTexture(), []);
  const blocks = useMemo(() => [
    [-215, -95, 22, 18, 44], [-238, -34, 30, 22, 40], [-220, 34, 20, 20, 52], [-246, 98, 26, 16, 38],
    [-205, 150, 16, 12, 28], [-208, -160, 20, 14, 30], [-268, 8, 22, 30, 28],
  ].map(([x, z, h, d, w]) => {
    const t = win.clone();
    t.repeat.set(w / 18, h / 8);
    t.needsUpdate = true;
    return { x, z, h, d, w, t };
  }), [win]);
  return (
    <group>
      <mesh position={[-235, -16, 0]} scale={[70, 22, 230]}><sphereGeometry args={[1, 24, 12]} /><meshStandardMaterial color="#0b1517" roughness={1} /></mesh>
      {blocks.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2 + 3, b.z]}>
          <boxGeometry args={[b.d, b.h, b.w]} />
          <meshStandardMaterial color="#0b1220" emissive="#ffffff" emissiveMap={b.t} emissiveIntensity={0.45} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[-226, 52, -64]}><cylinderGeometry args={[2.4, 3.4, 90, 12]} /><meshStandardMaterial color="#13202c" emissive="#1f9e5a" emissiveIntensity={0.5} /></mesh>
      <mesh position={[-226, 99, -64]}><cylinderGeometry args={[11, 4, 7, 20]} /><meshStandardMaterial color="#13202c" emissive="#2fd07a" emissiveIntensity={0.7} /></mesh>
    </group>
  );
}

function Stars({ count }: { count: number }) {
  const geo = useMemo(() => {
    const rand = seeded(91), pos: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2, el = 0.08 + rand() * 1.3, r = 900;
      pos.push(r * Math.cos(a) * Math.cos(el), r * Math.sin(el), r * Math.sin(a) * Math.cos(el));
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }, [count]);
  return <points geometry={geo}><pointsMaterial color="#dfe6e6" size={1.6} sizeAttenuation={false} transparent opacity={0.7} fog={false} /></points>;
}
