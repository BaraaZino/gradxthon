import { collegeByCode, colleges, maxSeatsPerLine, seatsPerRow, shortCollegeName } from './data';
import type { Category, College, Profile } from './types';

/**
 * Field seating and venue geometry in stadium metres (x grows east, z grows south; stage is west).
 * Derived directly from `src/data/seating.json` and measured from seating chart V5 so changing a
 * college count updates blocks, aisles, labels and walking routes with no code edits.
 */
export interface Seat {
  x: number;
  z: number;
  zone: string;
  /** Top (north) z of this chair's 4-seat strip, in metres. */
  stripZ: number;
  /** Nearest horizontal walkway z beside this chair's strip, in metres. */
  aisleZ: number;
}

export interface ZoneBox {
  zone: string;
  collegeCode: string;
  category: Category;
  count: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  stripZs: number[];
}

export interface SpecialSeat {
  x: number;
  z: number;
  rotationY: number;
}

/** One interactive seating area on the stadium field (college block, VIP, or faculty), in stadium metres. */
export interface FieldArea {
  id: string;
  name: string;
  subtitle?: string;
  color: string;
  /** Outline polygon [x, z][] in stadium metres. */
  outline: [number, number][];
  /** Centre [x, z] in stadium metres where the floating label anchors. */
  center: [number, number];
  /** Seat zone code for graduate blocks, or null for VIP / faculty. */
  zone: string | null;
}

const COLUMN_PITCH = 1.17;
const SEAT_PITCH = 0.52;
const SEATS_DEEP = 4;
const STRIP_DEPTH = (SEATS_DEEP - 1) * SEAT_PITCH + 0.48; // 2.04 m per 4-chair strip
const INTRA_GAP = 1.25; // 1.0–1.25 m aisle between strips inside one college
const COLLEGE_GAP = 2.15; // 2.0 m aisle between college bands
const INTRA_PITCH = STRIP_DEPTH + INTRA_GAP; // 3.29 m
const COLLEGE_COLUMN_GAP = 2.0; // 2.0 m between women's college columns
const FIRST_COLUMN_X = -17;
const NORTH_EDGE_Z = -30.5;

/** Men's rows are split into three sections by two 4 m north-south cross-aisles. */
const MEN_AISLES_AFTER = [20, 30];
const MEN_AISLE_WIDTH = 4.0;

/** East-west centre of the two 4 m north-south aisles in the men's section (metres). */
export const MEN_CROSS_AISLE_X: [number, number] = [
  FIRST_COLUMN_X + (MEN_AISLES_AFTER[0] - 1) * COLUMN_PITCH + (COLUMN_PITCH + MEN_AISLE_WIDTH) / 2,
  FIRST_COLUMN_X + (MEN_AISLES_AFTER[1] - 1) * COLUMN_PITCH + MEN_AISLE_WIDTH + (COLUMN_PITCH + MEN_AISLE_WIDTH) / 2,
];

/** Exact CAD polygon of the octagonal stage deck (36.31 m × 17.57 m), in stadium metres. */
export const STAGE_METRES = {
  west: -69.5,
  east: -52.0,
  halfWidth: 18.15,
  height: 1.45,
  /** Deck outline points [x, z] in metres, traced from seating chart V5. */
  outline: [
    [-69.5, -8.15],
    [-62.8, -18.05],
    [-57.2, -16.25],
    [-52.0, -9.85],
    [-54.1, -4.35],
    [-54.1, 4.35],
    [-52.0, 9.85],
    [-57.2, 16.25],
    [-62.8, 18.05],
    [-69.5, 8.15],
  ] as [number, number][],
  /** At the front of the deck, between the lectern and the steps. */
  certificatePoint: [-56.6, 0] as [number, number],
};

/** Twelve 2×3 m LED screens lining the north and south edges of the seating block (metres). */
export const FIELD_SCREENS_METRES = {
  xs: [-15, -2, 11, 24, 37, 50],
  z: 35.5,
};

/** Graduates' studio (استوديو الخريجين) north-west of the stage, in metres. */
export const STUDIO_METRES: [number, number] = [-59, -39];

const menTotal = (college: College) => college.counts.MB + college.counts.MG;

/** Colleges march, and women's columns are seated, from largest to smallest. */
export const marchOrder = (category: Category) => {
  const size = (college: College) => (category[0] === 'M' ? menTotal(college) : college.counts[category]);
  return [...colleges].sort((a, b) => size(b) - size(a));
};

export const categoryOf = (profile: Profile): Category =>
  `${profile.gender === 'ذكر' ? 'M' : 'F'}${profile.degree === 'بكالوريوس' ? 'B' : 'G'}`;

export const zoneOf = (profile: Profile) => profile.graduate?.seat_zone ?? `${profile.collegeCode}-${categoryOf(profile)}`;

function fillBlock(
  count: number,
  lines: number,
  columnX: (column: number) => number,
  northZ: number,
  northAisleZ: number,
  southAisleZ: number,
) {
  const perColumn = lines * SEATS_DEEP;
  const stripZs = Array.from({ length: lines }, (_, line) => northZ + line * INTRA_PITCH);
  const chairs = Array.from({ length: count }, (_, i) => {
    const inColumn = i % perColumn;
    const line = Math.floor(inColumn / SEATS_DEEP);
    const inStrip = inColumn % SEATS_DEEP;
    const stripZ = stripZs[line];
    const z = stripZ + 0.24 + inStrip * SEAT_PITCH;
    // Pick the nearest horizontal aisle north or south of this 4-seat strip.
    const aisleAbove = line === 0 ? northAisleZ : stripZ - INTRA_GAP / 2;
    const aisleBelow = line === lines - 1 ? southAisleZ : stripZ + STRIP_DEPTH + INTRA_GAP / 2;
    const aisleZ = inStrip < SEATS_DEEP / 2 ? aisleAbove : aisleBelow;
    return { x: columnX(Math.floor(i / perColumn)), z, stripZ, aisleZ };
  });
  return { chairs, stripZs };
}

interface SeatingPlan {
  seats: Seat[];
  zones: ZoneBox[];
  bounds: { west: number; east: number; north: number; south: number };
  eastLaneMenX: number;
  eastLaneWomenX: number;
  southExitAisleZ: number;
}

function buildSeatingPlan(): SeatingPlan {
  const allSeats: Seat[] = [];
  const zones: ZoneBox[] = [];
  let z = NORTH_EDGE_Z;
  let womenEastX = FIRST_COLUMN_X;

  const pushZone = (zoneCode: string, collegeCode: string, category: Category, chairs: Omit<Seat, 'zone'>[], stripZs: number[]) => {
    if (!chairs.length) return;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const c of chairs) {
      allSeats.push({ ...c, zone: zoneCode });
      if (c.x < x0) x0 = c.x;
      if (c.x > x1) x1 = c.x;
      if (c.z < z0) z0 = c.z;
      if (c.z > z1) z1 = c.z;
    }
    zones.push({
      zone: zoneCode,
      collegeCode,
      category,
      count: chairs.length,
      x0: x0 - 0.45,
      x1: x1 + 0.45,
      z0: z0 - 0.35,
      z1: z1 + 0.35,
      stripZs,
    });
  };

  // Women: bachelor's band furthest north, then graduate studies band; columns ordered west to east by size.
  const bands = (['FB', 'FG'] as const).map((category) => ({ category, order: marchOrder(category) }));
  const womenLines = 2;
  const columnsFor = (count: number) => Math.max(1, Math.ceil(count / (womenLines * SEATS_DEEP)));
  const widths = colleges.map((_, i) => Math.max(...bands.map(({ category, order }) => columnsFor(order[i].counts[category]))));

  for (const { category, order } of bands) {
    const bandHeight = (womenLines - 1) * INTRA_PITCH + STRIP_DEPTH;
    const northAisle = z - 1.1;
    const southAisle = z + bandHeight + COLLEGE_GAP / 2;
    let x = FIRST_COLUMN_X;

    order.forEach((college, i) => {
      const startX = x;
      const { chairs, stripZs } = fillBlock(
        college.counts[category],
        womenLines,
        (column) => startX + column * COLUMN_PITCH,
        z,
        northAisle,
        southAisle,
      );
      pushZone(`${college.code}-${category}`, college.code, category, chairs, stripZs);
      const colWidth = widths[i] * COLUMN_PITCH;
      if (startX + colWidth > womenEastX) womenEastX = startX + colWidth;
      x += colWidth + COLLEGE_COLUMN_GAP;
    });

    z += bandHeight + COLLEGE_GAP;
  }

  // Men: full-width college bands from north (smallest) to south (largest). Bachelor's sit nearest the stage.
  const menColumnX = (column: number) =>
    FIRST_COLUMN_X + column * COLUMN_PITCH + MEN_AISLES_AFTER.filter((aisle) => column >= aisle).length * MEN_AISLE_WIDTH;

  let menEastX = FIRST_COLUMN_X;
  for (const college of marchOrder('MB').reverse()) {
    const total = menTotal(college);
    const lines = Math.max(1, Math.ceil(total / maxSeatsPerLine));
    const bandHeight = (lines - 1) * INTRA_PITCH + STRIP_DEPTH;
    const northAisle = z - COLLEGE_GAP / 2;
    const southAisle = z + bandHeight + COLLEGE_GAP / 2;
    const { chairs, stripZs } = fillBlock(total, lines, menColumnX, z, northAisle, southAisle);
    const mb = chairs.slice(0, college.counts.MB);
    const mg = chairs.slice(college.counts.MB);
    pushZone(`${college.code}-MB`, college.code, 'MB', mb, stripZs);
    pushZone(`${college.code}-MG`, college.code, 'MG', mg, stripZs);
    const lastX = chairs.length ? chairs[chairs.length - 1].x : FIRST_COLUMN_X;
    if (lastX > menEastX) menEastX = lastX;

    z += bandHeight + COLLEGE_GAP;
  }

  const southEdge = z - COLLEGE_GAP;
  const maxEast = Math.max(womenEastX, menEastX);
  return {
    seats: allSeats,
    zones,
    bounds: { west: FIRST_COLUMN_X - 0.6, east: maxEast + 0.6, north: NORTH_EDGE_Z - 0.6, south: southEdge + 0.6 },
    eastLaneMenX: Math.min(56, menEastX + 3.2),
    eastLaneWomenX: Math.min(58, Math.max(womenEastX, menEastX) + 4.8),
    southExitAisleZ: southEdge + 1.5,
  };
}

export const seatingPlan = buildSeatingPlan();
export const seats = seatingPlan.seats;
export const seatZones = seatingPlan.zones;

export const zoneBoxOf = (profile: Profile) => seatZones.find((z) => z.zone === zoneOf(profile)) ?? null;

/** 75 VIP armchairs (كبار الشخصيات) in 3 staggered rows facing the stage, from seating chart V5. */
export const vipSeats: SpecialSeat[] = (() => {
  const rows = [
    { x: -42.0, count: 27, span: 27.6 },
    { x: -39.5, count: 25, span: 25.4 },
    { x: -37.0, count: 23, span: 23.2 },
  ];
  return rows.flatMap(({ x, count, span }) =>
    Array.from({ length: count }, (_, i) => ({
      x,
      z: -span / 2 + (i / (count - 1)) * span,
      rotationY: -Math.PI / 2,
    })),
  );
})();

/** 300 Faculty chairs (هيئة التدريس) in a 45° diagonal grid south-west of VIP, facing the stage. */
export const facultySeats: SpecialSeat[] = (() => {
  const out: SpecialSeat[] = [];
  const k = Math.SQRT1_2;
  const cx = -31.5;
  const cz = 20.0;
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 15; col++) {
      const a = (col - 7) * 0.76 + (Math.floor(col / 5) - 1) * 0.72;
      const b = (row - 9.5) * 0.82;
      out.push({
        x: cx + k * a + k * b,
        z: cz - k * a + k * b,
        rotationY: -Math.PI * 0.75,
      });
    }
  }
  return out;
})();

/** The graduate's seat, or the middle of their zone when only the college is known. */
export function seatOf(profile: Profile): Seat | null {
  const zone = seats.filter((seat) => seat.zone === zoneOf(profile));
  if (!zone.length) return null;
  const { graduate } = profile;
  if (graduate) {
    const index = (graduate.seat_row - 1) * seatsPerRow + graduate.seat_number - 1;
    return zone[Math.min(index, zone.length - 1)];
  }
  const mid = zone[Math.floor(zone.length / 2)];
  const average = (axis: 'x' | 'z') => zone.reduce((sum, seat) => sum + seat[axis], 0) / zone.length;
  return { x: average('x'), z: average('z'), zone: zoneOf(profile), stripZ: mid.stripZ, aisleZ: mid.aisleZ };
}

const CATEGORY_LABEL: Record<Category, string> = {
  MB: 'خريجون · بكالوريوس',
  MG: 'خريجون · دراسات عليا',
  FB: 'خريجات · بكالوريوس',
  FG: 'خريجات · دراسات عليا',
};

const rectOutline = (x0: number, x1: number, z0: number, z1: number): [number, number][] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

const VIP_AREA: FieldArea = {
  id: 'vip',
  name: 'كبار الشخصيات',
  color: '#f0ba4f',
  outline: rectOutline(-43.4, -35.6, -14.8, 14.8),
  center: [-39.5, 0],
  zone: null,
};

const FACULTY_FRAME = { cx: -31.5, cz: 20.0, halfA: 6.8, halfB: 8.8 };
const FACULTY_AREA: FieldArea = (() => {
  const k = Math.SQRT1_2;
  const { cx, cz, halfA, halfB } = FACULTY_FRAME;
  const corner = (a: number, b: number): [number, number] => [cx + k * a + k * b, cz - k * a + k * b];
  return {
    id: 'faculty',
    name: 'هيئة التدريس',
    color: '#ece0c7',
    outline: [corner(-halfA, -halfB), corner(halfA, -halfB), corner(halfA, halfB), corner(-halfA, halfB)],
    center: [cx, cz],
    zone: null,
  };
})();

const ZONE_AREAS: (FieldArea & { x0: number; x1: number; z0: number; z1: number })[] = seatZones.map((box) => {
  const college = collegeByCode(box.collegeCode);
  return {
    id: box.zone,
    name: college ? shortCollegeName(college.name) : box.collegeCode,
    subtitle: CATEGORY_LABEL[box.category],
    color: college?.color ?? '#115f66',
    outline: rectOutline(box.x0 - 0.35, box.x1 + 0.35, box.z0 - 0.35, box.z1 + 0.35),
    center: [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2],
    zone: box.zone,
    x0: box.x0,
    x1: box.x1,
    z0: box.z0,
    z1: box.z1,
  };
});

/** Finds the college block, VIP section or faculty section at stadium-metre coordinates `(x, z)`. Used by both 3D and 2D maps. */
export function zoneAt(x: number, z: number): FieldArea | null {
  const pad = 0.6;
  let best: (typeof ZONE_AREAS)[number] | null = null;
  let bestDist = Infinity;
  for (const area of ZONE_AREAS) {
    if (x >= area.x0 - pad && x <= area.x1 + pad && z >= area.z0 - pad && z <= area.z1 + pad) {
      // Prefer exact inside hit, breaking ties between padded neighbours by centre proximity.
      const inside = x >= area.x0 && x <= area.x1 && z >= area.z0 && z <= area.z1;
      const dist = (inside ? 0 : 1000) + Math.hypot(x - area.center[0], z - area.center[1]);
      if (dist < bestDist) {
        best = area;
        bestDist = dist;
      }
    }
  }
  if (best) return best;

  if (x >= -43.6 && x <= -35.4 && z >= -15.0 && z <= 15.0) return VIP_AREA;

  const dx = x - FACULTY_FRAME.cx;
  const dz = z - FACULTY_FRAME.cz;
  const a = (dx - dz) * Math.SQRT1_2;
  const b = (dx + dz) * Math.SQRT1_2;
  if (Math.abs(a) <= FACULTY_FRAME.halfA + 0.5 && Math.abs(b) <= FACULTY_FRAME.halfB + 0.5) return FACULTY_AREA;

  return null;
}
