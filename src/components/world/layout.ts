import board from '@/data/board.json';
import { stations, transport } from '@/lib/data';
import { mToWorld, PROCESSION_M, SCALE, SE_TUNNEL, STADIUM_EXITS, STADIUM_GATES } from '@/lib/routes';
import { seatOf, STAGE_METRES } from '@/lib/seating';
import type { Gender, Profile } from '@/lib/types';

/** World units: x runs along the line (the journey moves towards -x), z grows towards the viewer. */
export type Point = [x: number, z: number];

export const PLACES = {
  registry: [0, 0],
  gowns: [-27, 1],
  invitations: [-56, -28],
  stadium: [-132, 0],
  board: [-162, 86],
} satisfies Record<string, Point>;

/** The floating 3D campus map slab, where the parking and bus stations are shown. Size is its map width in units; its top stands at height. */
export const BOARD = { size: 60, height: 1.44 };
/** Units per metre on the board. */
export const BOARD_SCALE = BOARD.size / 2 / board.half;
const [BOARD_LAT, BOARD_LON] = board.origin;
const DEG = Math.PI / 180;

/** From metres on the board's map (x east, z south of its centre) to world units. */
export const fromBoardMetres = (x: number, z: number): Point => [PLACES.board[0] + x * BOARD_SCALE, PLACES.board[1] + z * BOARD_SCALE];
/** Where a latitude and longitude falls on the board. */
export const onBoard = (lat: number, lon: number): Point =>
  fromBoardMetres((lon - BOARD_LON) * Math.cos(BOARD_LAT * DEG) * 111320, (BOARD_LAT - lat) * 110540);

/** Units per metre inside the stadium. */
export const STADIUM_SCALE = SCALE;

/** Stadium half-length, half-width and the stands' depth, in units. From seating chart V5. */
export const STADIUM = { straight: 13, inner: 20, outer: 31 };

/** Openings in the stands, in stadium coordinates — sourced from routes.ts (Google Maps + seating chart V5). */
export const EAST_GATE = {
  outside: mToWorld(STADIUM_GATES[2].outer),
  outer: mToWorld(STADIUM_GATES[2].at),
  inner: mToWorld(SE_TUNNEL.inner),
};
export const EXITS: Record<Gender, { outer: Point; inner: Point; outside: Point }> = {
  ذكر: {
    outer: mToWorld(STADIUM_EXITS.ذكر.outer),
    inner: mToWorld(STADIUM_EXITS.ذكر.inner),
    outside: mToWorld(STADIUM_EXITS.ذكر.outside),
  },
  أنثى: {
    outer: mToWorld(STADIUM_EXITS.أنثى.outer),
    inner: mToWorld(STADIUM_EXITS.أنثى.inner),
    outside: mToWorld(STADIUM_EXITS.أنثى.outside),
  },
};

/** The procession: from the south-east corner, counter-clockwise past the stage in the west. In stadium coordinates. */
export const PROCESSION = {
  west: PROCESSION_M.west * STADIUM_SCALE,
  east: PROCESSION_M.east * STADIUM_SCALE,
  north: PROCESSION_M.north * STADIUM_SCALE,
  south: PROCESSION_M.south * STADIUM_SCALE,
  corner: PROCESSION_M.corner * STADIUM_SCALE,
};

export const inStadium = ([x, z]: Point): Point => [x + PLACES.stadium[0], z + PLACES.stadium[1]];

/** Optional seat camera modes on station 9: default overview, close zoom on your seat, or stage POV from your seat. */
export type StadiumViewMode = 'default' | 'seat' | 'pov';

/** A camera view: what it looks at, from which side and height, and how much around it must fit on screen. */
export interface Shot {
  target: [number, number, number];
  /** Degrees. 0 looks north, 90 looks west towards the stage. */
  azimuth: number;
  elevation: number;
  radius: number;
  /** Optional explicit camera position for first-person POV ("شوف المنصة من مقعدك"). */
  eye?: [number, number, number];
}

const at = ([x, z]: Point, [dx, y, dz]: [number, number, number], azimuth: number, elevation: number, radius: number): Shot => ({
  target: [x + dx, y, z + dz],
  azimuth,
  elevation,
  radius,
});

const WELCOME_SHOT = at(PLACES.registry, [-13, 4.4, 2], 68, 14, 14.5);

const SHOTS: Record<string, Shot> = {
  'graduation-status': at(PLACES.registry, [6.9, 2.1, 1], 38, 10, 3.8),
  'gown-schedule': at(PLACES.gowns, [2.8, 3, 0], -20, 11, 5.6),
  'gown-pickup': at(PLACES.gowns, [-2.4, 2, 1], 12, 10, 5),
  invitations: at(PLACES.invitations, [0, 3.4, 0], 22, 12, 5.6),
  rehearsal: at(PLACES.stadium, [2, 1, 0], 44, 34, 29),
  gate: at(inStadium(mToWorld([158, 106])), [0, 1.5, 0], 112, 28, 23),
  seating: at(PLACES.stadium, [1, 0.5, 0], 78, 38, 18),
  /** Where the procession's own moving view starts. */
  certificate: at(PLACES.stadium, [-9.7, 1, -10.5], 70, 24, 8.5),
  after: at(PLACES.stadium, [0, 2, 0], 40, 28, 34),
};

/** Station 9 view tuned to the graduate's seat (or seat zoom / stage POV from their exact chair). */
function seatingShotFor(profile: Profile | null, mode: StadiumViewMode): Shot {
  if (!profile) return SHOTS.seating;
  const seat = seatOf(profile);
  if (!seat) return SHOTS.seating;
  const sx = seat.x * STADIUM_SCALE;
  const sz = seat.z * STADIUM_SCALE;
  const [wx, wz] = inStadium([sx, sz]);

  if (mode === 'seat') {
    return { target: [wx, 1.1, wz], azimuth: 76, elevation: 34, radius: 7.2 };
  }
  if (mode === 'pov') {
    const [stageX, stageZ] = inStadium([STAGE_METRES.west * STADIUM_SCALE + 1.5, 0]);
    return {
      target: [stageX, 3.3, stageZ],
      eye: [wx + 4.8, 2.1, wz],
      azimuth: 90,
      elevation: 4,
      radius: 10,
    };
  }
  // Balanced default: centres closer to your seat & aisle while keeping the stage and East Gate tunnel legible.
  const [midX, midZ] = inStadium([sx * 0.45 + 3.2, sz * 0.4]);
  return { target: [midX, 0.6, midZ], azimuth: 78, elevation: 37, radius: 17.2 };
}

/** Station 11 frames both the field exit path from your zone and your real SW/SE exit arch & road outside. */
const EXIT_SHOTS: Record<Gender, Shot> = {
  ذكر: at(inStadium(EXITS.ذكر.outer), [4.5, 2.2, -3.5], -44, 29, 12.5),
  أنثى: at(inStadium(EXITS.أنثى.outer), [-7, 2.2, -4], 44, 29, 15.5),
};

/** With reduced motion nobody walks at station 8 or 10, so one view shows the whole route cleanly. */
const GATE_STILL = at(inStadium(mToWorld([158, 106])), [0, 1.5, 0], 112, 28, 23.5);
const CERTIFICATE_STILL = at(PLACES.stadium, [-4, 1, 0], 76, 34, 16);

/** Looks down at the floating map slab, north up, framing the graduate's actual lots/stops tightly without wasting grass past the slab's edges. */
function overBoard(points: Point[], elevation: number): Shot {
  const xs = points.map(([x]) => x);
  const zs = points.map(([, z]) => z);
  const halfSpanX = (Math.max(...xs) - Math.min(...xs)) / 2;
  const halfSpanZ = (Math.max(...zs) - Math.min(...zs)) / 2;
  const radius = Math.min(BOARD.size / 2 + 1.5, Math.max(halfSpanX * 0.92, halfSpanZ) + 4.8);
  const rawX = (Math.min(...xs) + Math.max(...xs)) / 2 - PLACES.board[0];
  const rawZ = (Math.min(...zs) + Math.max(...zs)) / 2 - PLACES.board[1];
  // Only clamp if the view would reach far past an outer edge of the slab, keeping the important routes big and centred.
  const limit = Math.max(0, BOARD.size / 2 + 2.0 - radius);
  const centre: Point = [
    PLACES.board[0] + Math.max(-limit, Math.min(limit, rawX)),
    PLACES.board[1] + Math.max(-limit, Math.min(limit, rawZ)),
  ];
  return at(centre, [0, BOARD.height, 0], 0, elevation, radius);
}

/** The board views: every lot the graduate may park in, then every bus stop, drop-off, the gathering building and the gate. */
function boardShots(gender: Gender) {
  const { lots, lines } = transport[gender];
  const corners = lots.flatMap(({ outline, pin }) => (outline ?? [pin]).map(([lat, lon]) => onBoard(lat, lon)));
  const stops = [...lines.flatMap(({ stops, dropoff }) => [...stops, dropoff]), transport.gather, transport.gate];
  return { parking: overBoard(corners, 76), buses: overBoard(stops.map(({ lat, lon }) => onBoard(lat, lon)), 74) };
}

/** One view per stop: the welcome screen, then each station in the data's order. */
export function shotsFor(profile: Profile | null, stadiumView: StadiumViewMode, reducedMotion: boolean): Shot[] {
  const shots: Record<string, Shot> = { ...SHOTS, ...boardShots(profile?.gender ?? 'ذكر') };
  const shotFor = (id: string) => {
    if (id === 'gate' && reducedMotion) return GATE_STILL;
    if (id === 'seating') return seatingShotFor(profile, stadiumView);
    if (id === 'certificate' && reducedMotion) return CERTIFICATE_STILL;
    if (id === 'after' && profile) return EXIT_SHOTS[profile.gender];
    return shots[id] ?? WELCOME_SHOT;
  };
  return [WELCOME_SHOT, ...stations.map(({ id }) => shotFor(id))];
}

/** The line on the ground through the pre-ceremony stations. Stations 6–11 each have their own campus map or stadium routes. */
export const LINE: { point: Point; station?: string }[] = [
  { point: [34, 16] },
  { point: [16, 10] },
  { point: [0, 8.4], station: 'graduation-status' },
  { point: [-13, 10] },
  { point: [-24, 9.5], station: 'gown-schedule' },
  { point: [-31, 9.5], station: 'gown-pickup' },
  { point: [-42, -7] },
  { point: [-56, -19.5], station: 'invitations' },
  { point: [-72, -20] },
  { point: [-84, -8], station: 'rehearsal' },
];
