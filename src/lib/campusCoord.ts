import board from '@/data/board.json';
import type { MetrePoint } from './routes';

/**
 * Conversion between `board.json` (real OpenStreetMap metres, north up) and stadium metres
 * (stage at -x, 0.36 world units per metre). Both the 3D scene and the 2D stadium map read from here.
 */
export const BOARD_TO_STADIUM = {
  /** Angle of the stadium field's long edge in board.json, north of east. */
  angleDeg: 32.5,
  /** Field centre in board.json metres. */
  centre: [440.5, -192] as MetrePoint,
};

const RAD = (BOARD_TO_STADIUM.angleDeg * Math.PI) / 180;
const COS = Math.cos(RAD);
const SIN = Math.sin(RAD);
const [CX, CZ] = BOARD_TO_STADIUM.centre;

/** Converts a point in board.json metres (x east, z south) to stadium metres (stage at -x). */
export function boardToStadium([bx, bz]: MetrePoint): MetrePoint {
  const dx = bx - CX;
  const dz = bz - CZ;
  return [dx * COS - dz * SIN, dx * SIN + dz * COS];
}

/** Inverse conversion: stadium metres back to board.json metres. */
export function stadiumToBoard([x, z]: MetrePoint): MetrePoint {
  return [CX + x * COS + z * SIN, CZ - x * SIN + z * COS];
}

function flatToStadium(flat: number[]): MetrePoint[] {
  const out: MetrePoint[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push(boardToStadium([flat[i], flat[i + 1]]));
  return out;
}

/**
 * Our stadium oval is slightly wider than the real one on OSM, so nudge road vertices gently outward
 * only where they would touch the stands, keeping the stadium and gates settled.
 */
const STADIUM_STRAIGHT_M = 13 / 0.36;
const STADIUM_CLEAR_M = 99;

function clearStadium([x, z]: MetrePoint): MetrePoint {
  const clampedX = Math.max(-STADIUM_STRAIGHT_M, Math.min(STADIUM_STRAIGHT_M, x));
  const dx = x - clampedX;
  const dist = Math.hypot(dx, z);
  if (dist >= STADIUM_CLEAR_M || dist < 1e-3) return [x, z];
  const scale = STADIUM_CLEAR_M / dist;
  return [clampedX + dx * scale, z * scale];
}

function clipPolyline(pts: MetrePoint[], minX: number, maxX: number, minZ: number, maxZ: number): MetrePoint[] {
  return pts.filter(([x, z]) => x >= minX && x <= maxX && z >= minZ && z <= maxZ);
}

/** Building 54 derived directly from its real 4-corner OSM outline in board.json. */
export interface Building54Spec {
  corners: MetrePoint[];
  centre: MetrePoint;
  frontMid: MetrePoint;
  /** Outward unit normal of the car-park-facing front facade. */
  frontNormal: MetrePoint;
  /** Unit vector along the front facade matching Building54's local +x axis. */
  frontTangent: MetrePoint;
  widthM: number;
  depthM: number;
  rotationY: number;
  /** Origin of the scaled Building54 hall (flush with the front facade). */
  hallOriginM: MetrePoint;
  /** Start point inside Building 54's recessed glass entrance doors (where graduates gather & emerge). */
  entranceInsideM: MetrePoint;
  /** Threshold right outside Building 54's front doors. */
  entranceOutsideM: MetrePoint;
}

function deriveBuilding54(): Building54Spec {
  const raw = board.buildings.find(([num]) => num === 54);
  const corners: MetrePoint[] = raw
    ? flatToStadium(raw.slice(1))
    : [
        [217.9, 131.7],
        [147.8, 165.3],
        [177.1, 225.5],
        [247.1, 191.8],
      ];
  const [c0, c1, c2, c3] = corners;
  const centre: MetrePoint = [(c0[0] + c1[0] + c2[0] + c3[0]) / 4, (c0[1] + c1[1] + c2[1] + c3[1]) / 4];
  const frontMid: MetrePoint = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2];

  // Edge c0 -> c1 runs along the car-park-facing front wall (local +x of Building54).
  const fx = c1[0] - c0[0];
  const fz = c1[1] - c0[1];
  const widthM = Math.hypot(fx, fz);
  const frontTangent: MetrePoint = [fx / widthM, fz / widthM];

  const dx = c2[0] - c1[0];
  const dz = c2[1] - c1[1];
  const depthM = Math.hypot(dx, dz);

  // Outward normal pointing into the car park (opposite the depth vector c1 -> c2).
  const frontNormal: MetrePoint = [-dx / depthM, -dz / depthM];
  const rotationY = Math.atan2(frontNormal[0], frontNormal[1]);

  // Building54.tsx is 17.25 x 10.5 world units with its entrance offset at local x = +0.75 u.
  // Scaling horizontally by width/17.25 keeps the front facade and entrance proportions unstretched,
  // while a matching rear extension fills the remaining depth to `depthM`.
  const scaleXZ = (widthM * 0.36) / 17.25;
  const hallDepthM = (10.5 * scaleXZ) / 0.36;
  const entranceOffsetM = (0.75 * scaleXZ) / 0.36;

  const hallOriginM: MetrePoint = [
    frontMid[0] - frontNormal[0] * (hallDepthM / 2),
    frontMid[1] - frontNormal[1] * (hallDepthM / 2),
  ];
  const doorBase: MetrePoint = [
    frontMid[0] + frontTangent[0] * entranceOffsetM,
    frontMid[1] + frontTangent[1] * entranceOffsetM,
  ];
  const entranceInsideM: MetrePoint = [doorBase[0] - frontNormal[0] * 6.0, doorBase[1] - frontNormal[1] * 6.0];
  const entranceOutsideM: MetrePoint = [doorBase[0] + frontNormal[0] * 3.5, doorBase[1] + frontNormal[1] * 3.5];

  return {
    corners,
    centre,
    frontMid,
    frontNormal,
    frontTangent,
    widthM,
    depthM,
    rotationY,
    hallOriginM,
    entranceInsideM,
    entranceOutsideM,
  };
}

export const BUILDING_54_M = deriveBuilding54();

export interface PrecinctBuilding {
  id: number;
  outline: MetrePoint[];
  /** Building height in metres; quiet landmark blocks stay lower than Building 54. */
  heightM: number;
  /** True for Building 60's closed conference complex between 54 and the stadium. */
  isClosedB60: boolean;
}

export type Building60Role = 'auditorium' | 'neWing' | 'canopy' | 'swColonnade' | 'sawtoothNW' | 'sawtoothSE';

export interface Building60Part {
  id: number;
  role: Building60Role;
  outline: MetrePoint[];
}

/**
 * Building 60 (King Fahd Conference Center — closed for the ceremony) local architectural grid in stadium metres:
 * - `origin`: centre of the central auditorium box
 * - `spine`: unit axis pointing north-east toward the car park & porte-cochère canopy
 * - `cross`: unit axis pointing north-west toward Schools Rd & KFUPM Stadium
 */
export const BUILDING_60_FRAME = {
  origin: [104.2, 133.2] as MetrePoint,
  spine: [0.884, -0.467] as MetrePoint,
  cross: [-0.467, -0.884] as MetrePoint,
  rotationY: Math.atan2(0.884, -0.467),
};

function classifyBuilding60(outline: MetrePoint[]): Building60Role {
  const cx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
  const cz = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length;
  const [ox, oz] = BUILDING_60_FRAME.origin;
  const [sx, sz] = BUILDING_60_FRAME.spine;
  const [tx, tz] = BUILDING_60_FRAME.cross;
  const s = (cx - ox) * sx + (cz - oz) * sz;
  const t = (cx - ox) * tx + (cz - oz) * tz;
  if (outline.length <= 5 && s > 30) return 'canopy';
  if (s > 16) return 'neWing';
  if (t > 16) return 'sawtoothNW';
  if (t < -16) return 'sawtoothSE';
  if (s < -14) return 'swColonnade';
  return 'auditorium';
}

/**
 * Real surrounding buildings extracted from board.json within sight of the station 8 walk:
 * - Closed Building 60 complex (between Schools Rd and Building 54)
 * - Small neighbouring blocks beside and behind Building 54
 */
export const NEIGHBOR_BUILDINGS_M: PrecinctBuilding[] = board.buildings.flatMap(([num, ...flat], index): PrecinctBuilding[] => {
  if (num === 54) return [];
  const outline = flatToStadium(flat);
  if (outline.length < 3) return [];
  const cx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
  const cz = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length;
  // Keep only buildings visible along the 54 -> East Gate corridor and immediate surroundings.
  if (cx < 35 || cx > 290 || cz < 20 || cz > 255) return [];
  // Building 60 sits between Schools Rd and Building 54 (roughly x: 40..155, z: 100..190).
  const isClosedB60 = cx > 45 && cx < 155 && cz > 100 && cz < 190;
  return [{ id: index, outline, heightM: isClosedB60 ? 11.5 : 8.5, isClosedB60 }];
});

/** The 6 OSM sub-footprints of Building 60 (King Fahd Conference Center), classified by architectural tier. */
export const BUILDING_60_PARTS_M: Building60Part[] = NEIGHBOR_BUILDINGS_M.filter((b) => b.isClosedB60).map((b) => ({
  id: b.id,
  role: classifyBuilding60(b.outline),
  outline: b.outline,
}));

export interface RoadLineM {
  points: MetrePoint[];
  widthM: number;
  dashed?: boolean;
}

/** Real roads around Building 36, Building 54, and the KFUPM Main Gate extracted from board.json. */
function derivePrecinctRoads() {
  const roadAt = (index: number) => {
    const entry = board.roads[index];
    return entry ? flatToStadium(entry.slice(1)) : [];
  };

  // Schools Rd northbound (R#93) & southbound (R#120), continuing just past the University Blvd junction
  const schoolsNorth = [[248, -24] as MetrePoint, ...clipPolyline(roadAt(93), -135, 225, -10, 115)].map(clearStadium);
  const schoolsSouth = [...clipPolyline(roadAt(120), -135, 225, -10, 120), [254, -15] as MetrePoint].map(clearStadium);

  // Short SW connector road from Schools Rd (board road 204), kept as a real asphalt road
  const swConnector = roadAt(204).map(clearStadium);

  // Both carriageways of University Blvd (R#4 southbound, R#121 northbound) framing the University Gate junction
  const universityBlvdSouth = clipPolyline(roadAt(4), 115, 275, -120, 115);
  const universityBlvdNorth = clipPolyline(roadAt(121), 115, 275, -125, 115);

  // Car park access lanes & slip lane by Building 54 (R#105, R#109, R#114, R#119, R#221, R#222)
  const carParkLanes: RoadLineM[] = [
    { points: roadAt(221), widthM: 7.2 },
    { points: roadAt(222), widthM: 6.8 },
    { points: roadAt(109), widthM: 6.5 },
    { points: roadAt(114), widthM: 6.5 },
    { points: clipPolyline(roadAt(105), 140, 275, 35, 195), widthM: 6.2 },
    { points: roadAt(119), widthM: 8.0 },
  ].filter(({ points }) => points.length >= 2);

  return {
    schools: schoolsNorth,
    extra: [
      { points: schoolsSouth, widthM: 8.5, dashed: true },
      { points: swConnector, widthM: 7.8, dashed: true },
      { points: universityBlvdSouth, widthM: 11.5, dashed: true },
      { points: universityBlvdNorth, widthM: 11.5, dashed: true },
      ...carParkLanes,
    ] as RoadLineM[],
  };
}

export const REAL_ROADS_M = derivePrecinctRoads();

/** KFUPM Main University Gate (بوابة الجامعة) spanning both Schools Rd carriageways NE of East Gate (3). */
export const UNIVERSITY_GATE_M = {
  center: [166.1, 32.5] as MetrePoint,
  /** Local +z faces SW along Schools Rd toward East Gate; local +x spans SE across both carriageways. */
  rotationY: Math.atan2(-0.806, 0.592),
};

/** Car park apron polygon between Building 54, University Blvd, and Schools Rd, derived from the OSM lanes. */
export const CAR_PARK_54_POLY_M: MetrePoint[] = [
  [145, 71],
  [175, 42],
  [215, 58],
  [244, 110],
  [219, 128],
  [165, 149],
  [137, 98],
];

/** Crossing over Schools Rd leading directly to East Gate (3), from board.json R#114. */
export const CROSSING_M: { from: MetrePoint; to: MetrePoint } = {
  from: [144, 73],
  to: [130, 56],
};

/**
 * Station 8 walk in stadium metres:
 * Emerges from INSIDE Building 54's front doors (where everyone gathers) → front driveway →
 * straight up the car park aisle → over the zebra crossing on Schools Rd → East Gate (3) → procession start.
 */
export const GATE_WALK_WAYPOINTS_M: MetrePoint[] = [
  BUILDING_54_M.entranceInsideM,
  BUILDING_54_M.entranceOutsideM,
  [189, 126],
  [188, 110],
  [157, 60],
  [144, 73],
  [136, 63],
  [130, 56],
];
