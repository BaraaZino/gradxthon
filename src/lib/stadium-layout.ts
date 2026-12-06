// Stadium geometry in metres, traced from seating plan V5 and the procession aerial.
// World axes: +x is east, -z is north, y is up. The stage is at the west end; chairs face it.
// Venue dimensions live here; who sits where (counts, order) comes from ceremony.json.
import { ceremony, collegeShort, exitText, gateNumber, gateText, exitIndex, groupLabel, isFemale, seatingCounts, type Graduate, type GroupCode, type Lang } from './ceremony';
import { strings } from './i18n';

export type Vec = [number, number, number];

/* ---------- venue ---------- */

export const PITCH = { hx: 52.5, hz: 34 };
export const TRACK = { inner: { hx: 53.5, hz: 35.4, r: 5 }, outer: { hx: 64, hz: 46, r: 15 } };
/** inner edge of the stands; rings further out are offsets of it */
export const BOWL = { hx: 96, hz: 58, n: 2.8, depth: 24, rows: 22 };
export const STAGE = { x0: -75.5, x1: -58, hz: 18.2, h: 1.4 };
/** outline of the stage deck from the V5 plan: dx from its back (west) edge, dz from its north edge */
export const STAGE_OUTLINE: [number, number][] = [
  [0, 10], [6.7, 0.1], [12.3, 1.9], [17.5, 8.3], [15.4, 13.8], [15.4, 22.6], [17.5, 28], [12.3, 34.4], [6.7, 36.2], [0, 26.3],
].map(([dx, dz]) => [STAGE.x0 + dx, dz - STAGE.hz]);
export const CERTIFICATE: Vec = [-68, STAGE.h, 0];
export const ROUTE = { x0: -54, x1: 54.5, z0: -38.6, z1: 38.6, r: 6 };
export const MARCH_GATE: Vec = [6, 0, ROUTE.z0];
export const MARCH_START: Vec = [41.5, 0, 31.2];
export const SCREEN_X = [-23, -10.8, 1.4, 13.6, 25.8, 38];
export const SCREEN_Z = 33.4;

/** a point on the bowl's superellipse, `o` metres out from the stands' inner edge; θ is measured from east towards north */
export function bowlPoint(deg: number, o = 0, y = 0): Vec {
  const t = (deg * Math.PI) / 180, e = 2 / BOWL.n;
  const c = Math.cos(t), s = Math.sin(t);
  return [(BOWL.hx + o) * Math.sign(c) * Math.abs(c) ** e, y, -(BOWL.hz + o) * Math.sign(s) * Math.abs(s) ** e];
}
export const bowlLoop = (o: number, y = 0, n = 192): Vec[] => Array.from({ length: n }, (_, i) => bowlPoint((i / n) * 360, o, y));

/** stadium gates (ids as in stations.json) and the two graduate exits, as angles on the bowl */
export const GATES = [
  { id: 1, deg: 148 }, { id: 2, deg: 42 }, { id: 3, deg: -38 }, { id: 4, deg: 262 },
] as const;
export const EXITS = [{ deg: 201 }, { deg: -14 }] as const; // order of meta.stadium_exits: men, women
export const gateDeg = (label: string) => GATES.find((g) => g.id === gateNumber(label))?.deg ?? -38;
export const exitDeg = (label: string) => EXITS[exitIndex(label)]?.deg ?? -14;

/* ---------- graduate seating ---------- */

const CHAIR_W = 0.5, ROW_PITCH = 1.2;
const STRIP = { seats: 4, depth: 2, pitch: 3.45 };
const X0 = -25; // front (west) row of the graduate block
const MEN_COLS = [21, 10, 21], BLOCK_GAP = 2.8; // three blocks of rows with 4 m aisles between them
const WOMEN_Z0 = -31, MEN_Z0 = -14.5, COLLEGE_GAP = 0.8;
export const AISLE_EAST = 43.5; // the walkway along the east side of the block

export type Zone = {
  code: string; college: string; group: GroupCode; count: number;
  first: number; perRow: number; x0: number; x1: number; z0: number; z1: number;
  strips: number[]; // top z of each strip of the zone
};
export type Seating = { zones: Zone[]; x: Float32Array; z: Float32Array; zone: Uint8Array; total: number };

function stripRows(z0: number, strips: number) {
  const tops = Array.from({ length: strips }, (_, k) => z0 + k * STRIP.pitch);
  return { tops, rows: tops.flatMap((t) => Array.from({ length: STRIP.seats }, (_, s) => t + CHAIR_W / 2 + s * CHAIR_W)) };
}

export function buildSeating(): Seating {
  const xs: number[] = [], zs: number[] = [], zi: number[] = [];
  const zones: Zone[] = [];
  // fills a zone column by column (front row first), each column north to south
  const fill = (college: string, group: GroupCode, cols: number[], col0: number, rows: number[], tops: number[], skip: number) => {
    const count = seatingCounts[college][group];
    const zone: Zone = { code: `${college}-${group}`, college, group, count, first: xs.length, perRow: rows.length, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, strips: tops };
    for (let i = 0; i < count; i++) {
      const k = i + skip, x = cols[col0 + Math.floor(k / rows.length)], z = rows[k % rows.length];
      xs.push(x); zs.push(z); zi.push(zones.length);
      zone.x0 = Math.min(zone.x0, x); zone.x1 = Math.max(zone.x1, x);
      zone.z0 = Math.min(zone.z0, z); zone.z1 = Math.max(zone.z1, z);
    }
    zone.x0 -= 0.45; zone.x1 += 0.45; zone.z0 -= 0.35; zone.z1 += 0.35;
    zones.push(zone);
    return count;
  };

  // women: the north block, bachelor's strips first; colleges side by side in procession order
  ceremony.seating.women_north_to_south.forEach((group, gi) => {
    const { rows, tops } = stripRows(WOMEN_Z0 + gi * 2 * STRIP.pitch, 2);
    const order = ceremony.march.find((m) => m.zones.includes(group))!.order;
    let col = 0;
    order.forEach((college, ci) => {
      const n = Math.ceil(seatingCounts[college][group as GroupCode] / rows.length);
      const cols = Array.from({ length: n }, (_, k) => X0 + (col + k) * ROW_PITCH + ci * COLLEGE_GAP);
      fill(college, group as GroupCode, cols, 0, rows, tops, 0);
      col += n;
    });
  });

  // men: one band of strips per college, north to south; bachelor's rows first, then graduate studies
  const cols = MEN_COLS.flatMap((n, b) => Array.from({ length: n }, (_, k) => b * BLOCK_GAP + (MEN_COLS.slice(0, b).reduce((a, c) => a + c, 0) + k) * ROW_PITCH + X0));
  let stripAt = 0;
  for (const college of ceremony.seating.men_north_to_south) {
    const c = seatingCounts[college];
    const strips = Math.ceil((c.MB + c.MG) / (cols.length * STRIP.seats));
    const { rows, tops } = stripRows(MEN_Z0 + stripAt * STRIP.pitch, strips);
    const used = fill(college, 'MB', cols, 0, rows, tops, 0);
    fill(college, 'MG', cols, 0, rows, tops, used);
    stripAt += strips;
  }
  return { zones, x: Float32Array.from(xs), z: Float32Array.from(zs), zone: Uint8Array.from(zi), total: xs.length };
}

/** seat_row counts strips' lines north to south, seat_number counts chairs west to east (the plan's long lines) */
export function seatIndex(s: Seating, zoneCode: string, row: number, num: number) {
  const zone = s.zones.find((z) => z.code === zoneCode);
  if (!zone) return -1;
  const cols = Math.ceil(zone.count / zone.perRow);
  const i = ((num - 1) % cols) * zone.perRow + ((row - 1) % zone.perRow);
  return zone.first + Math.min(Math.max(i, 0), zone.count - 1);
}

/* ---------- VIP and faculty seating in front of the stage ---------- */

export const SOFA_ROWS = [
  { x: -49.4, z0: -13.4, z1: 12.7 }, { x: -46.9, z0: -11.6, z1: 10.8 }, { x: -44.6, z0: -9.7, z1: 9 },
];
/** 300 faculty chairs in a grid turned 45°, between the VIP sofas and the graduates */
export function facultyChairs(): { x: number; z: number; rot: number }[] {
  const out = [];
  const k = Math.SQRT1_2; // rows run south-west to north-east; chairs face north-west, towards the stage
  for (let r = 0; r < 20; r++) for (let c = 0; c < 15; c++) {
    const a = (c - 7) * 0.92 + (Math.floor(c / 5) - 1) * 0.9, b = (r - 9.5) * 1.08;
    out.push({ x: -40 + k * a + k * b, z: 20 - k * a + k * b, rot: -Math.PI / 4 });
  }
  return out;
}

/* ---------- the graduate's walk ---------- */

export const PHASES = ['enter', 'march', 'stage', 'seat', 'exit'] as const;
export type Phase = (typeof PHASES)[number];
export type Walk = { pts: Vec[]; starts: number[]; cert: number; seat: number };

function arc(cx: number, cz: number, r: number, a0: number, a1: number, n = 6): Vec[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), 0, cz + r * Math.sin(a)];
  });
}

/**
 * Gate → procession start → counter-clockwise round the seating (north side, through the procession
 * gate) → certificate on the stage → back to the seat → out through the graduate's exit.
 * `starts` holds the index of the first point of each phase.
 */
export function buildWalk(seat: { x: number; z: number; tops: number[] }, gateLabel: string, exitLabel: string, female: boolean): Walk {
  const { x0: W, x1: E, z0: N, z1: S, r } = ROUTE;
  const h = Math.PI / 2;
  const g = gateDeg(gateLabel), ex = exitDeg(exitLabel);
  const front = seat.x - 0.7; // the legroom in front of the chair
  // the horizontal aisle closest to the seat: 0.72 m north of its strip, or south of it
  const strip = seat.tops.reduce((best, t) => (seat.z >= t - 0.01 && t > best ? t : best), seat.tops[0]);
  const aisle = seat.z - strip < 1 ? strip - 0.72 : strip + 2.72;

  const enter: Vec[] = [bowlPoint(g, 34), bowlPoint(g, 12), bowlPoint(g, -3), [62, 0, 34], MARCH_START];
  const march: Vec[] = [
    [E, 0, 25], [E, 0, N + r], ...arc(E - r, N + r, r, 0, -h).slice(1),
    [MARCH_GATE[0] + 3, 0, N], [MARCH_GATE[0] - 3, 0, N], [W + r, 0, N], ...arc(W + r, N + r, r, -h, -Math.PI).slice(1), [W, 0, -13],
  ];
  const stage: Vec[] = [
    [-57.6, 0, -6.6], [-61.4, STAGE.h, -6.2], [-65.5, STAGE.h, -2.2], CERTIFICATE,
    [-65.5, STAGE.h, 2.2], [-61.4, STAGE.h, 6.2], [-57.6, 0, 6.6], [W, 0, 13],
  ];
  const back: Vec[] = [
    [W, 0, S - r], ...arc(W + r, S - r, r, Math.PI, h).slice(1), [AISLE_EAST, 0, S], [AISLE_EAST, 0, aisle],
    [front, 0, aisle], [front, 0, seat.z], [seat.x, 0, seat.z],
  ];
  const out: Vec[] = female
    ? [[front, 0, seat.z], [front, 0, aisle], [AISLE_EAST, 0, aisle], [AISLE_EAST + 2, 0, 7], [E + 4, 0, 7], bowlPoint(ex, -3), bowlPoint(ex, 12), bowlPoint(ex, 34)]
    : [[front, 0, seat.z], [front, 0, aisle], [X0 - 1.6, 0, aisle], [X0 - 1.6, 0, S], [-48, 0, S], [-60, 0, 27], bowlPoint(ex, -3), bowlPoint(ex, 12), bowlPoint(ex, 34)];

  const parts = [enter, march, stage, back, out];
  const pts: Vec[] = [], starts: number[] = [];
  for (const p of parts) { starts.push(Math.max(0, pts.length - 1)); pts.push(...p); }
  return { pts, starts, cert: starts[2] + 4, seat: starts[4] };
}

/** a graduate's chair, zone and walk: shared by the 3D scene and the 2D map */
export function tripFor(s: Seating, g: Graduate) {
  const seat = seatIndex(s, g.seat_zone, g.seat_row, g.seat_number);
  const zone = s.zones[s.zone[seat]];
  const at = { x: s.x[seat], z: s.z[seat], tops: zone.strips };
  return { seat, zone, at, walk: buildWalk(at, g.stadium_gate, g.stadium_exit, isFemale(g)) };
}

/** the five numbered stops along the walk, one per phase */
export const pinsFor = (g: Graduate, seat: { x: number; z: number }, zoneCode: string, lang: Lang): { at: Vec; text: string }[] => [
  { at: bowlPoint(gateDeg(g.stadium_gate), -4, 6), text: gateText(g.stadium_gate, lang) },
  { at: [MARCH_START[0], 4, MARCH_START[2]], text: strings(lang).marchStart },
  { at: [CERTIFICATE[0], 7.5, CERTIFICATE[2]], text: strings(lang).stagePin },
  { at: [seat.x, 4.2, seat.z], text: strings(lang).seatPin(zoneCode) },
  { at: bowlPoint(exitDeg(g.stadium_exit), -4, 6), text: exitText(g.stadium_exit, lang) },
];

/** men's blocks are labelled by college, women's by group */
export const zoneLabel = (z: Zone, lang: Lang) => (z.group.startsWith('M') ? collegeShort(z.college, lang) : groupLabel(z.group, lang));
/** one label per labelled block, west of its front row */
export function zoneLabels(s: Seating, lang: Lang): { at: Vec; text: string; color: string }[] {
  const mid = (zs: Zone[]): Vec => [-30.5, 0.5, (Math.min(...zs.map((z) => z.z0)) + Math.max(...zs.map((z) => z.z1))) / 2];
  return [
    ...ceremony.seating.men_north_to_south.map((code) => {
      const zs = s.zones.filter((z) => z.college === code && z.group.startsWith('M'));
      return { at: mid(zs), text: zoneLabel(zs[0], lang), color: ceremony.colleges.find((c) => c.code === code)!.color };
    }),
    ...ceremony.seating.women_north_to_south.map((g) => {
      const zs = s.zones.filter((z) => z.group === g);
      return { at: mid(zs), text: zoneLabel(zs[0], lang), color: '#d9dae4' };
    }),
  ];
}
