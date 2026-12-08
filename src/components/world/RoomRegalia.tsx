'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  MathUtils,
  Quaternion,
  QuadraticBezierCurve3,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js';
import { KFUPM_SYMBOL } from './kfupmSymbol';
import { BRAND } from './kit';

/** Where a garment's cloth lies: x across it, v from its shoulders (0) to its hem (1). */
type Shape = (x: number, v: number, target: Vector3) => Vector3;

const ZARI = { color: '#d9a83e', metalness: 0.7, roughness: 0.34 };
const BRASS = { color: '#c79a48', metalness: 0.85, roughness: 0.3 };
const WALL_Z = -2.42;
const GARMENT_Z = -2.16;
/** Where the gown and the bisht hang along the wall: a little apart, behind either side of the desk. */
const GOWN_X = -1.15;
const BISHT_X = 0.4;

/** A band of a garment between two edges that may move down its length, lifted a hair off the cloth beneath. */
function band(shape: Shape, from: (v: number) => number, to: (v: number) => number, v0: number, v1: number, lift = 0, slices = 6, stacks = 24) {
  return new ParametricGeometry((s, t, target) => {
    const v = MathUtils.lerp(v0, v1, t);
    shape(MathUtils.lerp(from(v), to(v), s), v, target);
    target.z += lift;
    return target;
  }, slices, stacks);
}

/** Where a badge sits flat on the cloth: a point on its surface, lifted off it, and turned to face out from it. */
function onCloth(shape: Shape, x: number, v: number, lift: number) {
  const at = (dx: number, dv: number) => shape(x + dx, v + dv, new Vector3());
  const across = at(0.005, 0).sub(at(-0.005, 0));
  const down = at(0, 0.005).sub(at(0, -0.005));
  const normal = new Vector3().crossVectors(down, across).normalize();
  if (normal.z < 0) normal.negate();
  return {
    position: at(0, 0).addScaledVector(normal, lift),
    quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal),
  };
}

/** The KFUPM symbol drawn onto a canvas, in the given colours, for a crest or a pin. */
function symbolTexture(octagon: string, tower: string | null, margin = 4) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    context.translate(margin, margin);
    context.scale((size - margin * 2) / 100, (size - margin * 2) / 100);
    context.fillStyle = octagon;
    context.fill(new Path2D(KFUPM_SYMBOL.octagon));
    if (tower) context.fillStyle = tower;
    else context.globalCompositeOperation = 'destination-out';
    context.fill(new Path2D(KFUPM_SYMBOL.tower));
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Frees what a component built for itself when it leaves the scene. */
function useDisposal(items: { dispose(): void }[]) {
  useEffect(() => () => items.forEach((item) => item.dispose()), [items]);
}

/** A wooden hanger on a brass hook, over a peg standing out from the wall. */
function Hanger({ width }: { width: number }) {
  const parts = useMemo(() => {
    const bar = new TubeGeometry(new QuadraticBezierCurve3(
      new Vector3(-width, -0.072, -0.05), new Vector3(0, 0.03, 0.01), new Vector3(width, -0.072, -0.05)), 24, 0.011, 8);
    const stem = new CylinderGeometry(0.004, 0.004, 0.07, 8);
    const hook = new TorusGeometry(0.022, 0.004, 8, 20, Math.PI * 1.25);
    const peg = new CylinderGeometry(0.009, 0.009, GARMENT_Z - WALL_Z, 12);
    return { bar, stem, hook, peg };
  }, [width]);
  useDisposal(useMemo(() => Object.values(parts), [parts]));

  return (
    <group>
      <mesh geometry={parts.bar} castShadow>
        <meshStandardMaterial color="#5c3d29" roughness={0.6} />
      </mesh>
      <mesh geometry={parts.stem} position={[0, 0.06, 0]}>
        <meshStandardMaterial {...BRASS} />
      </mesh>
      <mesh geometry={parts.hook} position={[0, 0.112, -0.012]} rotation={[0, Math.PI / 2, -0.2]}>
        <meshStandardMaterial {...BRASS} />
      </mesh>
      <mesh geometry={parts.peg} position={[0, 0.118, (WALL_Z - GARMENT_Z) / 2]} rotation-x={Math.PI / 2}>
        <meshStandardMaterial {...BRASS} />
      </mesh>
    </group>
  );
}

/** A soft picture light above a garment, so each one hangs in its own pool of light on the dark wall. */
function GarmentLight({ x }: { x: number }) {
  const spot = useRef<SpotLight>(null);
  useLayoutEffect(() => {
    if (!spot.current) return;
    spot.current.target.position.set(x, 1.3, GARMENT_Z);
    spot.current.target.updateMatrixWorld();
  }, [x]);
  return <spotLight ref={spot} color="#ffe2bf" position={[x, 3.5, -0.95]} intensity={24} angle={0.42} penumbra={0.9} decay={1.6} />;
}

/** The KFUPM crest: the symbol in its negative version, white with the tower cut out, as on the graduates' robes. */
function Crest({ place, size }: { place: ReturnType<typeof onCloth>; size: number }) {
  const texture = useMemo(() => symbolTexture(BRAND.white, null), []);
  useDisposal(useMemo(() => [texture], [texture]));
  return (
    <mesh position={place.position} quaternion={place.quaternion}>
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial map={texture} alphaTest={0.5} roughness={0.6} side={DoubleSide} />
    </mesh>
  );
}

// The men's graduation abaya: a black meshlah (بشت), designed for KFUPM. It is cut broad and nearly square, so on a
// hanger it falls straight from wide, rounded shoulders, open down the front. Gold zari edges the opening (broad at
// the neck, tapering to a point at the waist, then a thread to the hem), the collar, the shoulder seams and the
// sleeve openings, with the gold cords and tassels at the neck. Beside the zari runs a line in the graduate's
// college colour, and the university crest is sewn on the chest.
const BISHT_LENGTH = 1.42;
const bishtWidth = (v: number) => 0.3 + 0.1 * MathUtils.smoothstep(v, 0, 0.07) + 0.06 * v;
const bishtOpening = (v: number) => 0.018 + 0.04 * v + 0.03 * v * v;
const ZARI_END = 0.46;
const zariWidth = (v: number) => Math.max(0.006, 0.056 * Math.max(0, 1 - v / ZARI_END) ** 0.65);
const bishtShape: Shape = (x, v, target) => {
  const across = MathUtils.clamp(x / bishtWidth(v), -1, 1);
  const reach = Math.abs(x);
  // Over the hanger the cloth slopes from the collar; past its ends it falls more gently to the shoulder's edge.
  const shoulder = reach <= 0.215 ? -0.072 * (reach / 0.215) ** 1.3 : -0.072 - 0.3 * (reach - 0.215) ** 1.6;
  const folds = 0.014 * Math.sin(x * 40 + v * 1.5) * MathUtils.smoothstep(v, 0.08, 0.9) * (0.5 + 0.5 * Math.abs(across));
  return target.set(x, shoulder * (1 - v) - v * BISHT_LENGTH,
    0.05 * Math.cos((across * Math.PI) / 2) - 0.09 * Math.abs(across) ** 4 + folds);
};

function Tassel({ at }: { at: Vector3 }) {
  return (
    <group position={at}>
      <mesh position-y={-0.045}>
        <cylinderGeometry args={[0.003, 0.003, 0.09, 6]} />
        <meshStandardMaterial {...ZARI} />
      </mesh>
      <mesh position-y={-0.1}>
        <coneGeometry args={[0.011, 0.035, 10]} />
        <meshStandardMaterial {...ZARI} />
      </mesh>
    </group>
  );
}

function Bisht({ x, satin }: { x: number; satin: string }) {
  const parts = useMemo(() => {
    const side = (sign: 1 | -1) => {
      const edge = (offset: number) => (v: number) => sign * (bishtOpening(v) + offset);
      return {
        cloth: band(bishtShape, edge(0), (v) => sign * bishtWidth(v), 0, 1, 0, 36, 48),
        zari: band(bishtShape, edge(0), (v) => sign * (bishtOpening(v) + zariWidth(v)), 0, ZARI_END, 0.003, 6, 24),
        thread: band(bishtShape, edge(0), edge(0.007), ZARI_END - 0.01, 1, 0.003, 2, 24),
        college: band(bishtShape, (v) => sign * (bishtOpening(v) + zariWidth(v) + 0.005),
          (v) => sign * (bishtOpening(v) + zariWidth(v) + 0.016), 0, ZARI_END - 0.04, 0.003, 2, 24),
        seam: band(bishtShape, () => sign * 0.1, (v) => sign * (bishtWidth(v) - 0.03), 0.006, 0.014, 0.003, 12, 2),
        sleeve: band(bishtShape, (v) => sign * (bishtWidth(v) - 0.022), (v) => sign * bishtWidth(v), 0.07, 0.42, 0.003, 2, 16),
      };
    };
    return {
      lining: band(bishtShape, (v) => -bishtWidth(v) * 0.95, (v) => bishtWidth(v) * 0.95, 0.02, 1, -0.03, 20, 20),
      left: side(-1),
      right: side(1),
      collar: band(bishtShape, () => -0.1, () => 0.1, 0, 0.022, 0.004, 12, 2),
    };
  }, []);
  const all = useMemo(() => [parts.lining, parts.collar, ...[parts.left, parts.right].flatMap((side) => Object.values(side) as BufferGeometry[])], [parts]);
  useDisposal(all);
  const crest = useMemo(() => onCloth(bishtShape, 0.24, 0.15, 0.006), []);
  const tassels = useMemo(() => [-1, 1].map((sign) => bishtShape(sign * (bishtOpening(0.03) + 0.03), 0.03, new Vector3()).add(new Vector3(0, 0, 0.012))), []);

  return (
    <group position={[x, 2.1, GARMENT_Z]}>
      <Hanger width={0.215} />
      <mesh geometry={parts.lining}>
        <meshStandardMaterial color="#0c0c0f" roughness={0.9} side={DoubleSide} />
      </mesh>
      {[parts.left, parts.right].map((side, i) => (
        <group key={i}>
          <mesh geometry={side.cloth} castShadow>
            <meshStandardMaterial color="#17171b" roughness={0.86} side={DoubleSide} />
          </mesh>
          {[side.zari, side.thread, side.seam, side.sleeve].map((geometry, j) => (
            <mesh key={j} geometry={geometry}>
              <meshStandardMaterial {...ZARI} side={DoubleSide} />
            </mesh>
          ))}
          <mesh geometry={side.college}>
            <meshStandardMaterial color={satin} roughness={0.45} side={DoubleSide} />
          </mesh>
        </group>
      ))}
      <mesh geometry={parts.collar}>
        <meshStandardMaterial {...ZARI} side={DoubleSide} />
      </mesh>
      {tassels.map((at, i) => <Tassel key={i} at={at} />)}
      <Crest place={crest} size={0.072} />
    </group>
  );
}

// The women's graduation gown, the academic gown of KFUPM's uniform: black, with a smooth fitted yoke over the
// shoulders, fluted pleats falling from the yoke seam, a satin-faced V collar, a closed front, long bell sleeves,
// and the KFUPM crest on the chest.
const GOWN_LENGTH = 1.5;
const YOKE = 0.15;
const gownWidth = (v: number) => 0.185 + 0.025 * MathUtils.smoothstep(v, 0, 0.06) + 0.11 * MathUtils.smoothstep(v, YOKE, 1);
const gownBody = (x: number, v: number, target: Vector3, pleats: number) => {
  const across = MathUtils.clamp(x / gownWidth(v), -1, 1);
  const shoulder = -0.07 * Math.min(Math.abs(x) / 0.2, 1) ** 1.3;
  return target.set(x, shoulder * (1 - v) - v * GOWN_LENGTH,
    0.06 * Math.cos((across * Math.PI) / 2) - 0.05 * Math.abs(across) ** 3 +
      pleats * 0.014 * Math.sin(x * 68) * MathUtils.smoothstep(v, YOKE, YOKE + 0.16));
};
const gownShape: Shape = (x, v, target) => gownBody(x, v, target, 1);
/** The yoke, collar and crest lie where the cloth is smooth, above the pleats. */
const chestShape: Shape = (x, v, target) => gownBody(x, v, target, 0);
const COLLAR_POINT = 0.1;

function sleeve(sign: 1 | -1) {
  return new ParametricGeometry((s, t, target) => {
    // A long bell sleeve hanging beside the body, gathered at the shoulder and opening wide towards the cuff.
    const radius = 0.04 + 0.085 * t ** 1.6;
    const angle = (s - 0.5) * Math.PI * 1.3;
    return target.set(
      sign * (0.21 + 0.06 * t) + Math.sin(angle) * radius * 0.9,
      -0.05 - t * 0.8,
      0.03 + Math.cos(angle) * radius * 0.6 + 0.006 * Math.sin(angle * 7) * t,
    );
  }, 16, 24);
}

function Gown({ x }: { x: number }) {
  const parts = useMemo(() => {
    const collarLine = (sign: 1 | -1) => (v: number) => sign * (0.13 - 0.125 * (v / COLLAR_POINT));
    return {
      body: band(gownShape, (v) => -gownWidth(v), gownWidth, 0, 1, 0, 64, 48),
      sleeves: [sleeve(-1), sleeve(1)],
      collar: ([-1, 1] as const).map((sign) => band(chestShape, (v) => collarLine(sign)(v) - 0.016, (v) => collarLine(sign)(v) + 0.016, 0, COLLAR_POINT, 0.004, 2, 10)),
      yoke: band(chestShape, (v) => -gownWidth(v), gownWidth, YOKE - 0.004, YOKE + 0.004, 0.002, 24, 1),
      front: band(gownShape, () => -0.004, () => 0.004, COLLAR_POINT, 1, 0.003, 1, 24),
    };
  }, []);
  useDisposal(useMemo(() => [parts.body, parts.yoke, parts.front, ...parts.sleeves, ...parts.collar], [parts]));
  const crest = useMemo(() => onCloth(chestShape, 0.12, 0.1, 0.006), []);

  return (
    <group position={[x, 2.1, GARMENT_Z]}>
      <Hanger width={0.2} />
      <mesh geometry={parts.body} castShadow>
        <meshStandardMaterial color="#17171b" roughness={0.7} side={DoubleSide} />
      </mesh>
      {parts.sleeves.map((geometry, i) => (
        <mesh key={i} geometry={geometry} castShadow>
          <meshStandardMaterial color="#141418" roughness={0.7} side={DoubleSide} />
        </mesh>
      ))}
      {parts.collar.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color="#232329" roughness={0.3} metalness={0.1} side={DoubleSide} />
        </mesh>
      ))}
      {[parts.yoke, parts.front].map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshStandardMaterial color="#0b0b0d" roughness={0.8} side={DoubleSide} />
        </mesh>
      ))}
      <Crest place={crest} size={0.05} />
    </group>
  );
}

/**
 * Behind the desk, a bisht and a graduate's gown hang a little apart on the wall, each in its own light.
 * `satin` is the graduate's college colour for the line on the bisht, once known; until then, KFUPM gold.
 */
export function HangingRegalia({ satin = BRAND.yellow }: { satin?: string }) {
  return (
    <>
      <mesh position={[0, 3, WALL_Z]} receiveShadow>
        <planeGeometry args={[16, 6]} />
        <meshStandardMaterial color="#1f1b17" roughness={0.92} />
      </mesh>
      <Gown x={GOWN_X} />
      <GarmentLight x={GOWN_X} />
      <Bisht x={BISHT_X} satin={satin} />
      <GarmentLight x={BISHT_X} />
    </>
  );
}

/**
 * A small KFUPM lapel pin lying on the desk: the symbol in its own colours, turquoise with the tower in white,
 * set in a thin gold rim.
 */
export function KfupmPin({ position, turn }: { position: [number, number, number]; turn: number }) {
  const width = 0.085;
  const texture = useMemo(() => symbolTexture(BRAND.turquoise, BRAND.white, 14), []);
  // An octagon's circumradius from the width across its flats.
  const radius = width / 2 / Math.cos(Math.PI / 8);
  const body = useMemo(() => new CylinderGeometry(radius, radius * 1.04, 0.008, 8).rotateY(Math.PI / 8), [radius]);
  useDisposal(useMemo(() => [texture, body], [texture, body]));

  return (
    <group position={position} rotation-y={turn}>
      <mesh geometry={body} position-y={0.004} castShadow receiveShadow>
        <meshStandardMaterial color="#d9a83e" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position-y={0.0085} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width, width]} />
        <meshStandardMaterial map={texture} alphaTest={0.5} roughness={0.2} metalness={0.1} />
      </mesh>
    </group>
  );
}
