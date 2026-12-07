import { stations } from '@/lib/data';
import type { Gender } from '@/lib/types';

/** World units: x runs along the line (the journey moves towards -x), z grows towards the viewer. */
export type Point = [x: number, z: number];

export const PLACES = {
  registry: [0, 0],
  gowns: [-27, 1],
  invitations: [-55, -2],
  stadium: [-132, 0],
  parking: [-64, 40],
  buses: [-94, 54],
} satisfies Record<string, Point>;

/** Units per metre inside the stadium. */
export const STADIUM_SCALE = 0.36;

/** Stadium half-length, half-width and the stands' depth, in units. From seating chart V5. */
export const STADIUM = { straight: 13, inner: 20, outer: 31 };

const DEG = Math.PI / 180;

/** A point on the stadium's outer edge, at an angle on one of its round ends. Angles turn south from due east or west. */
const edgePoint = (end: 'east' | 'west', degrees: number, radius = STADIUM.outer): Point => {
  const side = end === 'east' ? 1 : -1;
  return [side * (STADIUM.straight + radius * Math.cos(degrees * DEG)), radius * Math.sin(degrees * DEG)];
};

/** Openings in the stands, in stadium coordinates. From the seating chart and the gates map. */
export const EAST_GATE = { outside: edgePoint('east', 27, 34), outer: edgePoint('east', 27), inner: edgePoint('east', 27, STADIUM.inner - 3) };
export const EXITS = {
  ذكر: { outer: edgePoint('west', 35), inner: edgePoint('west', 35, 12), outside: edgePoint('west', 35, 42) },
  أنثى: { outer: edgePoint('east', 0), inner: edgePoint('east', 0, 12), outside: edgePoint('east', 0, 42) },
};

/** The procession: from the south-east corner, counter-clockwise past the stage in the west. In stadium coordinates. */
export const PROCESSION = { west: -17, east: 23.5, north: -15, south: 15, corner: 4 };

export const inStadium = ([x, z]: Point): Point => [x + PLACES.stadium[0], z + PLACES.stadium[1]];

/** A camera view: what it looks at, from which side and height, and how much around it must fit on screen. */
export interface Shot {
  target: [number, number, number];
  /** Degrees. 0 looks north, 90 looks west towards the stage. */
  azimuth: number;
  elevation: number;
  radius: number;
}

const at = ([x, z]: Point, [dx, y, dz]: [number, number, number], azimuth: number, elevation: number, radius: number): Shot => ({
  target: [x + dx, y, z + dz],
  azimuth,
  elevation,
  radius,
});

const WELCOME_SHOT = at(PLACES.registry, [-13, 6.5, 2], 68, 14, 14);

const SHOTS: Record<string, Shot> = {
  'graduation-status': at(PLACES.registry, [1.4, 3.6, -2], 38, 12, 9.4),
  'gown-schedule': at(PLACES.gowns, [3.2, 2.6, 2], -14, 12, 5.6),
  'gown-pickup': at(PLACES.gowns, [-3.6, 2.2, 3], 16, 10, 4.2),
  invitations: at(PLACES.invitations, [0, 3.4, 0], 22, 12, 5.6),
  rehearsal: at(PLACES.stadium, [6, 0, 2], 52, 34, 25),
  parking: at(PLACES.parking, [0, 1, 0], 34, 30, 8.6),
  buses: at(PLACES.buses, [0, 1.8, 0], 24, 14, 7),
  gate: at(inStadium(EAST_GATE.outer), [0, 2, 0], 66, 18, 8),
  seating: at(PLACES.stadium, [-2, 0, 0], 84, 38, 17),
  certificate: at(PLACES.stadium, [-15, 1.5, 0], 72, 26, 11.5),
  after: at(PLACES.stadium, [0, 2, 0], 40, 26, 34),
};

/** The last station looks at the visitor's own exit. */
const EXIT_SHOTS: Record<Gender, Shot> = {
  ذكر: at(inStadium(EXITS.ذكر.outer), [1, 4.5, 0], -38, 20, 12),
  أنثى: at(inStadium(EXITS.أنثى.outer), [-1, 4.5, 0], 64, 20, 12),
};

/** One view per stop: the welcome screen, then each station in the data's order. */
export const shotsFor = (gender: Gender | null): Shot[] => [
  WELCOME_SHOT,
  ...stations.map(({ id }) => (id === 'after' && gender ? EXIT_SHOTS[gender] : (SHOTS[id] ?? WELCOME_SHOT))),
];

/** The line on the ground. Points with a station name are where that stop sits on it. */
const gateOutside = inStadium(EAST_GATE.outside);
export const LINE: { point: Point; station?: string }[] = [
  { point: [34, 16] },
  { point: [16, 10] },
  { point: [0, 8.4], station: 'graduation-status' },
  { point: [-13, 10] },
  { point: [-24, 9.5], station: 'gown-schedule' },
  { point: [-31, 9.5], station: 'gown-pickup' },
  { point: [-43, 7] },
  { point: [-55, 6.6], station: 'invitations' },
  { point: [-70, 4] },
  { point: [-82, 10], station: 'rehearsal' },
  { point: [-79, 22] },
  { point: [-76, 36], station: 'parking' },
  { point: [-80, 47] },
  { point: [-94, 48], station: 'buses' },
  { point: [-99, 38] },
  { point: [-94, 24] },
  { point: gateOutside, station: 'gate' },
  { point: inStadium(EAST_GATE.inner), station: 'seating' },
];
