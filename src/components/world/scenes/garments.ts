import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CylinderGeometry, LatheGeometry, MathUtils, SphereGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Piece } from '@/lib/types';

/**
 * The clothes in your locker, sculpted as smooth cloth rather than blocks. Each piece is a few layers, one per material:
 * the room gives every finish its material. A piece's origin is where it hangs: the middle of the rail for anything on a
 * hanger, or the bend of its hook for what hangs on the door. Its front faces +z. Sizes are in metres.
 */
export type Finish = 'wool' | 'crepe' | 'gown' | 'facing' | 'cotton' | 'satin' | 'zari' | 'tassel' | 'brass' | 'wood' | 'hijab' | 'pearl' | 'cord';

export interface Layer {
  finish: Finish;
  geometry: BufferGeometry;
}

const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const smooth = (t: number) => MathUtils.smootherstep(t, 0, 1);

/** A small, repeatable random number source, so every visit drapes the cloth the same way. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * How much light reaches each point of a grid: the bottom of a fold, with cloth rising on both sides of it, gets less.
 * Each point is compared with the shape the cloth would have if smoothed out a few centimetres round it.
 */
function shading(rows: Vector3[][], normals: Float32Array, wrap: boolean) {
  const [count, across] = [rows.length, rows[0].length];
  let smoothed = rows.map((row) => row.map((point) => point.clone()));
  for (let pass = 0; pass < 10; pass++) {
    smoothed = smoothed.map((row, i) =>
      row.map((_, j) => {
        const left = wrap ? (j - 1 + across) % across : Math.max(0, j - 1);
        const right = wrap ? (j + 1) % across : Math.min(across - 1, j + 1);
        return new Vector3()
          .add(smoothed[Math.max(0, i - 1)][j])
          .add(smoothed[Math.min(count - 1, i + 1)][j])
          .add(row[left])
          .add(row[right])
          .multiplyScalar(0.25);
      }),
    );
  }
  const colors = new Float32Array(count * across * 3);
  const normal = new Vector3();
  rows.forEach((row, i) =>
    row.forEach((point, j) => {
      const k = i * across + j;
      const hollow = normal.fromArray(normals, k * 3).dot(smoothed[i][j].clone().sub(point));
      const light = MathUtils.clamp(1 - hollow * 28, 0.42, 1);
      colors.set([light, light, light], k * 3);
    }),
  );
  return colors;
}

/**
 * A smooth surface through rows of points, every row as long as the others. `wrap` joins each row's ends into a ring.
 * Texture coordinates are in metres along both directions, so a woven or stitched texture keeps its size on every piece.
 * Its colours darken the hollows of its folds.
 */
function surface(rows: Vector3[][], wrap = false) {
  const across = rows[0].length;
  const positions = new Float32Array(rows.length * across * 3);
  const uvs = new Float32Array(rows.length * across * 2);
  const down = new Array<number>(across).fill(0);
  rows.forEach((row, i) => {
    let side = 0;
    row.forEach((point, j) => {
      if (j > 0) side += point.distanceTo(row[j - 1]);
      if (i > 0) down[j] += point.distanceTo(rows[i - 1][j]);
      const k = i * across + j;
      positions.set([point.x, point.y, point.z], k * 3);
      uvs.set([side, down[j]], k * 2);
    });
  });
  const indices: number[] = [];
  const columns = wrap ? across : across - 1;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < columns; j++) {
      const a = i * across + j;
      const b = i * across + ((j + 1) % across);
      indices.push(a, a + across, b, b, a + across, b + across);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new BufferAttribute(shading(rows, geometry.attributes.normal.array as Float32Array, wrap), 3));
  return geometry;
}

/** Evenly spaced points along a smooth curve through the given ones. */
const along = (points: Vector3[], count: number) => new CatmullRomCurve3(points, false, 'centripetal').getSpacedPoints(count);

/**
 * A tube or band swept along a path. At each point `section(t)` lays out the cross-section, x to the path's side and y
 * along its normal; `up(t)` says which way the normal leans, so a band can lie flat on a shoulder and then hang.
 */
function sweep(path: Vector3[], section: (t: number) => [number, number][], { wrap = true, up = (): Vector3 => Z }: { wrap?: boolean; up?: (t: number) => Vector3 } = {}) {
  const count = path.length;
  const rows = path.map((point, i) => {
    const t = i / (count - 1);
    const tangent = new Vector3().subVectors(path[Math.min(i + 1, count - 1)], path[Math.max(i - 1, 0)]).normalize();
    const lean = up(t);
    const normal = lean.clone().addScaledVector(tangent, -lean.dot(tangent));
    if (normal.lengthSq() < 1e-8) normal.copy(Y).addScaledVector(tangent, -tangent.y);
    normal.normalize();
    const side = new Vector3().crossVectors(tangent, normal).normalize();
    return section(t).map(([x, y]) => point.clone().addScaledVector(side, x).addScaledVector(normal, y));
  });
  return surface(rows, wrap);
}

/** A ring of points for a tube's cross-section, an ellipse with an optional ripple. */
const ring = (width: number, depth: number, count = 20, ripple: (angle: number) => number = () => 0) =>
  Array.from({ length: count }, (_, j): [number, number] => {
    const angle = (j / count) * Math.PI * 2;
    const grow = 1 + ripple(angle);
    return [Math.cos(angle) * width * grow, Math.sin(angle) * depth * grow];
  });

/** A thin round wire or cord along a path. */
const wire = (path: Vector3[], radius: number, count = 10) => sweep(path, () => ring(radius, radius, count));

const join = (geometries: BufferGeometry[]) => {
  // Some shapes from three.js come without an index; give them a plain one so they merge with the rest.
  for (const geometry of geometries) {
    const count = geometry.attributes.position.count;
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    if (!geometry.attributes.color) geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  }
  const merged = mergeGeometries(geometries);
  geometries.forEach((geometry) => geometry.dispose());
  return merged;
};

/** Shapes from three.js, moved into place, with the same attributes as the swept ones so they merge. */
function placed(shape: BufferGeometry, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) {
  shape.scale(...scale).rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...position);
  return shape;
}

// ---------------------------------------------------------------------------------------------------------------------
// Hangers

/** The hanger's shoulders sit this far below the rail, where its hook rests. */
const SHOULDERS = -0.085;

/** A wooden hanger on a brass hook that curls over the rail. */
function hanger(): Layer[] {
  const arch = along(
    [
      new Vector3(-0.205, SHOULDERS - 0.035, 0),
      new Vector3(-0.1, SHOULDERS - 0.004, 0),
      new Vector3(0, SHOULDERS + 0.01, 0),
      new Vector3(0.1, SHOULDERS - 0.004, 0),
      new Vector3(0.205, SHOULDERS - 0.035, 0),
    ],
    40,
  );
  const wood = join([
    sweep(arch, (t) => {
      const height = MathUtils.lerp(0.012, 0.022, Math.sin(Math.PI * t));
      return ring(height, 0.0075, 16);
    }),
    ...[arch[0], arch[arch.length - 1]].map((end) => placed(new SphereGeometry(0.0115, 12, 10), [end.x, end.y, end.z], [0, 0, 0], [1, 1, 0.66])),
  ]);
  const hook = along(
    [
      new Vector3(0, SHOULDERS + 0.012, 0),
      new Vector3(0, -0.045, 0.012),
      new Vector3(0, -0.012, 0.024),
      new Vector3(0, 0.014, 0.019),
      new Vector3(0, 0.026, 0),
      new Vector3(0, 0.014, -0.019),
      new Vector3(0, -0.006, -0.022),
    ],
    40,
  );
  const brass = join([wire(hook, 0.0034), placed(new CylinderGeometry(0.0075, 0.0085, 0.018, 14), [0, SHOULDERS + 0.016, 0])]);
  return [
    { finish: 'wood', geometry: wood },
    { finish: 'brass', geometry: brass },
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// Robes

interface Robe {
  /** From the shoulder line down to the hem. */
  length: number;
  /** Half the width at the shoulders, under the arms and at the hem. */
  shoulder: number;
  chest: number;
  hem: number;
  /** Half the depth under the arms and at the hem. Cloth on a hanger hangs much flatter than on a body. */
  depth: [number, number];
  /** How far the shoulders fall from the neck to their tips. */
  slope: number;
  folds: number;
  /** How deep the folds are at the hem. */
  fold: number;
  seed: number;
  /** Half the opening down the front, in radians, at the neck and at the hem, for a robe that hangs open. */
  open?: [number, number];
}

/** A point on a robe's outside. `v` runs from the shoulders (0) to the hem (1); `angle` round it, 0 at the middle of the front. */
function robeAt(robe: Robe, v: number, angle: number, out = new Vector3()) {
  const width = v < 0.16 ? MathUtils.lerp(robe.shoulder, robe.chest, smooth(v / 0.16)) : MathUtils.lerp(robe.chest, robe.hem, ((v - 0.16) / 0.84) ** 1.15);
  const depth = 0.012 + MathUtils.lerp(robe.depth[0], robe.depth[1], v) * MathUtils.smoothstep(v, 0, 0.1);
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  let x = width * sin;
  let z = depth * cos;
  // The folds push the cloth in and out along its surface's normal, deepest at the hem.
  const [nx, nz] = [sin / width, cos / depth];
  const size = Math.hypot(nx, nz);
  const amount = robe.fold * (0.1 + 0.9 * v ** 1.4);
  const ripple = 0.62 * Math.sin(robe.folds * angle + robe.seed) + 0.38 * Math.sin(robe.folds * 1.618 * angle + robe.seed * 2.3);
  x += (nx / size) * amount * ripple;
  z += (nz / size) * amount * ripple;
  const fall = robe.slope * Math.min(1, (x / robe.shoulder) ** 2) * (1 - MathUtils.smoothstep(v, 0, 0.3));
  const hemWave = amount * 0.35 * ripple * MathUtils.smoothstep(v, 0.86, 1);
  return out.set(x, SHOULDERS - 0.006 - v * robe.length - fall + hemWave, z);
}

/** Half the front opening at `v`, or 0 for a closed robe. */
const gapAt = (robe: Robe, v: number) => (robe.open ? MathUtils.lerp(robe.open[0], robe.open[1], v ** 0.8) : 0);

function robeBody(robe: Robe) {
  const rows = 64;
  const around = robe.open ? 97 : 96;
  return surface(
    Array.from({ length: rows + 1 }, (_, i) => {
      const v = i / rows;
      const gap = gapAt(robe, v);
      return Array.from({ length: around }, (_, j) => {
        const angle = robe.open ? gap + (j / (around - 1)) * (Math.PI * 2 - gap * 2) : (j / around) * Math.PI * 2;
        return robeAt(robe, v, angle);
      });
    }),
    !robe.open,
  );
}

/** The outward normal of a robe's surface at a point, and the way across it towards growing angles. */
function robeFrame(robe: Robe, v: number, angle: number) {
  const point = robeAt(robe, v, angle);
  const across = robeAt(robe, v, angle + 0.01).sub(point).normalize();
  const down = robeAt(robe, Math.min(1, v + 0.004), angle).sub(robeAt(robe, Math.max(0, v - 0.004), angle)).normalize();
  const normal = new Vector3().crossVectors(down, across).normalize();
  if (normal.x * point.x + normal.z * point.z < 0) normal.negate();
  return { point, across, normal };
}

/**
 * A band laid on a robe's surface, such as the bisht's gold edging: from `from` to `to` down the robe, starting at
 * `angle(v)` and reaching `width(v)` across it towards `direction`. It hugs the folds, a hair above the cloth.
 */
function robeBand(robe: Robe, from: number, to: number, angle: (v: number) => number, width: (v: number) => number, direction: 1 | -1, lift = 0.003) {
  const steps = 48;
  const across = 4;
  return surface(
    Array.from({ length: steps + 1 }, (_, i) => {
      const v = MathUtils.lerp(from, to, i / steps);
      const start = angle(v);
      // How many radians make the band's width here.
      const step = robeAt(robe, v, start + 0.01).distanceTo(robeAt(robe, v, start)) / 0.01;
      return Array.from({ length: across + 1 }, (_, j) => {
        const turn = start + direction * ((j / across) * width(v)) / step;
        const { point, normal } = robeFrame(robe, v, turn);
        return point.addScaledVector(normal, lift);
      });
    }),
  );
}

interface Sleeve {
  length: number;
  /** Half the opening at the shoulder and at the cuff. */
  from: number;
  to: number;
  /** How far the cuff hangs out from the shoulder's tip. */
  out: number;
  fold: number;
}

function sleevePath(robe: Robe, sleeve: Sleeve, side: 1 | -1) {
  const tip = robe.shoulder;
  return along(
    [
      new Vector3(side * (tip - 0.035), SHOULDERS - 0.02 - robe.slope * 0.85, 0.01),
      new Vector3(side * (tip + 0.005), SHOULDERS - 0.11 - robe.slope, 0.035),
      new Vector3(side * (tip + sleeve.out * 0.6), SHOULDERS - 0.3 - robe.slope, 0.065),
      new Vector3(side * (tip + sleeve.out), SHOULDERS - robe.slope - sleeve.length, 0.09),
    ],
    44,
  );
}

function sleeveTube(robe: Robe, sleeve: Sleeve, side: 1 | -1) {
  return sweep(sleevePath(robe, sleeve, side), (t) => {
    // The sleeve's head rounds into the shoulder, then the sleeve widens towards its cuff.
    const radius = MathUtils.lerp(sleeve.from, sleeve.to, t ** 1.2) * MathUtils.lerp(0.25, 1, smooth(Math.min(1, t / 0.18)));
    return ring(radius, radius * 0.72, 30, (angle) => sleeve.fold * t ** 1.3 * Math.sin(5 * angle + robe.seed + side));
  });
}

/** A cuff band round a sleeve's end. */
function cuff(robe: Robe, sleeve: Sleeve, side: 1 | -1) {
  const path = sleevePath(robe, sleeve, side);
  const tail = path.slice(-6);
  return sweep(tail, () => ring(sleeve.to + 0.004, (sleeve.to + 0.004) * 0.72, 30));
}

const BISHT: Robe = { length: 1.36, shoulder: 0.28, chest: 0.33, hem: 0.56, depth: [0.09, 0.17], slope: 0.07, folds: 9, fold: 0.05, seed: 1.1, open: [0.2, 0.5] };
const GOWN: Robe = { length: 1.36, shoulder: 0.22, chest: 0.24, hem: 0.42, depth: [0.085, 0.13], slope: 0.065, folds: 13, fold: 0.022, seed: 0.4 };
const ABAYA: Robe = { length: 1.5, shoulder: 0.21, chest: 0.22, hem: 0.38, depth: [0.08, 0.12], slope: 0.065, folds: 10, fold: 0.026, seed: 2.2 };
const THOBE: Robe = { length: 1.5, shoulder: 0.21, chest: 0.215, hem: 0.31, depth: [0.075, 0.09], slope: 0.06, folds: 7, fold: 0.012, seed: 3.4 };

/** The bisht: a wide black cloak that hangs open, edged in gold embroidery down the front, round the neck and at the arms. */
function bisht(): Layer[] {
  const robe = BISHT;
  const [neck] = robe.open ?? [0, 0];
  const edge = (v: number, side: 1 | -1) => (side === 1 ? gapAt(robe, v) : Math.PI * 2 - gapAt(robe, v));
  const edging = (v: number) => MathUtils.lerp(0.07, 0.032, v ** 0.7);
  const collar = along(
    [
      robeAt(robe, 0, neck + 0.02),
      new Vector3(-0.075, SHOULDERS + 0.004, -0.01),
      new Vector3(0, SHOULDERS + 0.012, -0.03),
      new Vector3(0.075, SHOULDERS + 0.004, -0.01),
      robeAt(robe, 0, Math.PI * 2 - neck - 0.02),
    ].map((point) => point.add(new Vector3(0, 0.004, 0.004))),
    40,
  );
  return [
    ...hanger(),
    { finish: 'wool', geometry: robeBody(robe) },
    {
      finish: 'zari',
      geometry: join([
        robeBand(robe, 0, 1, (v) => edge(v, 1), edging, 1),
        robeBand(robe, 0, 1, (v) => edge(v, -1), edging, -1),
        sweep(collar, () => [[-0.024, 0], [-0.008, 0], [0.008, 0], [0.024, 0]], { wrap: false, up: () => Y.clone().add(Z).normalize() }),
        // The arm openings, one down each side.
        ...([1, -1] as const).map((side) => robeBand(robe, 0.08, 0.4, () => side * (Math.PI / 2) - 0.08, () => 0.034, 1, 0.004)),
      ]),
    },
  ];
}

/** The women's graduation gown: black, pleated, with wide bell sleeves and glossy facings down the front. */
function gown(): Layer[] {
  const robe = GOWN;
  const sleeve: Sleeve = { length: 0.58, from: 0.085, to: 0.19, out: 0.07, fold: 0.07 };
  return [
    ...hanger(),
    { finish: 'gown', geometry: join([robeBody(robe), sleeveTube(robe, sleeve, 1), sleeveTube(robe, sleeve, -1)]) },
    {
      finish: 'facing',
      geometry: join(([1, -1] as const).map((side) => robeBand(robe, 0.01, 0.995, () => side * 0.07, () => 0.075, side))),
    },
  ];
}

/** The abaya: long, black and loose, with wide straight sleeves. */
function abaya(): Layer[] {
  const robe = ABAYA;
  const sleeve: Sleeve = { length: 0.6, from: 0.075, to: 0.115, out: 0.06, fold: 0.06 };
  return [...hanger(), { finish: 'crepe', geometry: join([robeBody(robe), sleeveTube(robe, sleeve, 1), sleeveTube(robe, sleeve, -1)]) }];
}

/** The white thobe: a standing collar, a buttoned placket down the chest, and long narrow sleeves with cuffs. */
function thobe(): Layer[] {
  const robe = THOBE;
  const sleeve: Sleeve = { length: 0.6, from: 0.075, to: 0.058, out: 0.035, fold: 0.025 };
  const collarPath = Array.from({ length: 41 }, (_, i) => {
    const angle = (i / 40) * Math.PI * 2;
    return new Vector3(Math.sin(angle) * 0.062, SHOULDERS + 0.008 + Math.cos(angle) * 0.008, Math.cos(angle) * 0.04 + 0.004);
  });
  const placket = robeBand(robe, 0.012, 0.3, () => -0.06, () => 0.034, 1, 0.003);
  const buttons = [0.05, 0.12, 0.19, 0.26].map((v) => {
    const { point, normal } = robeFrame(robe, v, 0);
    const at = point.addScaledVector(normal, 0.006);
    return placed(new SphereGeometry(0.0065, 12, 8), [at.x, at.y, at.z], [0, 0, 0], [1, 1, 0.45]);
  });
  return [
    ...hanger(),
    {
      finish: 'cotton',
      geometry: join([
        robeBody(robe),
        sleeveTube(robe, sleeve, 1),
        sleeveTube(robe, sleeve, -1),
        cuff(robe, sleeve, 1),
        cuff(robe, sleeve, -1),
        sweep(collarPath, () => [[0, -0.02], [0, 0], [0, 0.02]], { wrap: false, up: () => Y }),
        placket,
      ]),
    },
    { finish: 'pearl', geometry: join(buttons) },
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// The stole

/** One end of the stole: from behind the hanger's neck, over its shoulder, then straight down, cut on a slant. */
function stoleEnd(side: 1 | -1, length: number, width: number) {
  const curve = new CatmullRomCurve3(
    [
      new Vector3(side * 0.012, SHOULDERS + 0.03, -0.03),
      new Vector3(side * 0.06, SHOULDERS + 0.022, -0.005),
      new Vector3(side * 0.095, SHOULDERS - 0.01, 0.03),
      new Vector3(side * 0.104, SHOULDERS - 0.15, 0.045),
      new Vector3(side * 0.112, SHOULDERS - 0.6, 0.05),
      new Vector3(side * 0.116, SHOULDERS - length, 0.052),
    ],
    false,
    'centripetal',
  );
  const total = curve.getLength();
  const slant = 0.075;
  // The outer edge runs a little longer than the inner one, so the end is cut on a slant.
  const reach = (u: number) => (total - slant + slant * (side === 1 ? u : 1 - u)) / total;
  const steps = 80;
  const across = 6;
  const lean = (t: number) => Y.clone().lerp(Z, smooth(Math.min(1, t * 6))).normalize();
  const edgeRows: Vector3[][] = [];
  const rows = Array.from({ length: steps + 1 }, (_, i) =>
    Array.from({ length: across + 1 }, (_, j) => {
      const u = j / across;
      const t = (i / steps) * reach(u);
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const normal = lean(t).addScaledVector(tangent, -lean(t).dot(tangent)).normalize();
      const sideways = new Vector3().crossVectors(tangent, normal).normalize();
      const at = point.addScaledVector(sideways, (u - 0.5) * width);
      if (j === 0 || j === across) (edgeRows[j === 0 ? 0 : 1] ??= []).push(at.clone().addScaledVector(normal, 0.002));
      return at;
    }),
  );
  const band = surface(rows);
  const bottom = rows[steps].map((point) => point.clone().add(new Vector3(0, 0, 0.002)));
  const piping = join([wire(edgeRows[0], 0.0028, 8), wire(edgeRows[1], 0.0028, 8), wire(bottom, 0.0028, 8)]);
  return { band, piping };
}

/** The stole round its hanger's neck, both ends hanging side by side in your college's satin, piped in gold. */
function stole(): Layer[] {
  const ends = ([1, -1] as const).map((side) => stoleEnd(side, 1.02, 0.115));
  return [
    ...hanger(),
    { finish: 'satin', geometry: join(ends.map(({ band }) => band)) },
    { finish: 'tassel', geometry: join(ends.map(({ piping }) => piping)) },
  ];
}

// ---------------------------------------------------------------------------------------------------------------------
// On the door's hooks. The door's face is at z = WALL behind the hook.

export const WALL = -0.06;

/** A brass coat hook screwed to the door, its arm reaching out and up to a round tip. Pieces hang from its bend at the origin. */
export function coatHook(): BufferGeometry {
  const arm = along([new Vector3(0, -0.05, WALL + 0.004), new Vector3(0, -0.035, WALL + 0.035), new Vector3(0, -0.006, -0.004), new Vector3(0, 0.012, 0.012), new Vector3(0, 0.034, 0.02)], 30);
  return join([
    placed(new RoundedBoxGeometry(0.036, 0.085, 0.01, 2, 0.004), [0, -0.035, WALL + 0.005]),
    wire(arm, 0.0055, 12),
    placed(new SphereGeometry(0.01, 14, 10), [0, 0.036, 0.021]),
  ]);
}

interface Drape {
  /** Particles across and down. */
  columns: number;
  rows: number;
  /** Where each particle starts, from its column and row. */
  start: (column: number, row: number) => Vector3;
  /** Which particles hold on the hook. */
  pinned: (column: number, row: number) => boolean;
  seed: number;
}

/** Twice as many points along each row and down each column, on a smooth curve through the old ones. */
function refine(rows: Vector3[][]): Vector3[][] {
  const doubled = (line: Vector3[]) => {
    const out: Vector3[] = [];
    for (let i = 0; i < line.length; i++) {
      out.push(line[i]);
      if (i === line.length - 1) break;
      const [p0, p1, p2, p3] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
      out.push(new Vector3().addScaledVector(p0, -1 / 16).addScaledVector(p1, 9 / 16).addScaledVector(p2, 9 / 16).addScaledVector(p3, -1 / 16));
    }
    return out;
  };
  const wide = rows.map(doubled);
  const columns = wide[0].map((_, j) => doubled(wide.map((row) => row[j])));
  return columns[0].map((_, i) => columns.map((column) => column[i]));
}

/**
 * Cloth that hangs from a hook, worked out once: a grid of particles falls under gravity, held together by its threads,
 * and comes to rest in natural folds against the door.
 */
function drape({ columns, rows, start, pinned, seed }: Drape) {
  const next = random(seed);
  const count = columns * rows;
  const position = new Float32Array(count * 3);
  const previous = new Float32Array(count * 3);
  const fixed = new Uint8Array(count);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const k = r * columns + c;
      const point = start(c, r);
      point.z += (next() - 0.5) * 0.004;
      position.set([point.x, point.y, point.z], k * 3);
      fixed[k] = pinned(c, r) ? 1 : 0;
    }
  }
  previous.set(position);
  const links: [number, number, number, number][] = [];
  const link = (a: number, b: number, stiffness: number) => {
    const rest = Math.hypot(position[a * 3] - position[b * 3], position[a * 3 + 1] - position[b * 3 + 1], position[a * 3 + 2] - position[b * 3 + 2]);
    links.push([a, b, rest, stiffness]);
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const k = r * columns + c;
      if (c + 1 < columns) link(k, k + 1, 1);
      if (r + 1 < rows) link(k, k + columns, 1);
      if (c + 1 < columns && r + 1 < rows) link(k, k + columns + 1, 0.7);
      if (c > 0 && r + 1 < rows) link(k, k + columns - 1, 0.7);
      if (c + 2 < columns) link(k, k + 2, 0.25);
      if (r + 2 < rows) link(k, k + columns * 2, 0.25);
    }
  }
  const step = 1 / 90;
  const fall = 9.8 * step * step;
  for (let s = 0; s < 220; s++) {
    for (let k = 0; k < count; k++) {
      if (fixed[k]) continue;
      for (let axis = 0; axis < 3; axis++) {
        const i = k * 3 + axis;
        const velocity = (position[i] - previous[i]) * 0.975;
        previous[i] = position[i];
        position[i] += velocity - (axis === 1 ? fall : 0);
      }
    }
    for (let pass = 0; pass < 6; pass++) {
      for (const [a, b, rest, stiffness] of links) {
        const [fa, fb] = [fixed[a], fixed[b]];
        if (fa && fb) continue;
        const dx = position[b * 3] - position[a * 3];
        const dy = position[b * 3 + 1] - position[a * 3 + 1];
        const dz = position[b * 3 + 2] - position[a * 3 + 2];
        const length = Math.hypot(dx, dy, dz) || 1e-6;
        const pull = ((length - rest) / length) * stiffness;
        const [wa, wb] = fa ? [0, 1] : fb ? [1, 0] : [0.5, 0.5];
        position[a * 3] += dx * pull * wa;
        position[a * 3 + 1] += dy * pull * wa;
        position[a * 3 + 2] += dz * pull * wa;
        position[b * 3] -= dx * pull * wb;
        position[b * 3 + 1] -= dy * pull * wb;
        position[b * 3 + 2] -= dz * pull * wb;
      }
      // The door is behind: cloth rests against it, never through it.
      for (let k = 0; k < count; k++) if (position[k * 3 + 2] < WALL + 0.006) position[k * 3 + 2] = WALL + 0.006;
    }
  }
  const grid = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, c) => new Vector3().fromArray(position, (r * columns + c) * 3)));
  return surface(refine(refine(grid)));
}

/** The white ghutra, folded and hung on its hook by the middle of its edge, falling in soft folds. */
function ghutra(): Layer[] {
  const [columns, rows, size] = [25, 25, 1];
  const cell = size / (columns - 1);
  return [
    {
      finish: 'cotton',
      geometry: drape({
        columns,
        rows,
        start: (c, r) => new Vector3((c - (columns - 1) / 2) * cell, -r * cell + 0.004, 0.012),
        pinned: (c, r) => r === 0 && Math.abs(c - (columns - 1) / 2) <= 1,
        seed: 7,
      }),
    },
  ];
}

/** The black hijab, laid over its hook so both halves hang, one against the door and one in front. */
function hijab(): Layer[] {
  const [columns, rows, width, length] = [19, 37, 0.68, 1.5];
  const cell = length / (rows - 1);
  const middle = (rows - 1) / 2;
  const across = width / (columns - 1);
  return [
    {
      finish: 'hijab',
      geometry: drape({
        columns,
        rows,
        start: (c, r) => {
          const down = Math.abs(r - middle) * cell;
          return new Vector3((c - (columns - 1) / 2) * across, 0.006 - down, r < middle ? WALL + 0.02 : 0.016 + down * 0.02);
        },
        pinned: (c, r) => r === middle && Math.abs(c - (columns - 1) / 2) <= 1,
        seed: 11,
      }),
    },
  ];
}

/** A cord of two strands twisted round each other, along a path. */
function twistedCord(path: Vector3[], radius: number, twists: number) {
  return join(
    [0, Math.PI].map((phase) => {
      const strand = path.map((point, i) => {
        const t = i / (path.length - 1);
        const tangent = new Vector3().subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize();
        const side = new Vector3().crossVectors(tangent, Z).normalize();
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        const lift = new Vector3().crossVectors(side, tangent).normalize();
        const turn = t * twists * Math.PI * 2 + phase;
        return point.clone().addScaledVector(side, Math.cos(turn) * radius * 0.95).addScaledVector(lift, Math.sin(turn) * radius * 0.95);
      });
      return wire(strand, radius, 10);
    }),
  );
}

/** A tassel: a bundle of threads under a round head, its top at the origin. */
function tassel(length: number, spread: number, threads: number, seed: number) {
  const next = random(seed);
  return join([
    placed(new CylinderGeometry(spread * 0.75, spread, length * 0.2, 14), [0, -length * 0.1, 0]),
    ...Array.from({ length: threads }, () => {
      const [angle, reach] = [next() * Math.PI * 2, Math.sqrt(next()) * spread * 0.9];
      const thread = length * (0.82 + next() * 0.18);
      return placed(new CylinderGeometry(0.0014, 0.0016, thread, 5), [Math.cos(angle) * reach, -length * 0.15 - thread / 2, Math.sin(angle) * reach], [0, 0, (next() - 0.5) * 0.08]);
    }),
  ]);
}

/** The small pieces are drawn a little larger than life, so they still read in the giant locker. */
const SMALL = 1.35;
const scaled = (geometries: BufferGeometry[]) => join(geometries).scale(SMALL, SMALL, SMALL);

/** The black agal: two twisted rings, one just behind the other, hanging from the hook, with its two tasselled cords. */
function agal(): Layer[] {
  const radius = 0.1;
  const loop = (shift: Vector3, tilt: number) =>
    twistedCord(
      Array.from({ length: 121 }, (_, i) => {
        const angle = (i / 120) * Math.PI * 2 + Math.PI / 2;
        return new Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.96 - radius, 0).applyAxisAngle(Z, tilt).add(shift);
      }),
      0.0068,
      34,
    );
  const cords = ([-1, 1] as const).map((side) => along([new Vector3(side * 0.018, -radius * 1.96, WALL + 0.028), new Vector3(side * 0.024, -radius * 2.3, WALL + 0.03), new Vector3(side * 0.03, -radius * 2.85, WALL + 0.03)], 20));
  return [
    {
      finish: 'cord',
      geometry: scaled([
        loop(new Vector3(0, -0.006, 0.006), 0),
        loop(new Vector3(0.006, -0.02, WALL + 0.035), 0.06),
        ...cords.map((cord) => wire(cord, 0.0035, 8)),
        ...cords.map((cord, i) => tassel(0.07, 0.012, 26, 30 + i).translate(cord[cord.length - 1].x, cord[cord.length - 1].y, cord[cord.length - 1].z)),
      ]),
    },
  ];
}

/** The black mortarboard, hung by its cap on the hook with its board tipped towards you, and its gold tassel. */
function cap(): Layer[] {
  const skull = new LatheGeometry(
    [
      new Vector2(0.088, 0),
      new Vector2(0.096, 0.012),
      new Vector2(0.1, 0.045),
      new Vector2(0.094, 0.078),
      new Vector2(0.075, 0.094),
      new Vector2(0.001, 0.1),
    ],
    40,
  );
  const board = new RoundedBoxGeometry(0.25, 0.012, 0.25, 2, 0.004).translate(0, 0.104, 0);
  const button = new CylinderGeometry(0.012, 0.013, 0.008, 16).translate(0, 0.114, 0);
  const cord = along([new Vector3(0, 0.117, 0), new Vector3(0.07, 0.115, 0.03), new Vector3(0.112, 0.112, 0.06), new Vector3(0.125, 0.1, 0.066), new Vector3(0.127, 0.07, 0.066)], 24);
  const hang = tassel(0.12, 0.013, 40, 5).translate(0.127, 0.068, 0.066);
  // Tip it so the board faces you, and hang it by the back of its cap.
  const pose = (geometry: BufferGeometry) => geometry.rotateX(0.95).translate(0, -0.1, 0.03).scale(SMALL, SMALL, SMALL);
  return [
    { finish: 'gown', geometry: pose(join([skull, board])) },
    { finish: 'tassel', geometry: pose(join([button, wire(cord, 0.0022, 8), hang])) },
  ];
}

/** Every layer of a piece, in place round its origin. */
export function garment(id: Piece): Layer[] {
  switch (id) {
    case 'bisht':
      return bisht();
    case 'gown':
      return gown();
    case 'abaya':
      return abaya();
    case 'thobe':
      return thobe();
    case 'stole':
      return stole();
    case 'ghutra':
      return ghutra();
    case 'hijab':
      return hijab();
    case 'agal':
      return agal();
    case 'cap':
      return cap();
  }
}

/** Where a piece's name tag hangs from, and where the tag itself hangs, in the piece's own space. */
export function tagOf(id: Piece): { tie: Vector3; tag: Vector3 } {
  // On the door, each tag hangs from a brass pin under its piece, flat against the door, where nothing covers it.
  const onDoor = (y: number) => ({ tie: new Vector3(0, y + 0.075, WALL + 0.006), tag: new Vector3(0, y, WALL + 0.012) });
  switch (id) {
    case 'ghutra':
      return onDoor(-1.13);
    case 'hijab':
      return onDoor(-0.98);
    case 'agal':
      return onDoor(-0.66);
    case 'cap':
      return onDoor(-0.46);
    default:
      // From the near tip of the hanger, in front of the sleeve, clear of the neckline.
      return { tie: new Vector3(-0.19, SHOULDERS - 0.04, 0.05), tag: new Vector3(-0.19, SHOULDERS - 0.2, 0.2) };
  }
}
