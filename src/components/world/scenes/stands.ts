import { BufferAttribute, BufferGeometry } from 'three';
import { EAST_GATE, EXITS, STADIUM, type Point } from '../layout';
import { seededRandom } from '../paths';

const SAMPLES = 140;
const STEPS = 8;
const FRONT = STADIUM.inner + 2.5;
const STEP_DEPTH = (STADIUM.outer - FRONT) / STEPS;
const STEP_HEIGHT = 0.62;
const OPENING_WIDTH = 2.6;

const openings: Point[] = [EAST_GATE.outer, EXITS.ذكر.outer, EXITS.أنثى.outer];

/** A point on the stadium's oval at a radius. `t` goes once around, from the middle of the north side. */
export function ovalPoint(t: number, radius: number): Point {
  const { straight } = STADIUM;
  const arc = Math.PI * 25;
  const total = straight * 4 + arc * 2;
  let d = (((t % 1) + 1) % 1) * total;
  if (d < straight) return [d, -radius];
  d -= straight;
  if (d < arc) return [straight + Math.sin((d / arc) * Math.PI) * radius, -Math.cos((d / arc) * Math.PI) * radius];
  d -= arc;
  if (d < straight * 2) return [straight - d, radius];
  d -= straight * 2;
  if (d < arc) return [-straight - Math.sin((d / arc) * Math.PI) * radius, Math.cos((d / arc) * Math.PI) * radius];
  return [-straight + d - arc, -radius];
}

const isOpening = (t: number) => {
  const [x, z] = ovalPoint(t, STADIUM.outer);
  return openings.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < OPENING_WIDTH);
};

/** The stepped stands around the field, with gaps at the gate and the two exits. */
export function buildStands() {
  const positions: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < SAMPLES; i++) {
    const t0 = i / SAMPLES;
    const t1 = (i + 1) / SAMPLES;
    if (isOpening((t0 + t1) / 2)) continue;
    const corner = (t: number, radius: number, y: number) => {
      const [x, z] = ovalPoint(t, radius);
      return [x, y, z];
    };
    for (let step = 0; step < STEPS; step++) {
      const near = FRONT + step * STEP_DEPTH;
      const low = step * STEP_HEIGHT;
      const high = low + STEP_HEIGHT;
      quad(corner(t0, near, low), corner(t0, near, high), corner(t1, near, high), corner(t1, near, low));
      quad(corner(t0, near, high), corner(t0, near + STEP_DEPTH, high), corner(t1, near + STEP_DEPTH, high), corner(t1, near, high));
    }
    const top = STEPS * STEP_HEIGHT;
    quad(corner(t0, STADIUM.outer, top), corner(t0, STADIUM.outer, 0), corner(t1, STADIUM.outer, 0), corner(t1, STADIUM.outer, top));
    for (const [t, isEdge] of [[t0, isOpening(t0 - 0.5 / SAMPLES)], [t1, isOpening(t1 + 0.5 / SAMPLES)]] as const) {
      if (isEdge) quad(corner(t, FRONT, 0), corner(t, FRONT, STEP_HEIGHT), corner(t, STADIUM.outer, top), corner(t, STADIUM.outer, 0));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Places for guests on the stands. The west end is left empty because it is behind the stage. */
export function guestPlaces() {
  const places: { x: number; y: number; z: number }[] = [];
  const random = seededRandom(7);
  for (let step = 0; step < STEPS; step++) {
    const radius = FRONT + (step + 0.5) * STEP_DEPTH;
    const perRow = 230 + step * 12;
    for (let i = 0; i < perRow; i++) {
      const t = (i + random() * 0.5) / perRow;
      const [x, z] = ovalPoint(t, radius);
      const behindStage = x < -STADIUM.straight - 8;
      const inAisle = (t * 28) % 1 < 0.12;
      if (behindStage || inAisle || isOpening(t) || random() < 0.16) continue;
      places.push({ x, y: (step + 1) * STEP_HEIGHT, z });
    }
  }
  return places;
}
