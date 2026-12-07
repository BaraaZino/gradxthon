import { meta } from './data';
import { MEN_CROSS_AISLE_X, STAGE_METRES, seatOf, seatingPlan, type Seat } from './seating';
import type { Gender, Profile } from './types';

/** 2D ground point [x, z] in stadium metres (x grows east, z grows south; stage is west). */
export type MetrePoint = [x: number, z: number];

/** World units per metre inside the stadium (matches layout.ts STADIUM_SCALE). */
export const SCALE = 0.36;

/** Stadium oval geometry in metres, matching Google Maps (Building 36) and seating chart V5. */
export const STADIUM_M = {
  straight: 13 / SCALE, // 36.11 m
  trackInner: 15.2 / SCALE, // 42.22 m
  trackOuter: 19.5 / SCALE, // 54.17 m
  standsInner: 22.5 / SCALE, // 62.50 m
  standsOuter: 31 / SCALE, // 86.11 m
};

/** Procession loop rectangle around the field seats, in stadium metres. */
export const PROCESSION_M = {
  west: -47.2,
  east: 65.3,
  north: -41.7,
  south: 41.7,
  corner: 11.1,
};

/** Procession gate (بوابة المسيرة) on the north straightaway, and student entrance arch on the east straightaway. */
export const PROCESSION_GATE_M: MetrePoint = [16, PROCESSION_M.north];
export const STUDENT_ARCH_M: MetrePoint = [PROCESSION_M.east, 0];
export const PROCESSION_START_M: MetrePoint = [PROCESSION_M.east, 18];

const DEG = Math.PI / 180;

/** A point on the stadium's east or west curved end at `degrees` turning south from due east/west. */
export function ovalEdgeM(end: 'east' | 'west', degrees: number, radius = STADIUM_M.standsOuter): MetrePoint {
  const side = end === 'east' ? 1 : -1;
  return [side * (STADIUM_M.straight + radius * Math.cos(degrees * DEG)), radius * Math.sin(degrees * DEG)];
}

/**
 * Real-life openings in KFUPM Stadium (Building 36), reconciled across Google Maps satellite imagery,
 * seating chart V5, and the stadium gates map:
 * - SE tunnel (+24° E): wide driveway gap ("PRINCE'S ENTRANCE + STUDENT ENTRANCE"). It is East Gate (3) on the way in
 *   and the women's exit on the way out
 * - SW tunnel (+30° W): wide driveway gap ("مسار خروج الطلاب" / Male Exit)
 * - Gates 1 (NW), 2 (NE) and 4 (S)
 */
export const SE_TUNNEL = {
  end: 'east' as const,
  deg: 24,
  inner: ovalEdgeM('east', 24, STADIUM_M.standsInner - 6),
  mid: ovalEdgeM('east', 24, (STADIUM_M.standsInner + STADIUM_M.standsOuter) / 2),
  outer: ovalEdgeM('east', 24, STADIUM_M.standsOuter),
  outside: ovalEdgeM('east', 24, STADIUM_M.standsOuter + 18),
};

export const SW_TUNNEL = {
  end: 'west' as const,
  deg: 30,
  inner: ovalEdgeM('west', 30, STADIUM_M.standsInner - 6),
  mid: ovalEdgeM('west', 30, (STADIUM_M.standsInner + STADIUM_M.standsOuter) / 2),
  outer: ovalEdgeM('west', 30, STADIUM_M.standsOuter),
  outside: ovalEdgeM('west', 30, STADIUM_M.standsOuter + 24),
};

export interface GateSpec {
  id: number;
  name: string;
  role: string;
  at: MetrePoint;
  outer: MetrePoint;
  facing: number;
  isGraduates: boolean;
}

const gateName = (id: number, fallback: string) => meta.stadium_gates?.find((g) => g.id === id)?.name ?? fallback;

/** All four stadium gates, positioned from Google Maps and the official gates map. */
export const STADIUM_GATES: GateSpec[] = [
  {
    id: 1,
    name: gateName(1, 'البوابة الغربية'),
    role: 'الضيوف العوائل',
    at: ovalEdgeM('west', -46, STADIUM_M.standsOuter),
    outer: ovalEdgeM('west', -46, STADIUM_M.standsOuter + 10),
    facing: Math.atan2(-Math.cos(-46 * DEG), Math.sin(-46 * DEG)),
    isGraduates: false,
  },
  {
    id: 2,
    name: gateName(2, 'البوابة الشمالية'),
    role: 'الضيوف الأفراد',
    at: ovalEdgeM('east', -46, STADIUM_M.standsOuter),
    outer: ovalEdgeM('east', -46, STADIUM_M.standsOuter + 10),
    facing: Math.atan2(Math.cos(-46 * DEG), Math.sin(-46 * DEG)),
    isGraduates: false,
  },
  {
    id: 3,
    name: gateName(3, 'البوابة الشرقية'),
    role: 'الخريجون والخريجات',
    // The sign stands at the opening itself. The gates map draws it further south, where the wall is solid.
    at: SE_TUNNEL.outer,
    outer: SE_TUNNEL.outside,
    facing: Math.atan2(Math.cos(SE_TUNNEL.deg * DEG), Math.sin(SE_TUNNEL.deg * DEG)),
    isGraduates: true,
  },
  {
    id: 4,
    name: gateName(4, 'البوابة الجنوبية'),
    role: 'ذوو الإعاقة',
    at: [-24, STADIUM_M.standsOuter],
    outer: [-24, STADIUM_M.standsOuter + 12],
    facing: 0,
    isGraduates: false,
  },
];

export const STADIUM_EXITS: Record<Gender, { name: string; inner: MetrePoint; outer: MetrePoint; outside: MetrePoint }> = {
  ذكر: {
    name: meta.stadium_exits?.[0] ?? 'مخرج الخريجين',
    inner: SW_TUNNEL.inner,
    outer: SW_TUNNEL.outer,
    outside: SW_TUNNEL.outside,
  },
  أنثى: {
    name: meta.stadium_exits?.[1] ?? 'مخرج الخريجات',
    inner: SE_TUNNEL.inner,
    outer: SE_TUNNEL.outer,
    outside: [SE_TUNNEL.outside[0] + 10, SE_TUNNEL.outside[1] - 4],
  },
};

/** Immediate campus landmarks around Building 36, in stadium-local metres (from Google Maps & gates map). */
export const SURROUNDINGS_M = {
  parking60: { x: -24, z: 120, width: 88, depth: 28, rotationY: -0.05, label: 'موقف 60' },
  parking54: { x: 158, z: 18, width: 26, depth: 28, rotationY: 0.28, label: 'موقف 54' },
  parking59: { x: -146, z: -70, width: 34, depth: 46, rotationY: 0.14, label: 'موقف 59' },
  /** Schools Rd running along the south & east sides between the stadium and the parking lots. */
  schoolsRoad: [
    [-125, 114],
    [-60, 100],
    [15, 97],
    [72, 92],
    [110, 74],
    [129, 36],
    [134, -22],
    [118, -76],
  ] as MetrePoint[],
  /** Stadium Access Rd looping behind the west/SW side from Male Exit toward Parking 59 and north. */
  westRoad: [
    [-60, 100],
    [-112, 82],
    [-136, 44],
    [-140, -10],
    [-122, -68],
    [-70, -100],
    [40, -102],
    [118, -76],
  ] as MetrePoint[],
};

export const mToWorld = ([x, z]: MetrePoint): [number, number] => [x * SCALE, z * SCALE];

function arcM(cx: number, cz: number, r: number, startAngle: number, endAngle: number, steps = 6): MetrePoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = startAngle + ((endAngle - startAngle) * i) / steps;
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  });
}

/** Standard counter-clockwise procession loop on the track, starting and ending at the SE corner. */
export function processionLoopMetres(): MetrePoint[] {
  const { west: W, east: E, north: N, south: S, corner: R } = PROCESSION_M;
  return [
    PROCESSION_START_M,
    [E, N + R],
    ...arcM(E - R, N + R, R, 0, -Math.PI / 2).slice(1),
    [PROCESSION_GATE_M[0] + 4, N],
    [PROCESSION_GATE_M[0] - 4, N],
    [W + R, N],
    ...arcM(W + R, N + R, R, -Math.PI / 2, -Math.PI).slice(1),
    [W, -12],
    [W, 0],
    [W, 12],
    [W, S - R],
    ...arcM(W + R, S - R, R, Math.PI, Math.PI / 2).slice(1),
    [E - R, S],
    ...arcM(E - R, S - R, R, Math.PI / 2, 0).slice(1),
    PROCESSION_START_M,
  ];
}

/** Station 8: from the buses, across the road and straight through East Gate (3) to the start of the procession. */
export function gateArrivalMetres(): MetrePoint[] {
  const gate3 = STADIUM_GATES[2];
  return [
    [gate3.outer[0] + 2, gate3.outer[1] + 30],
    gate3.outer,
    gate3.at,
    SE_TUNNEL.mid,
    SE_TUNNEL.inner,
    PROCESSION_START_M,
    [PROCESSION_M.east, 6],
  ];
}

/**
 * Station 9: Complete walk from East Gate (3) → Procession Start → real east collector lane
 * → exact horizontal aisle beside the graduate's row → the graduate's seat.
 */
export function gateToSeatMetres(profile: Profile | null): MetrePoint[] {
  const base: MetrePoint[] = [STADIUM_GATES[2].at, SE_TUNNEL.inner, PROCESSION_START_M];
  if (!profile) {
    return [...base, [seatingPlan.eastLaneMenX, 18], [seatingPlan.eastLaneMenX, 0]];
  }
  const seat = seatOf(profile);
  if (!seat) return base;
  const laneX = eastLaneX(profile.gender);
  return [...base, [laneX, PROCESSION_START_M[1]], [laneX, seat.aisleZ], [seat.x + 0.5, seat.aisleZ], [seat.x, seat.z]];
}

/** Off the procession route, up the north half of the front steps, and to the spot where the certificate is handed over. */
export const STAGE_STEPS_UP_M: MetrePoint[] = [[PROCESSION_M.west, -6], [PROCESSION_M.west, -2.8], [-54.6, -2.8], STAGE_METRES.certificatePoint];
/** Down the south half of the steps and back onto the route. */
export const STAGE_STEPS_DOWN_M: MetrePoint[] = STAGE_STEPS_UP_M.map(([x, z]): MetrePoint => [x, -z]).reverse();

const eastLaneX = (gender: Gender) => (gender === 'أنثى' ? seatingPlan.eastLaneWomenX : seatingPlan.eastLaneMenX);

/** The end of the walk back from the stage: off the south side of the route, up the east lane and along the aisle beside the row. */
export function southSideToSeatMetres(gender: Gender, seat: Seat): MetrePoint[] {
  const laneX = eastLaneX(gender);
  return [
    [Math.min(laneX, PROCESSION_M.east - PROCESSION_M.corner) - 3, PROCESSION_M.south],
    [laneX, PROCESSION_M.south],
    [laneX, seat.aisleZ],
    [seat.x + 0.5, seat.aisleZ],
    [seat.x, seat.z],
  ];
}

/**
 * Station 10: Procession walk from the graduate's seat → Procession Start → counter-clockwise north
 * through بوابة المسيرة → onto the stage for the certificate → east along south track → back to seat.
 */
export function processionToStageAndBackMetres(profile: Profile | null): { points: MetrePoint[]; stageIndex: number } {
  const { west: W, east: E, north: N, south: S, corner: R } = PROCESSION_M;
  const seat = profile ? seatOf(profile) : null;
  const gender = profile?.gender ?? 'ذكر';
  const laneX = eastLaneX(gender);

  const leaveSeat: MetrePoint[] = seat
    ? [
        [seat.x, seat.z],
        [seat.x + 0.5, seat.aisleZ],
        [laneX, seat.aisleZ],
        [laneX, PROCESSION_START_M[1]],
        PROCESSION_START_M,
      ]
    : [PROCESSION_START_M];

  const toStage: MetrePoint[] = [
    ...leaveSeat,
    [E, N + R],
    ...arcM(E - R, N + R, R, 0, -Math.PI / 2).slice(1),
    [PROCESSION_GATE_M[0] + 4, N],
    [PROCESSION_GATE_M[0] - 4, N],
    [W + R, N],
    ...arcM(W + R, N + R, R, -Math.PI / 2, -Math.PI).slice(1),
    ...STAGE_STEPS_UP_M,
  ];
  const back: MetrePoint[] = [
    ...STAGE_STEPS_DOWN_M.slice(1),
    [W, S - R],
    ...arcM(W + R, S - R, R, Math.PI, Math.PI / 2).slice(1),
    ...(seat ? southSideToSeatMetres(gender, seat) : [...arcM(E - R, S - R, R, Math.PI / 2, 0), PROCESSION_START_M]),
  ];
  return { points: [...toStage, ...back], stageIndex: toStage.length - 1 };
}

/**
 * Station 11: Exit walk starting at the graduate's seat and following the exact CAD arrows:
 * - Men (مسار خروج الطلاب): row aisle → first 4 m north–south cross-aisle → south aisle → west past seats
 *   → SW curve → west past the stage → out through the SW stadium gap (مخرج الخريجين).
 * - Women (مسار خروج الطالبات): row aisle east → east collector lane → south to east track → south
 *   → out through the SE stadium gap (مخرج الخريجات).
 */
export function seatToExitMetres(gender: Gender, profile: Profile | null): MetrePoint[] {
  const { west: W, east: E, south: S, corner: R } = PROCESSION_M;
  const seat = profile && profile.gender === gender ? seatOf(profile) : null;

  if (gender === 'أنثى') {
    const start: MetrePoint[] = seat
      ? [
          [seat.x, seat.z],
          [seat.x + 0.5, seat.aisleZ],
          [seatingPlan.eastLaneWomenX, seat.aisleZ],
        ]
      : [[12, -22], [seatingPlan.eastLaneWomenX, -22]];
    return [
      ...start,
      [seatingPlan.eastLaneWomenX, 7],
      [E, 7],
      [E, 25],
      SE_TUNNEL.inner,
      SE_TUNNEL.mid,
      SE_TUNNEL.outer,
      STADIUM_EXITS.أنثى.outside,
    ];
  }

  // Men: follow CAD green arrows through the 4 m north-south cross-aisle, south aisle, SW corner, and SW gap.
  const crossX = MEN_CROSS_AISLE_X[0];
  const southAisleZ = seatingPlan.southExitAisleZ;
  const start: MetrePoint[] = seat
    ? [
        [seat.x, seat.z],
        [seat.x + 0.5, seat.aisleZ],
        [crossX, seat.aisleZ],
      ]
    : [[crossX, 12]];

  return [
    ...start,
    [crossX, southAisleZ],
    [-19, southAisleZ],
    [-26, S],
    [W + R, S],
    ...arcM(W + R, S - R, R, Math.PI / 2, Math.PI).slice(1),
    [W, 27],
    [-64, 27],
    SW_TUNNEL.inner,
    SW_TUNNEL.mid,
    SW_TUNNEL.outer,
    SW_TUNNEL.outside,
  ];
}
