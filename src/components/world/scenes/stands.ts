import { BufferAttribute, BufferGeometry, Color, CylinderGeometry } from 'three';
import { mToWorld, SE_TUNNEL, STADIUM_GATES, STADIUM_M, SW_TUNNEL } from '@/lib/routes';
import { box, BRAND, COLORS, mix, model, type Part } from '../kit';
import { STADIUM, type Point } from '../layout';
import { seededRandom } from '../paths';

const SAMPLES = 128;
const STEPS = 8;
const FRONT = STADIUM.inner + 2.5;
const STEP_DEPTH = (STADIUM.outer - FRONT) / STEPS;
const STEP_HEIGHT = 0.68;
const FRONT_WALL_H = 0.72;

const SEAT_ROW = mix(COLORS.stands, COLORS.deep, 0.35);
const STONE = mix(BRAND.beige, BRAND.sand, 0.12);
const STONE_DARK = mix(BRAND.beige, BRAND.sand, 0.55);
const GLASS = mix(BRAND.turquoise, BRAND.black, 0.5);

interface Opening {
  point: Point;
  halfWidth: number;
  fullDepth: boolean;
}

/** Real openings in the KFUPM Stadium stands: wide SE & SW driveway tunnels, plus pedestrian gate notches. */
const openings: Opening[] = [
  { point: mToWorld(SE_TUNNEL.outer), halfWidth: 3.1, fullDepth: true },
  { point: mToWorld(SW_TUNNEL.outer), halfWidth: 3.1, fullDepth: true },
  { point: mToWorld(STADIUM_GATES[0].at), halfWidth: 1.55, fullDepth: false },
  { point: mToWorld(STADIUM_GATES[1].at), halfWidth: 1.55, fullDepth: false },
  { point: mToWorld(STADIUM_GATES[3].at), halfWidth: 1.85, fullDepth: false },
];

/** A point on the stadium's oval at a radius. `t` goes once around clockwise from the middle of the north side. */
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

function openingAt(t: number): Opening | null {
  const [x, z] = ovalPoint(t, STADIUM.outer);
  for (const opening of openings) {
    if (Math.hypot(x - opening.point[0], z - opening.point[1]) < opening.halfWidth) return opening;
  }
  return null;
}

const isFullGap = (t: number) => openingAt(t)?.fullDepth === true;
const isAnyOpening = (t: number) => openingAt(t) !== null;

/** Radial concrete staircase aisles dividing the seating bowl into distinct real-life blocks. */
const isStairAisle = (t: number) => {
  const blocks = 24;
  const frac = (t * blocks) % 1;
  return frac < 0.08;
};

/**
 * Vertex-coloured stepped bowl for Building 36 (KFUPM Stadium), single draw call.
 * Note on winding: `t` runs clockwise seen from +y, so:
 * - Tread (+y normal):        near@t0 → near@t1 → far@t1 → far@t0
 * - Riser (inward normal):    low@t0  → low@t1  → high@t1 → high@t0
 * - Outer wall (outward):     low@t0  → high@t0 → high@t1 → low@t1
 */
export function buildStands() {
  const positions: number[] = [];
  const colors: number[] = [];

  const seatEven = new Color(COLORS.stands);
  const seatOdd = new Color(SEAT_ROW);
  const riserColor = new Color(COLORS.deep);
  const stairColor = new Color(STONE);
  const frontWallColor = new Color(STONE_DARK);
  const outerStone = new Color(STONE);
  const copingColor = new Color(COLORS.deep);

  const quad = (a: number[], b: number[], c: number[], d: number[], col: Color) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) colors.push(col.r, col.g, col.b);
  };

  for (let i = 0; i < SAMPLES; i++) {
    const t0 = i / SAMPLES;
    const t1 = (i + 1) / SAMPLES;
    const mid = (t0 + t1) / 2;
    const opening = openingAt(mid);
    if (opening?.fullDepth) continue;

    const stair = isStairAisle(mid);
    const corner = (t: number, radius: number, y: number) => {
      const [x, z] = ovalPoint(t, radius);
      return [x, y, z];
    };

    // Front retaining wall facing inward toward the track.
    quad(corner(t0, FRONT, 0), corner(t1, FRONT, 0), corner(t1, FRONT, FRONT_WALL_H), corner(t0, FRONT, FRONT_WALL_H), frontWallColor);

    const startStep = opening ? 3 : 0;
    if (opening) {
      quad(
        corner(t0, FRONT, FRONT_WALL_H),
        corner(t1, FRONT, FRONT_WALL_H),
        corner(t1, FRONT + startStep * STEP_DEPTH, FRONT_WALL_H),
        corner(t0, FRONT + startStep * STEP_DEPTH, FRONT_WALL_H),
        copingColor,
      );
    }

    for (let step = startStep; step < STEPS; step++) {
      const near = FRONT + step * STEP_DEPTH;
      const far = near + STEP_DEPTH;
      const low = FRONT_WALL_H + step * STEP_HEIGHT;
      const high = low + STEP_HEIGHT;
      const treadColor = stair ? stairColor : step % 2 === 0 ? seatEven : seatOdd;
      const stepRiser = stair ? frontWallColor : riserColor;
      // Riser (facing inward)
      quad(corner(t0, near, low), corner(t1, near, low), corner(t1, near, high), corner(t0, near, high), stepRiser);
      // Tread (facing up +y)
      quad(corner(t0, near, high), corner(t1, near, high), corner(t1, far, high), corner(t0, far, high), treadColor);
    }

    const top = FRONT_WALL_H + STEPS * STEP_HEIGHT;
    const rim = STADIUM.outer + 0.65;
    // Upper walkway coping (facing up +y)
    quad(corner(t0, STADIUM.outer, top), corner(t1, STADIUM.outer, top), corner(t1, rim, top), corner(t0, rim, top), copingColor);
    // Warm sandstone outer facade wall (facing outward)
    quad(corner(t0, rim, 0), corner(t0, rim, top), corner(t1, rim, top), corner(t1, rim, 0), outerStone);

    // Solid side end-caps bordering the SE & SW driveway tunnels.
    if (isFullGap(t0 - 0.5 / SAMPLES)) {
      quad(corner(t0, FRONT, 0), corner(t0, FRONT, FRONT_WALL_H), corner(t0, rim, top), corner(t0, rim, 0), outerStone);
    }
    if (isFullGap(t1 + 0.5 / SAMPLES)) {
      quad(corner(t1, FRONT, 0), corner(t1, rim, 0), corner(t1, rim, top), corner(t1, FRONT, FRONT_WALL_H), outerStone);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.computeVertexNormals();
  return geometry;
}

const STAND_TOP = FRONT_WALL_H + STEPS * STEP_HEIGHT;

/**
 * Iconic real-life superstructures of KFUPM Stadium (Building 36), merged into ONE draw call:
 * 1. North Main Grandstand ("The Stadium"): recessed VIP gallery, cantilevered upper tier & press pavilion
 * 2. West Building 36 Sports Complex hugging the west curve behind the stage
 * 3. Two south outer concourse gatehouse booths
 * 4. Four corner floodlight towers (NW, NE, SW, SE) matching Google Maps & review photos
 */
export function buildStadiumArchitecture() {
  const parts: Part[] = [];

  // 1. North Main Grandstand (central north straightaway)
  const northW = 26;
  const baseZ = -(STADIUM.outer + 2.2);
  parts.push({ shape: box(northW, 3.2, 4.4, 0.08), color: STONE, position: [0, STAND_TOP + 1.2, baseZ - 1.2] });
  parts.push({ shape: box(northW - 1.2, 2.2, 0.25, 0), color: GLASS, position: [0, STAND_TOP + 1.1, baseZ + 1.0] });
  for (let i = -5; i <= 5; i++) {
    parts.push({ shape: box(0.42, 2.5, 0.6, 0.04), color: STONE_DARK, position: [i * 2.35, STAND_TOP + 1.25, baseZ + 1.15] });
  }
  for (let tier = 0; tier < 4; tier++) {
    parts.push({
      shape: box(northW + 0.8, 0.62, 1.05, 0.04),
      color: tier % 2 === 0 ? COLORS.stands : SEAT_ROW,
      position: [0, STAND_TOP + 2.85 + tier * 0.56, baseZ + 0.7 - tier * 0.92],
    });
  }
  parts.push({ shape: box(northW + 1.2, 1.35, 0.55, 0.05), color: STONE, position: [0, STAND_TOP + 5.55, baseZ - 2.6] });
  parts.push({ shape: box(10.5, 2.0, 2.2, 0.08), color: STONE, position: [0, STAND_TOP + 6.1, baseZ - 2.1] });
  parts.push({ shape: box(8.8, 1.0, 0.15, 0), color: GLASS, position: [0, STAND_TOP + 6.2, baseZ - 0.96] });
  parts.push({ shape: box(11.1, 0.26, 2.6, 0.04), color: COLORS.deep, position: [0, STAND_TOP + 7.2, baseZ - 2.0] });

  // 2. Building 36 West Sports Complex / Gymnasium curving behind the stage
  const westBlocks: [x: number, z: number, w: number, h: number, d: number, ry: number][] = [
    [-STADIUM.straight - STADIUM.outer - 2.5, -2.5, 4.4, 5.4, 15.5, 0],
    [-STADIUM.straight - STADIUM.outer + 0.4, -12.8, 4.0, 4.8, 9.0, 0.36],
    [-STADIUM.straight - STADIUM.outer + 1.2, 9.2, 4.0, 4.8, 8.5, -0.34],
  ];
  for (const [x, z, w, h, d, ry] of westBlocks) {
    parts.push({ shape: box(w, h, d, 0.1), color: STONE, position: [x, h / 2, z], rotation: [0, ry, 0] });
    parts.push({ shape: box(w + 0.25, 0.35, d + 0.25, 0.05), color: STONE_DARK, position: [x, h + 0.15, z], rotation: [0, ry, 0] });
  }

  // 3. Two South outer concourse booths
  for (const bx of [-6.5, 9.5]) {
    parts.push({ shape: box(5.4, 2.6, 2.4, 0.08), color: STONE, position: [bx, 1.3, STADIUM.outer + 2.0] });
    parts.push({ shape: box(5.7, 0.24, 2.7, 0.04), color: COLORS.deep, position: [bx, 2.7, STADIUM.outer + 2.0] });
  }

  // 4. Four iconic diagonal floodlight towers (NW, NE, SW, SE)
  const towerPositions: [x: number, z: number, yaw: number][] = [
    [-25, -28.5, Math.atan2(25, 28.5)],
    [25, -28.5, Math.atan2(-25, 28.5)],
    [-26, 28.5, Math.atan2(26, -28.5)],
    [24, 29.0, Math.atan2(-24, -29.0)],
  ];
  for (const [tx, tz, yaw] of towerPositions) {
    parts.push({ shape: box(1.8, 1.8, 1.8, 0.08), color: STONE_DARK, position: [tx, 0.9, tz], rotation: [0, yaw, 0] });
    parts.push({ shape: new CylinderGeometry(0.24, 0.44, 15.5, 8), color: COLORS.gray, position: [tx, 9.2, tz] });
    parts.push({ shape: box(3.4, 1.7, 0.45, 0.06), color: COLORS.deep, position: [tx, 17.2, tz], rotation: [0.35, yaw, 0] });
  }

  return model(parts);
}

/** Coordinates for the glowing lamp faces on top of the 4 floodlight towers. */
export const FLOODLIGHT_HEADS: [x: number, y: number, z: number, yaw: number][] = [
  [-25, 17.15, -28.5, Math.atan2(25, 28.5)],
  [25, 17.15, -28.5, Math.atan2(-25, 28.5)],
  [-26, 17.15, 28.5, Math.atan2(26, -28.5)],
  [24, 17.15, 29.0, Math.atan2(-24, -29.0)],
];

/** Crisp field markings (pitch outline, halfway line, center circle, penalty boxes) merged into 1 draw call. */
export function buildPitchMarkings() {
  const parts: Part[] = [];
  const hx = 18.8;
  const hz = 12.1;
  const w = 0.14;
  const h = 0.02;
  const c = COLORS.white;

  parts.push({ shape: box(hx * 2, h, w, 0), color: c, position: [0, 0, -hz] });
  parts.push({ shape: box(hx * 2, h, w, 0), color: c, position: [0, 0, hz] });
  parts.push({ shape: box(w, h, hz * 2, 0), color: c, position: [-hx, 0, 0] });
  parts.push({ shape: box(w, h, hz * 2, 0), color: c, position: [hx, 0, 0] });
  parts.push({ shape: box(w, h, hz * 2, 0), color: c, position: [0, 0, 0] });

  const r = 3.3;
  const segs = 24;
  for (let i = 0; i < segs; i++) {
    const a = ((i + 0.5) / segs) * Math.PI * 2;
    const len = (2 * Math.PI * r) / segs + 0.04;
    parts.push({ shape: box(len, h, w, 0), color: c, position: [Math.cos(a) * r, 0, Math.sin(a) * r], rotation: [0, -a + Math.PI / 2, 0] });
  }
  for (const side of [-1, 1]) {
    const boxDepth = 5.9;
    const boxHalfW = 7.2;
    parts.push({ shape: box(w, h, boxHalfW * 2, 0), color: c, position: [side * (hx - boxDepth), 0, 0] });
    parts.push({ shape: box(boxDepth, h, w, 0), color: c, position: [side * (hx - boxDepth / 2), 0, -boxHalfW] });
    parts.push({ shape: box(boxDepth, h, w, 0), color: c, position: [side * (hx - boxDepth / 2), 0, boxHalfW] });
  }

  return model(parts);
}

/** Places for guests on the main bowl stands and the elevated North Grandstand. */
export function guestPlaces() {
  const places: { x: number; y: number; z: number }[] = [];
  const random = seededRandom(7);
  for (let step = 0; step < STEPS; step++) {
    const radius = FRONT + (step + 0.5) * STEP_DEPTH;
    const perRow = 190 + step * 10;
    for (let i = 0; i < perRow; i++) {
      const t = (i + random() * 0.45) / perRow;
      const [x, z] = ovalPoint(t, radius);
      const behindStage = x < -STADIUM.straight - 8;
      if (behindStage || isStairAisle(t) || isAnyOpening(t) || random() < 0.22) continue;
      places.push({ x, y: FRONT_WALL_H + (step + 1) * STEP_HEIGHT, z });
    }
  }
  const baseZ = -(STADIUM.outer + 2.2);
  for (let tier = 0; tier < 4; tier++) {
    const y = STAND_TOP + 3.16 + tier * 0.56;
    const z = baseZ + 0.7 - tier * 0.92;
    for (let i = 0; i < 42; i++) {
      if (random() < 0.2) continue;
      const x = -12.4 + (i / 41) * 24.8;
      places.push({ x, y, z });
    }
  }
  return places;
}

export const STADIUM_STAND_TOP = STAND_TOP;
export const STADIUM_NORTH_Z = -(STADIUM_M.standsOuter * 0.36);
