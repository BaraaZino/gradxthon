'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, Line, PerformanceMonitor, Stats } from '@react-three/drei';
import * as THREE from 'three';
import { collegeBy, digits, exitIndex, isFemale, marchFor, type Graduate, type Lang } from '@/lib/ceremony';
import { strings } from '@/lib/i18n';
import {
  BOWL, CERTIFICATE, buildSeating, pinsFor, tripFor, zoneLabel, zoneLabels, type Walk, type Zone,
} from '@/lib/stadium-layout';
import { CHAIR_GEO, GOLD, Label, Venue, labelLayer, type Quality } from './Venue';
import { glowTexture } from './textures';
import s from './stadium.module.css';

export type View = '3d' | 'map' | 'follow';
export type StopKind = 'seat' | 'end';
type Props = {
  graduate: Graduate | null;
  view: View;
  playing: boolean;
  seek: { phase: number; n: number };
  quality: Quality;
  onPhase: (phase: number) => void;
  onStop: (kind: StopKind) => void;
  /** called once if the device cannot keep the scene smooth, so the page can offer the 2D map */
  onHeavy?: () => void;
  lang: Lang;
};

const SEATING = buildSeating();
const CHAIR = new THREE.Color('#e8eaee');
const DUSK = new THREE.Color('#0b1d22');

export default function StadiumScene(props: Props) {
  const { graduate, view, quality, lang, onHeavy } = props;
  const hero = useRef(new THREE.Vector3());
  const heading = useRef(new THREE.Vector3(1, 0, 0));
  const [dpr, setDpr] = useState(quality === 'high' ? 1.75 : 1.25);
  const motion = useMemo(() => typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const fps = useMemo(() => new URLSearchParams(location.search).has('fps'), []); // ?fps shows a frame-rate meter, for testing on real phones

  const trip = useMemo(() => (graduate ? tripFor(SEATING, graduate) : null), [graduate]);

  return (
    <div ref={(d) => { if (d) labelLayer.current = d; }} className={s.scene} data-view={view}>
      <Canvas dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }} camera={{ position: [150, 110, 130], fov: 35, near: 2, far: 3000 }}>
        <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(quality === 'high' ? 1.75 : 1.25)} />
        <fog attach="fog" args={['#0a2630', 280, 980]} />
        <hemisphereLight args={['#c4d6da', '#0d1f24', 1.2]} />
        <directionalLight position={[70, 130, 60]} intensity={1.8} color="#eef3f2" />
        <directionalLight position={[-120, 40, -30]} intensity={0.5} color="#ff9e6b" />
        <Venue quality={quality} motion={motion} showLabels={view === 'map'} pinnedExit={graduate ? exitIndex(graduate.stadium_exit) : -1} lang={lang} />
        <Seating zone={trip?.zone ?? null} seat={trip?.seat ?? -1} view={view} lang={lang} />
        <Sleep busy={props.playing} poke={`${view}|${graduate?.graduate_id}|${props.seek.n}|${lang}|${dpr}`} />
        {onHeavy && <Watchdog onHeavy={onHeavy} />}
        {fps && <Stats />}
        {graduate && trip && (
          <Journey key={graduate.graduate_id} {...props} graduate={graduate} walk={trip.walk} seat={trip.at} zone={trip.zone} hero={hero} heading={heading} motion={motion} />
        )}
        <Rig view={view} hero={hero} heading={heading} hasHero={!!trip} />
      </Canvas>
    </div>
  );
}

/* ---------- graduate seating: chairs, zone carpets, labels ---------- */

function Seating({ zone, seat, view, lang }: { zone: Zone | null; seat: number; view: View; lang: Lang }) {
  const chairs = useRef<THREE.InstancedMesh>(null!), carpets = useRef<THREE.InstancedMesh>(null!);
  const plane = useMemo(() => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < SEATING.total; i++) chairs.current.setMatrixAt(i, m.makeTranslation(SEATING.x[i], 0, SEATING.z[i]));
    chairs.current.instanceMatrix.needsUpdate = true;
    SEATING.zones.forEach((z, i) => {
      carpets.current.setMatrixAt(i, m.makeScale(z.x1 - z.x0, 1, z.z1 - z.z0).setPosition((z.x0 + z.x1) / 2, 0.05, (z.z0 + z.z1) / 2));
    });
    carpets.current.instanceMatrix.needsUpdate = true;
  }, []);

  useLayoutEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < SEATING.total; i++) {
      const z = SEATING.zones[SEATING.zone[i]];
      const mine = zone && z.code === zone.code;
      c.copy(CHAIR).lerp(new THREE.Color(collegeBy(z.college).color), mine ? 0.75 : 0.07);
      if (i === seat) c.set(GOLD);
      chairs.current.setColorAt(i, c);
    }
    chairs.current.instanceColor!.needsUpdate = true;
    SEATING.zones.forEach((z, i) => {
      const mine = zone && z.code === zone.code;
      carpets.current.setColorAt(i, c.set(collegeBy(z.college).color).lerp(DUSK, mine ? 0.1 : zone ? 0.86 : 0.75));
    });
    carpets.current.instanceColor!.needsUpdate = true;
  }, [zone, seat]);

  return (
    <group>
      <instancedMesh ref={carpets} args={[plane, undefined, SEATING.zones.length]}><meshBasicMaterial /></instancedMesh>
      <instancedMesh ref={chairs} args={[CHAIR_GEO, undefined, SEATING.total]}><meshStandardMaterial roughness={0.7} /></instancedMesh>
      {zone && <ZoneHighlight zone={zone} />}
      {view === 'map' && <ZoneLabels zone={zone} lang={lang} />}
    </group>
  );
}

function ZoneHighlight({ zone }: { zone: Zone }) {
  const color = collegeBy(zone.college).color;
  const ants = useRef<{ material: { dashOffset: number } }>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null!);
  const volume = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: 'varying float vY; void main(){ vY = position.y / 3.2 + .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uColor; varying float vY; void main(){ gl_FragColor = vec4(uColor * pow(1. - vY, 2.2) * .55, 1.); }',
  }), [color]);
  const border = useMemo(() => {
    const { x0, x1, z0, z1 } = zone;
    return [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => new THREE.Vector3(x, 0.12, z));
  }, [zone]);
  useFrame(({ clock }, dt) => {
    if (ants.current) ants.current.material.dashOffset -= dt * 1.6;
    glow.current.opacity = 0.5 + Math.sin(clock.elapsedTime * 2.4) * 0.15;
  });
  return (
    <group>
      {/* a column of light standing on the zone */}
      <mesh position={[(zone.x0 + zone.x1) / 2, 1.6, (zone.z0 + zone.z1) / 2]} material={volume}>
        <boxGeometry args={[zone.x1 - zone.x0, 3.2, zone.z1 - zone.z0]} />
      </mesh>
      <mesh position={[(zone.x0 + zone.x1) / 2, 0.08, (zone.z0 + zone.z1) / 2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[zone.x1 - zone.x0, zone.z1 - zone.z0]} />
        <meshBasicMaterial ref={glow} color={color} transparent toneMapped={false} />
      </mesh>
      <Line ref={ants as never} points={border} color={GOLD} lineWidth={3} dashed dashSize={0.9} gapSize={0.5} toneMapped={false} />
    </group>
  );
}

/** map view: a label per college band on the men's side, and one per group on the women's side */
function ZoneLabels({ zone, lang }: { zone: Zone | null; lang: Lang }) {
  const labels = useMemo(() => zoneLabels(SEATING, lang), [lang]);
  const mine = zone && zoneLabel(zone, lang);
  return (
    <group>
      {labels.map((l) => (
        <Label key={l.text} at={l.at}><div className={`${s.tag} ${l.text === mine ? s.tagMine : ''}`} style={{ ['--c' as string]: l.color }}>{l.text}</div></Label>
      ))}
    </group>
  );
}

/* ---------- the graduate's walk ---------- */

const ONE = new THREE.Vector3(1, 1, 1);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const WEST = new THREE.Vector3(-1, 0, 0);

function pathTools(walk: Walk) {
  const pts = walk.pts.map((p) => new THREE.Vector3(...p));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const at = (d: number, out: THREE.Vector3) => {
    d = THREE.MathUtils.clamp(d, 0, cum[cum.length - 1]);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    return out.lerpVectors(pts[i - 1], pts[i], (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1));
  };
  const ends = [...walk.starts.slice(1), pts.length - 1];
  const span = walk.starts.map((st, i) => [cum[st], cum[ends[i]]] as const);
  const certAt = (cum[walk.cert] - span[2][0]) / (span[2][1] - span[2][0]);
  // seconds per phase: long legs play faster than walking pace so the whole route fits in about half a minute
  const dur = span.map(([a, b], i) => (i === 2 ? 7 : THREE.MathUtils.clamp((b - a) / 22, 3.2, 9)));
  return { pts, cum, at, span, certAt, dur, ends };
}

const HOLD = [0.4, 0.62]; // share of the stage phase spent walking to, and standing at, the certificate

function phaseShare(phase: number, t: number, certAt: number) {
  if (phase === 2) {
    if (t < HOLD[0]) return (t / HOLD[0]) * certAt;
    if (t < HOLD[1]) return certAt;
    return certAt + ((t - HOLD[1]) / (1 - HOLD[1])) * (1 - certAt);
  }
  if (phase === 3) return 1 - (1 - t) ** 2; // ease into the seat
  if (phase === 4) return t * t * (3 - 2 * t);
  return t;
}

type JourneyProps = Props & {
  graduate: Graduate; walk: Walk; seat: { x: number; z: number }; zone: Zone;
  hero: RefObject<THREE.Vector3>; heading: RefObject<THREE.Vector3>; motion: boolean;
};

function Journey({ graduate, walk, seat, zone, playing, seek, onPhase, onStop, hero, heading, motion, lang }: JourneyProps) {
  const tools = useMemo(() => pathTools(walk), [walk]);
  const college = collegeBy(graduate.college_code);
  const female = isFemale(graduate);
  const p = useRef(0), phase = useRef(-1), live = useRef(playing);
  const avatar = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), ring = useRef<THREE.Mesh>(null!);
  const dashes = useRef<({ material: { dashOffset: number } } | null)[]>([]);
  const burstRef = useRef(() => {});
  const [shown, setShown] = useState(0);

  useEffect(() => { live.current = playing; }, [playing]);
  useEffect(() => { if (seek.n) p.current = seek.phase + 1e-4; }, [seek]);

  const distance = () => {
    const k = Math.min(4, Math.floor(p.current));
    const t = Math.min(1, p.current - k);
    const [a, b] = tools.span[k];
    return a + phaseShare(k, t, tools.certAt) * (b - a);
  };

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const before = p.current;
    if (live.current) {
      const k = Math.min(4, Math.floor(before));
      const stop = before < 4 ? 4 : 5;
      p.current = Math.min(stop, before + dt / tools.dur[k]);
      if (before < 2 + HOLD[0] && p.current >= 2 + HOLD[0]) burstRef.current();
      if (p.current >= stop) { live.current = false; onStop(stop === 5 ? 'end' : 'seat'); }
    }
    const ph = Math.max(0, Math.min(4, Math.ceil(p.current) - 1));
    if (ph !== phase.current) { phase.current = ph; onPhase(ph); setShown(ph); }

    const d = distance();
    tools.at(d, hero.current);
    tools.at(d + 0.6, _a).sub(tools.at(d - 0.6, _b)).setY(0);
    if (_a.lengthSq() > 1e-4) heading.current.lerp(_a.normalize(), 0.12).normalize();
    if (Math.abs(p.current - 4) < 0.03) heading.current.lerp(WEST, 0.15).normalize(); // sit facing the stage
    avatar.current.position.copy(hero.current);
    avatar.current.rotation.y = Math.atan2(-heading.current.z, heading.current.x);
    const moving = live.current && motion ? 1 : 0;
    body.current.position.y = Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.06 * moving;
    body.current.rotation.x = Math.sin(clock.elapsedTime * 10) * 0.05 * moving;
    ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.12);
    dashes.current.forEach((l) => { if (l) l.material.dashOffset -= dt * 2.2; });
  });

  const legs = useMemo(() => walk.starts.map((st, i) => walk.pts.slice(st, tools.ends[i] + 1).map(([x, y, z]) => new THREE.Vector3(x, y + 0.2, z))), [walk, tools]);
  const pins = pinsFor(graduate, seat, zone.code, lang);

  return (
    <group>
      {legs.map((pts, i) => (
        <Line
          key={`${i}${i >= shown}`}
          ref={(l) => { dashes.current[i] = l as never; }}
          points={pts}
          color={i < shown ? GOLD : i === shown ? '#ffffff' : '#d9dae4'}
          lineWidth={i === shown ? 4 : 2.5}
          transparent
          opacity={i <= shown ? 1 : 0.4}
          dashed={i >= shown}
          dashSize={1.2}
          gapSize={0.8}
          depthTest={false}
          renderOrder={5}
          toneMapped={false}
        />
      ))}
      {pins.map((pin, i) => (
        <Label key={i} at={pin.at}>
          <div className={`${s.pin} ${i === shown ? s.pinOn : ''} ${i === 3 ? s.pinSeat : ''}`}><b>{digits(String(i + 1), lang)}</b>{pin.text}</div>
        </Label>
      ))}
      <SeatBeacon x={seat.x} z={seat.z} />
      <group ref={avatar}>
        <group ref={body}><Avatar color={college.color} female={female} /></group>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.1}>
          <ringGeometry args={[0.7, 1.05, 40]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.9} toneMapped={false} depthWrite={false} />
        </mesh>
        <Label at={[0, 3.2, 0]}><div className={s.you}>{strings(lang).you}</div></Label>
      </group>
      <LineUp graduate={graduate} tools={tools} distance={distance} />
      <Confetti burstRef={burstRef} color={college.color} />
    </group>
  );
}

/** a graduate in gown: bisht and white shemagh for men, gown and mortarboard for women; the stole is the college colour */
function Avatar({ color, female }: { color: string; female: boolean }) {
  const gown = useMemo(() => new THREE.LatheGeometry(
    [[0, 0], [0.4, 0], [0.37, 0.35], [0.3, 0.85], [0.25, 1.25], [0.18, 1.42], [0, 1.46]].map(([x, y]) => new THREE.Vector2(x, y)), 18,
  ), []);
  return (
    <group scale={1.25}>
      <mesh geometry={gown}><meshStandardMaterial color={female ? '#17131f' : '#2d221c'} roughness={0.6} /></mesh>
      {!female && <mesh position-y={0.7}><torusGeometry args={[0.32, 0.025, 6, 24]} /><meshStandardMaterial color={GOLD} metalness={0.6} roughness={0.3} /></mesh>}
      {[-0.09, 0.09].map((z) => (
        <mesh key={z} position={[0.27, 0.95, z]} rotation-z={-0.18}><boxGeometry args={[0.03, 0.75, 0.08]} /><meshStandardMaterial color={color} /></mesh>
      ))}
      <mesh position-y={1.6}><sphereGeometry args={[0.14, 16, 12]} /><meshStandardMaterial color="#c99a78" /></mesh>
      {female ? (
        <group position-y={1.72}>
          <mesh><cylinderGeometry args={[0.15, 0.15, 0.08, 16]} /><meshStandardMaterial color="#17131f" /></mesh>
          <mesh position-y={0.05}><boxGeometry args={[0.42, 0.025, 0.42]} /><meshStandardMaterial color="#17131f" /></mesh>
          <mesh position={[0.05, -0.04, 0.2]}><boxGeometry args={[0.02, 0.16, 0.02]} /><meshStandardMaterial color={GOLD} /></mesh>
        </group>
      ) : (
        <group>
          <mesh position-y={1.57}><coneGeometry args={[0.26, 0.5, 14, 1, true]} /><meshStandardMaterial color="#f4f1ea" side={THREE.DoubleSide} /></mesh>
          <mesh position-y={1.7} rotation-x={Math.PI / 2}><torusGeometry args={[0.13, 0.025, 6, 18]} /><meshStandardMaterial color="#111" /></mesh>
        </group>
      )}
    </group>
  );
}

function SeatBeacon({ x, z }: { x: number; z: number }) {
  const col = useRef<THREE.Mesh>(null!), pulse = useRef<THREE.Mesh>(null!);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(GOLD) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 uColor; varying vec2 vUv; void main(){ gl_FragColor = vec4(uColor * pow(1. - vUv.y, 1.6) * .9, 1.); }',
  }), []);
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime % 2) / 2;
    pulse.current.scale.setScalar(1 + t * 3);
    (pulse.current.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    col.current.scale.x = col.current.scale.z = 1 + Math.sin(clock.elapsedTime * 3) * 0.08;
  });
  return (
    <group position={[x, 0, z]}>
      <mesh ref={col} material={mat} position-y={7}><cylinderGeometry args={[0.55, 0.55, 14, 20, 1, true]} /></mesh>
      <mesh ref={pulse} rotation-x={-Math.PI / 2} position-y={0.15}>
        <ringGeometry args={[0.6, 0.85, 40]} />
        <meshBasicMaterial color={GOLD} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <sprite position-y={1.2} scale={5}>
        <spriteMaterial map={glowTexture()} color={GOLD} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** the graduates walking ahead of and behind you, coloured by college in procession order */
const LINE_N = 24, SPACING = 1.8;
function LineUp({ graduate, tools, distance }: { graduate: Graduate; tools: ReturnType<typeof pathTools>; distance: () => number }) {
  const bodies = useRef<THREE.InstancedMesh>(null!), heads = useRef<THREE.InstancedMesh>(null!);
  const march = useMemo(() => marchFor(graduate), [graduate]);
  const female = isFemale(graduate);
  const slots = useMemo(() => {
    const out: { k: number; color: string }[] = [];
    for (const dir of [1, -1]) for (let k = 1; k <= LINE_N; k++) {
      const shift = k <= 7 ? 0 : 1 + Math.floor((k - 8) / 9); // seven of your own college, then the next colleges along
      const c = march.lineup[march.index - dir * shift];
      if (c) out.push({ k: dir * k, color: c.color });
    }
    return out;
  }, [march]);
  const geo = useMemo(() => ({
    body: new THREE.LatheGeometry([[0, 0], [0.38, 0], [0.3, 0.8], [0.2, 1.4], [0, 1.45]].map(([x, y]) => new THREE.Vector2(x, y)), 8),
    head: new THREE.IcosahedronGeometry(0.2, 0).translate(0, 1.62, 0),
  }), []);
  useLayoutEffect(() => {
    const c = new THREE.Color();
    slots.forEach((sl, i) => {
      bodies.current.setColorAt(i, c.set(sl.color));
      heads.current.setColorAt(i, c.set(female ? '#17131f' : '#f4f1ea'));
    });
    bodies.current.instanceColor!.needsUpdate = heads.current.instanceColor!.needsUpdate = true;
  }, [slots, female]);
  useFrame(({ clock }) => {
    const d = distance();
    const [lo] = tools.span[1], [, hi] = tools.span[2];
    slots.forEach((sl, i) => {
      const at = d + sl.k * SPACING;
      const show = at > lo && at < hi && d > lo - 30;
      tools.at(at, _a);
      tools.at(at + 0.5, _b).sub(_a);
      _e.set(0, Math.atan2(-_b.z, _b.x), 0);
      _a.y += Math.abs(Math.sin(clock.elapsedTime * 10 + i)) * 0.05;
      _m.compose(_a, _q.setFromEuler(_e), show ? ONE : _b.set(0, 0, 0));
      bodies.current.setMatrixAt(i, _m);
      heads.current.setMatrixAt(i, _m);
    });
    bodies.current.instanceMatrix.needsUpdate = heads.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group scale={1}>
      <instancedMesh ref={bodies} args={[geo.body, undefined, slots.length]} frustumCulled={false}><meshStandardMaterial roughness={0.6} /></instancedMesh>
      <instancedMesh ref={heads} args={[geo.head, undefined, slots.length]} frustumCulled={false}><meshStandardMaterial roughness={0.8} /></instancedMesh>
    </group>
  );
}

const CONFETTI_N = 140;
// ponytail: module-level particle pool, fine while only one Confetti exists at a time
const PARTS = Array.from({ length: CONFETTI_N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));

function Confetti({ burstRef, color }: { burstRef: RefObject<() => void>; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const life = useRef(0);
  useLayoutEffect(() => {
    const col = new THREE.Color(), palette = [GOLD, '#ffffff', color, '#008540'];
    for (let i = 0; i < CONFETTI_N; i++) ref.current.setColorAt(i, col.set(palette[i % palette.length]));
    ref.current.instanceColor!.needsUpdate = true;
    burstRef.current = () => {
      life.current = 3.6;
      for (const q of PARTS) {
        q.p.set(CERTIFICATE[0], CERTIFICATE[1] + 2.5, CERTIFICATE[2]);
        q.v.set((Math.random() - 0.2) * 10, 6 + Math.random() * 7, (Math.random() - 0.5) * 12);
        q.w.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
      }
    };
  }, [burstRef, color]);
  useFrame((_, dt) => {
    ref.current.visible = life.current > 0;
    if (life.current <= 0) return;
    life.current -= dt;
    PARTS.forEach((q, i) => {
      q.v.y -= 9 * dt;
      q.v.multiplyScalar(1 - 1.4 * dt);
      q.p.addScaledVector(q.v, dt);
      q.r.set(q.r.x + q.w.x * dt, q.r.y + q.w.y * dt, q.r.z + q.w.z * dt);
      ref.current.setMatrixAt(i, _m.compose(q.p, _q.setFromEuler(q.r), ONE));
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, CONFETTI_N]} visible={false} frustumCulled={false}>
      <planeGeometry args={[0.3, 0.45]} />
      <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}

/* ---------- camera ---------- */

const FOV = 35;
// the part of the venue every overview must show: stage to the east end of the seating, track edge to track edge
const FRAME = { x0: -82, x1: 66, z0: -50, z1: 50 };
const MAP_FRAME = { x0: -BOWL.hx - 4, x1: BOWL.hx + 4, z0: -BOWL.hz - 4, z1: BOWL.hz + 4 };

function Rig({ view, hero, heading, hasHero }: { view: View; hero: RefObject<THREE.Vector3>; heading: RefObject<THREE.Vector3>; hasHero: boolean }) {
  const cc = useRef<CameraControls>(null);
  const followed = useRef({ at: new THREE.Vector3(), dir: new THREE.Vector3() });
  const { size, get } = useThree();
  const follow = view === 'follow' && hasHero;

  useEffect(() => {
    const c = cc.current;
    followed.current.at.setScalar(Infinity); // a new view always re-aims the follow camera
    if (!c) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sheet = matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)').matches; // the bottom-sheet layout
    const panel = sheet ? 0 : Math.min(420, size.width * 0.4); // the side panel covers this much on the right
    const below = sheet ? size.height * 0.42 : 0, above = sheet ? 56 : 0; // the sheet, and the view switcher at the top
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // world half-extent per unit of distance across the part of the screen nothing covers
    const th = (tan * (size.height - below - above)) / size.height, tw = (tan * (size.width - panel)) / size.height;
    const F = view === 'map' ? MAP_FRAME : FRAME; // the map shows the whole bowl front, where the gates are
    const hx = (F.x1 - F.x0) / 2, hz = (F.z1 - F.z0) / 2;
    const cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2;
    let dist: number;
    if (view === 'map') {
      dist = Math.max(hz / th, hx / tw) * 1.04; // north up: z runs down the screen, x across
      c.setLookAt(cx, dist, cz + 0.01, cx, 0, cz, smooth);
    } else if (!follow) {
      // from the east stands, looking west at the stage like the Class 55 photo: x runs (foreshortened) up the screen, z across
      dist = THREE.MathUtils.clamp(Math.max((hx * 0.92) / th, (hz * 1.16) / tw), 120, 460);
      const dir = new THREE.Vector3(1, 0.8, 0.32).normalize().multiplyScalar(dist);
      c.setLookAt(cx + 12 + dir.x, dir.y, cz + 4 + dir.z, cx + 12, 0, cz + 4, smooth);
    } else dist = 24;
    // small screens pull the camera back further: push the fog back with it so the venue stays clear
    const fog = get().scene.fog as THREE.Fog | null;
    if (fog) { fog.near = Math.max(280, dist * 1.2); fog.far = fog.near + 700; }
    // keep the scene in the uncovered part: +x moves it left, +y lifts it
    const perPx = (2 * dist * tan) / size.height;
    c.setFocalOffset((panel / 2) * perPx, ((below - above) / 2) * perPx, 0, smooth);
  }, [view, follow, size.width, size.height, get]);

  useFrame(() => {
    if (!follow || !cc.current) return;
    const h = hero.current, d = heading.current, f = followed.current;
    // only re-aim when the graduate moved: re-aiming every frame would keep the camera, and so the render loop, awake forever
    if (h.distanceToSquared(f.at) < 1e-6 && d.distanceToSquared(f.dir) < 1e-6) return;
    f.at.copy(h); f.dir.copy(d);
    cc.current.setLookAt(h.x - d.x * 15, h.y + 11, h.z - d.z * 15, h.x + d.x * 4, h.y + 1, h.z + d.z * 4, true);
  });

  return <CameraControls ref={cc} makeDefault minDistance={10} maxDistance={900} maxPolarAngle={Math.PI / 2.2} smoothTime={0.35} />;
}

/** tells the page once if the scene stays under ~22 fps for two 4-second windows (after a warm-up for shader compiles) */
function Watchdog({ onHeavy }: { onHeavy: () => void }) {
  const w = useRef({ t: -4, frames: 0, slow: 0, done: false });
  useFrame((state, dt) => {
    const c = w.current;
    if (c.done || dt > 1 || state.frameloop !== 'always') return; // a long gap is a hidden tab or a resting scene, not the device
    c.t += dt;
    if (c.t < 0) return;
    c.frames++;
    if (c.t < 4) return;
    c.slow = c.frames / c.t < 22 ? c.slow + 1 : 0;
    c.t = 0; c.frames = 0;
    if (c.slow === 2) { c.done = true; onHeavy(); }
  });
  return null;
}

const NAP_MS = 4000;
/**
 * Stops drawing a few seconds after nothing moves, so a phone left on the overview does not burn battery and heat up.
 * A touch, a scroll, any camera movement or new props (view, graduate, playback, language) wake it.
 */
function Sleep({ busy, poke }: { busy: boolean; poke: string }) {
  const gl = useThree((st) => st.gl), get = useThree((st) => st.get), invalidate = useThree((st) => st.invalidate);
  const controls = useThree((st) => st.controls) as CameraControls | null;
  const t = useRef(0);
  // the scene's own clock: it pauses while asleep, so the ambient effects carry on where they stopped instead of jumping
  useFrame((state, dt) => { t.current += Math.min(dt, 0.1); state.clock.elapsedTime = t.current; }, -1000);
  useEffect(() => {
    let timer = 0;
    const loop = (mode: 'always' | 'demand') => { if (get().frameloop !== mode) { get().setFrameloop(mode); invalidate(); } };
    const wake = () => {
      loop('always');
      clearTimeout(timer);
      if (!busy) timer = window.setTimeout(() => loop('demand'), NAP_MS);
    };
    wake();
    const el = gl.domElement;
    el.addEventListener('pointerdown', wake);
    el.addEventListener('wheel', wake, { passive: true });
    controls?.addEventListener('update', wake);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerdown', wake);
      el.removeEventListener('wheel', wake);
      controls?.removeEventListener('update', wake);
    };
  }, [busy, poke, gl, get, invalidate, controls]);
  return null;
}
