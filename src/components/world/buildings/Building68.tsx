import type { ThreeElements } from '@react-three/fiber';
import type { RefObject } from 'react';
import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';
import { SlidingDoors, type Doorway } from './doors';

/** Pale warm-grey precast concrete, as the daylight photos show it. The shade is for the beams set back in the window wings. */
const CONCRETE = '#c9c8c3';
const CONCRETE_SHADE = '#aaa8a2';
/** The thin lines between the precast panels. */
const JOINT = '#b3b1ab';
const GLASS = '#1f2c33';
const LOBBY_GLASS = '#35606a';
const FRAME = '#6f6d69';
const ROOF = '#dad8d2';
const PAVING = '#e2ded5';
const GARAGE = '#2b2d2f';
const LAMP = '#f6f1df';

/**
 * The real building is a wedge about 104 x 78 m on OpenStreetMap, of pale warm-grey precast concrete in large staggered panels.
 * The photos show its south-east side, above the car park entrance marked 68: solid towers with slit windows stand between
 * wings of deep windows, five floors over a tall basement wall. The wings have thick piers, a ledge under each window and a row
 * of small blocks over it. A glazed slot splits two towers, one tower is fluted, and one carries an open frame on its roof.
 * Here that side is the front. The depth is shortened to fit the scene, with the north corner cut and the west end stepped as on the map.
 * The lobby and the stairs up to it are a guess: no photo shows the door.
 */
const FLOOR = 0.95;
const FLOORS = 5;
/** The basement wall the building stands on, with the car park behind it. */
const PODIUM = 1.1;
const WING_TOP = PODIUM + FLOORS * FLOOR + 0.5;
/** How deep the wing windows sit behind the piers. */
const RECESS = 0.5;
const PIER = 0.22;
const WINDOW = { bottom: 0.14, top: 0.72 };
/** Small blocks hanging over each wing window, per bay. */
const TEETH = 4;
const PANEL = { width: 1.15, height: FLOOR / 2, joint: 0.025 };
const SLIT = { width: 0.13, height: 0.62 };

const LEFT = -9.1;
const RIGHT = 9.1;
const WING = { bays: 4, bay: 1.3 };
/** The wing piers' front, the glass behind them where the body starts, and the towers, which stand a little forward. */
const FACE = 3.4;
const GLASS_LINE = FACE - RECESS;
const TOWER_FACE = FACE + 0.3;
const BACK = -7;
/** Where the side wing ends and the west end starts stepping in. */
const SIDE_END = -4.6;

interface Tower {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: number;
}

/** Left to right along the front: a wing, the fluted stair tower, a glazed slot, the main tower with the lobby, a wing, the east tower. */
const FLUTED: Tower = { x0: LEFT + WING.bays * WING.bay, x1: LEFT + WING.bays * WING.bay + 1.5, z0: 0.4, z1: TOWER_FACE, top: WING_TOP + 0.85 };
const MAIN: Tower = { x0: FLUTED.x1 + 0.7, x1: FLUTED.x1 + 4.5, z0: -0.5, z1: TOWER_FACE, top: PODIUM + 7 * FLOOR + 0.35 };
/** The main tower's taller left part. */
const CROWN = { x1: MAIN.x0 + 2.3, top: MAIN.top + 0.8 };
const EAST: Tower = { x0: RIGHT - 1.8, x1: RIGHT, z0: 0.8, z1: TOWER_FACE, top: WING_TOP + 0.55 };
/** Two towers at the stepped west end, which rise behind the roof. */
const WEST: Tower[] = [
  { x0: -7, x1: -4.8, z0: -6, z1: -3.8, top: WING_TOP + 1.25 },
  { x0: -5, x1: -2.6, z0: BACK, z1: -5, top: WING_TOP + 1.95 },
];

const entranceX = (MAIN.x0 + MAIN.x1) / 2;
/** The lobby glass stands just in front of the body, so the lobby is as deep as the tower stands out. */
const LOBBY = { x0: entranceX - 1.3, x1: entranceX + 1.3, top: PODIUM + 1.9, depth: TOWER_FACE - GLASS_LINE - 0.04 };
/** The terrace in front, its stairs up from the road, and the car park entrance in its wall. */
const EDGE = TOWER_FACE + 1.6;
const STAIRS = { x0: LOBBY.x0, x1: LOBBY.x1, steps: 8, tread: 0.2, cheek: 0.25 };
const RISE = PODIUM / (STAIRS.steps + 1);
const CAR_PARK = { x0: 3.6, x1: 6.6, height: 0.7 };
/** The terrace wall's panels are wider than the building's. */
const WALL_PANEL = 2.3;

/** The building's outline from above, at the line of the wing glass: the north corner cut, the west end stepped. */
const PLAN: [x: number, z: number][] = [
  [LEFT + RECESS, GLASS_LINE],
  [RIGHT, GLASS_LINE],
  [RIGHT, -0.8],
  [2.2, BACK],
  [-5, BACK],
  [-5, -6],
  [-7, -6],
  [-7, SIDE_END],
  [LEFT + RECESS, SIDE_END],
];

/** A block from one corner to the opposite one. */
const span = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], color: string): Part => ({
  shape: box(x1 - x0, y1 - y0, z1 - z0, 0),
  color,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

/** Parts drawn on a face at z = 0 and placed on the building: facing +z, or turned to face -x or +x. On the left, local x is z; on the right it is -z. */
const onFront = (z: number, parts: Part[]) => model(parts).translate(0, 0, z);
const onLeft = (x: number, parts: Part[]) => model(parts).rotateY(-Math.PI / 2).translate(x, 0, 0);
const onRight = (x: number, parts: Part[]) => model(parts).rotateY(Math.PI / 2).translate(x, 0, 0);

/** The lines between precast panels on a face at z = 0, laid like brick so each row's joints fall between the row below. */
const joints = (x0: number, x1: number, bottom: number, top: number, width = PANEL.width): Part[] => {
  const parts: Part[] = [];
  for (let row = Math.floor(bottom / PANEL.height); row * PANEL.height < top; row++) {
    const y = row * PANEL.height;
    const [low, high] = [Math.max(y, bottom), Math.min(y + PANEL.height, top)];
    if (high - low < 0.1) continue;
    if (y > bottom + 0.05) parts.push(span([x0, y - PANEL.joint / 2, 0], [x1, y + PANEL.joint / 2, 0.012], JOINT));
    const shift = row % 2 ? width / 2 : 0;
    for (let x = Math.ceil((x0 - shift) / width) * width + shift; x < x1 - 0.1; x += width) {
      if (x > x0 + 0.1) parts.push(span([x - PANEL.joint / 2, low, 0], [x + PANEL.joint / 2, high, 0.012], JOINT));
    }
  }
  return parts;
};

/** Narrow windows, one floor high, at each x on every floor between two heights. */
const slits = (xs: number[], bottom: number, top: number): Part[] =>
  Array.from({ length: FLOORS + 4 }, (_, floor) => PODIUM + floor * FLOOR + 0.17)
    .filter((y) => y >= bottom && y + SLIT.height <= top - 0.15)
    .flatMap((y) => xs.map((x) => span([x - SLIT.width / 2, y, 0], [x + SLIT.width / 2, y + SLIT.height, 0.016], GLASS)));

/**
 * A wing of deep windows on a face at z = 0, its bays starting at x0: full-height piers, a ledge under each window,
 * a beam over it with small blocks hanging from it, and the glass set back. It starts at height `from`.
 */
const wing = (x0: number, bays: number, bay: number, from: number): Part[] => {
  const x1 = x0 + bays * bay;
  const glass = -RECESS;
  const parts: Part[] = [
    span([x0, from, glass], [x1, PODIUM + WINDOW.bottom - 0.05, -0.14], CONCRETE_SHADE),
    span([x0, WING_TOP, glass], [x1, WING_TOP + 0.06, 0.03], CONCRETE),
  ];
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = PODIUM + floor * FLOOR;
    const beamTop = floor === FLOORS - 1 ? WING_TOP : y + FLOOR + WINDOW.bottom - 0.05;
    parts.push(
      span([x0, y + WINDOW.bottom, glass], [x1, y + WINDOW.top, glass + 0.04], GLASS),
      span([x0, y + WINDOW.bottom - 0.05, glass], [x1, y + WINDOW.bottom, -0.06], CONCRETE),
      span([x0, y + WINDOW.top, glass], [x1, beamTop, -0.14], CONCRETE_SHADE),
    );
    for (let i = 0; i < bays; i++) {
      const left = x0 + i * bay + PIER / 2;
      const middle = left + (bay - PIER) / 2;
      parts.push(span([middle - 0.025, y + WINDOW.bottom, glass], [middle + 0.025, y + WINDOW.top, glass + 0.07], FRAME));
      for (let tooth = 0; tooth < TEETH; tooth++) {
        const x = left + ((tooth + 0.5) * (bay - PIER)) / TEETH;
        parts.push(span([x - 0.05, y + WINDOW.top - 0.1, glass], [x + 0.05, y + WINDOW.top, -0.14], CONCRETE));
      }
    }
  }
  for (let i = 0; i <= bays; i++) {
    const x = Math.min(Math.max(x0 + i * bay, x0 + PIER / 2), x1 - PIER / 2);
    parts.push(span([x - PIER / 2, from, glass], [x + PIER / 2, WING_TOP, 0], CONCRETE));
  }
  return parts;
};

/** A plain tower block with a paler flat roof. */
const mass = ({ x0, x1, z0, z1, top }: Tower): Part[] => [
  span([x0, 0, z0], [x1, top, z1], CONCRETE),
  span([x0 + 0.12, top, z0 + 0.12], [x1 - 0.12, top + 0.015, z1 - 0.12], ROOF),
];

/** Extrudes the plan between two heights. */
const plan = (points: [number, number][], bottom: number, top: number, color: string): Part => ({
  shape: new ExtrudeGeometry(new Shape(points.map(([x, z]) => new Vector2(x, -z))), { depth: top - bottom, bevelEnabled: false }).rotateX(
    -Math.PI / 2,
  ),
  color,
  position: [0, bottom, 0],
});

/** The main tower, with the lobby cut into its foot: you climb the stairs and walk in under the tower, up to the glass. */
const lobbyInside = TOWER_FACE - LOBBY.depth;
/** The sliding doors in the middle of the lobby glass, between two of its mullions. */
export const DOORWAY: Doorway = { x: entranceX, bottom: PODIUM, z: lobbyInside + 0.1, width: (LOBBY.x1 - LOBBY.x0) / 3, height: 1 };
const door = { x0: DOORWAY.x - DOORWAY.width / 2, x1: DOORWAY.x + DOORWAY.width / 2, top: PODIUM + DOORWAY.height };
const mainTower: Part[] = [
  span([MAIN.x0, 0, MAIN.z0], [MAIN.x1, MAIN.top, lobbyInside], CONCRETE),
  span([MAIN.x0, LOBBY.top, lobbyInside], [MAIN.x1, MAIN.top, TOWER_FACE], CONCRETE),
  span([MAIN.x0, 0, lobbyInside], [LOBBY.x0, LOBBY.top, TOWER_FACE], CONCRETE),
  span([LOBBY.x1, 0, lobbyInside], [MAIN.x1, LOBBY.top, TOWER_FACE], CONCRETE),
  span([CROWN.x1, MAIN.top, MAIN.z0 + 0.12], [MAIN.x1 - 0.12, MAIN.top + 0.015, TOWER_FACE - 0.12], ROOF),
  span([MAIN.x0, MAIN.top, MAIN.z0], [CROWN.x1, CROWN.top, TOWER_FACE], CONCRETE),
  span([MAIN.x0 + 0.12, CROWN.top, MAIN.z0 + 0.12], [CROWN.x1 - 0.12, CROWN.top + 0.015, TOWER_FACE - 0.12], ROOF),
  span([LOBBY.x0, 0, lobbyInside], [LOBBY.x1, PODIUM + 0.02, TOWER_FACE], PAVING),
  span([LOBBY.x0, PODIUM, lobbyInside], [door.x0, LOBBY.top, lobbyInside + 0.05], LOBBY_GLASS),
  span([door.x1, PODIUM, lobbyInside], [LOBBY.x1, LOBBY.top, lobbyInside + 0.05], LOBBY_GLASS),
  span([door.x0, door.top, lobbyInside], [door.x1, LOBBY.top, lobbyInside + 0.05], LOBBY_GLASS),
  span([LOBBY.x0, door.top, lobbyInside], [LOBBY.x1, door.top + 0.07, lobbyInside + 0.1], FRAME),
  // Seven mullions; the middle one stops above the doors, which meet beneath it.
  ...Array.from({ length: 7 }, (_, i) => LOBBY.x0 + (i * (LOBBY.x1 - LOBBY.x0)) / 6).map((x, i) =>
    span([x - 0.03, i === 3 ? door.top : PODIUM, lobbyInside], [x + 0.03, LOBBY.top, lobbyInside + 0.1], FRAME),
  ),
  ...[-0.8, 0, 0.8].map((dx) => span([entranceX + dx - 0.12, LOBBY.top - 0.012, TOWER_FACE - 0.6], [entranceX + dx + 0.12, LOBBY.top, TOWER_FACE - 0.36], LAMP)),
];

/** The stair tower, its front grooved from top to bottom. */
const flutedTower: Part[] = [
  ...mass(FLUTED),
  ...Array.from({ length: 7 }, (_, i) => FLUTED.x0 + 0.21 * (i + 1)).map((x) =>
    span([x - 0.022, PODIUM, FLUTED.z1], [x + 0.022, FLUTED.top - 0.3, FLUTED.z1 + 0.014], JOINT),
  ),
  span([FLUTED.x0, FLUTED.top - 0.33, FLUTED.z1], [FLUTED.x1, FLUTED.top - 0.3, FLUTED.z1 + 0.014], JOINT),
];

/** The glazed slot between the stair tower and the main tower, with each floor's edge showing through. */
const slot: Part[] = [
  span([FLUTED.x1, PODIUM, GLASS_LINE], [MAIN.x0, WING_TOP, GLASS_LINE + 0.04], GLASS),
  span([(FLUTED.x1 + MAIN.x0) / 2 - 0.025, PODIUM, GLASS_LINE], [(FLUTED.x1 + MAIN.x0) / 2 + 0.025, WING_TOP, GLASS_LINE + 0.08], FRAME),
  ...Array.from({ length: FLOORS }, (_, floor) => PODIUM + (floor + 1) * FLOOR).map((y) =>
    span([FLUTED.x1, y - 0.06, GLASS_LINE], [MAIN.x0, y + 0.04, GLASS_LINE + 0.1], CONCRETE_SHADE),
  ),
];

/** The east tower and the open frame on its roof. */
const FRAME_TOP = EAST.top + 0.8;
const eastTower: Part[] = [
  ...mass(EAST),
  ...[EAST.x0, EAST.x1 - 0.18].flatMap((x) => [EAST.z0, EAST.z1 - 0.18].map((z) => span([x, EAST.top, z], [x + 0.18, FRAME_TOP, z + 0.18], CONCRETE))),
  span([EAST.x0, FRAME_TOP - 0.16, EAST.z1 - 0.18], [EAST.x1, FRAME_TOP, EAST.z1], CONCRETE),
  span([EAST.x0, FRAME_TOP - 0.16, EAST.z0], [EAST.x1, FRAME_TOP, EAST.z0 + 0.18], CONCRETE),
  ...[EAST.x0, EAST.x1 - 0.18].map((x) => span([x, FRAME_TOP - 0.16, EAST.z0], [x + 0.18, FRAME_TOP, EAST.z1], CONCRETE)),
];

/** The terrace the building stands on: its wall to the road, the stairs, and the car park entrance with its number. */
const stairsEnd = EDGE + STAIRS.steps * STAIRS.tread;
const terrace: Part[] = [
  span([LEFT, 0, GLASS_LINE], [CAR_PARK.x0, PODIUM, EDGE], CONCRETE),
  span([CAR_PARK.x1, 0, GLASS_LINE], [RIGHT, PODIUM, EDGE], CONCRETE),
  span([CAR_PARK.x0, CAR_PARK.height, GLASS_LINE], [CAR_PARK.x1, PODIUM, EDGE], CONCRETE),
  span([LEFT + 0.1, PODIUM, GLASS_LINE], [RIGHT - 0.1, PODIUM + 0.02, EDGE - 0.14], PAVING),
  span([LEFT, PODIUM, EDGE - 0.14], [STAIRS.x0 - STAIRS.cheek, PODIUM + 0.3, EDGE], CONCRETE),
  span([STAIRS.x1 + STAIRS.cheek, PODIUM, EDGE - 0.14], [RIGHT, PODIUM + 0.3, EDGE], CONCRETE),
  ...[LEFT, RIGHT - 0.14].map((x) => span([x, PODIUM, FACE], [x + 0.14, PODIUM + 0.3, EDGE], CONCRETE)),
  span([CAR_PARK.x0, 0, GLASS_LINE], [CAR_PARK.x1, CAR_PARK.height, GLASS_LINE + 0.05], GARAGE),
  span([CAR_PARK.x0, 0, GLASS_LINE], [CAR_PARK.x1, 0.02, EDGE], GARAGE),
  ...[0.6, 1.4].map((dz) => span([CAR_PARK.x0 + 0.3, CAR_PARK.height - 0.015, EDGE - dz - 0.08], [CAR_PARK.x1 - 0.3, CAR_PARK.height, EDGE - dz], LAMP)),
  ...Array.from({ length: STAIRS.steps }, (_, i) => {
    const [z, top] = [EDGE + i * STAIRS.tread, PODIUM - (i + 1) * RISE];
    return [
      span([STAIRS.x0, 0, z], [STAIRS.x1, top, z + STAIRS.tread], PAVING),
      span([STAIRS.x0 - STAIRS.cheek, 0, z], [STAIRS.x0, top + 0.3, z + STAIRS.tread], CONCRETE),
      span([STAIRS.x1, 0, z], [STAIRS.x1 + STAIRS.cheek, top + 0.3, z + STAIRS.tread], CONCRETE),
    ];
  }).flat(),
  span([LEFT, 0, EDGE], [RIGHT, 0.015, stairsEnd + 0.6], PAVING),
  span([CAR_PARK.x0 - 0.3, 0, EDGE], [CAR_PARK.x1 + 0.3, 0.025, stairsEnd + 0.6], COLORS.asphalt),
];

/** The flat roof over the body, the raised roof over the atrium, and the air conditioning. */
const roof: Part[] = [
  span([LEFT + 0.6, WING_TOP, -0.5], [RIGHT - 0.4, WING_TOP + 0.012, GLASS_LINE - 0.2], ROOF),
  span([-6.6, WING_TOP, -5.8], [2, WING_TOP + 0.012, -0.5], ROOF),
  span([-3.2, WING_TOP, -4.6], [3.4, WING_TOP + 0.45, -1], CONCRETE_SHADE),
  ...[4.2, 5.1, 6].map((x) => span([x, WING_TOP, -2.2], [x + 0.6, WING_TOP + 0.4, -1.2], COLORS.white)),
];

/** The face of a tower above the wing roof, with its panel joints, on both sides. */
const upperSides = ({ x0, x1, z0, z1, top }: Tower, from = WING_TOP) => [
  onLeft(x0, joints(z0, z1, from, top)),
  onRight(x1, joints(-z1, -z0, from, top)),
];

const building = mergeGeometries([
  model([plan(PLAN, 0, WING_TOP, CONCRETE), ...roof, ...terrace, ...mainTower, ...flutedTower, ...slot, ...eastTower]),
  model([...WEST.flatMap(mass)]),
  onFront(FACE, [...wing(LEFT, WING.bays, WING.bay, PODIUM), ...wing(MAIN.x1, WING.bays, WING.bay, PODIUM)]),
  onLeft(LEFT, wing(SIDE_END, 5, (GLASS_LINE - SIDE_END) / 5, 0)),
  onFront(TOWER_FACE, [
    ...joints(MAIN.x0, LOBBY.x0, PODIUM, LOBBY.top),
    ...joints(LOBBY.x1, MAIN.x1, PODIUM, LOBBY.top),
    ...joints(MAIN.x0, MAIN.x1, LOBBY.top, MAIN.top),
    ...joints(MAIN.x0, CROWN.x1, MAIN.top, CROWN.top),
    ...slits([MAIN.x0 + 0.35, MAIN.x0 + 0.55, MAIN.x0 + 0.75, entranceX - 0.35], LOBBY.top + 1, CROWN.top),
    ...slits([MAIN.x1 - 0.72, MAIN.x1 - 0.48], LOBBY.top + 1, MAIN.top),
    ...joints(EAST.x0, EAST.x1, PODIUM, EAST.top),
    ...slits([EAST.x0 + 0.35, EAST.x0 + 0.58], PODIUM, EAST.top),
    ...slits([EAST.x1 - 0.5], PODIUM + FLOOR, EAST.top),
  ]),
  ...upperSides(MAIN),
  ...upperSides({ ...MAIN, x1: CROWN.x1, top: CROWN.top }, MAIN.top),
  ...upperSides(FLUTED),
  onLeft(MAIN.x0, slits([1, 1.25], WING_TOP, CROWN.top)),
  onRight(RIGHT, [
    ...joints(-EAST.z1, -EAST.z0, 0, EAST.top),
    ...joints(-EAST.z0, 0.8, 0, WING_TOP),
    ...slits([-2.1, -1.85, 0.2], PODIUM, WING_TOP),
  ]),
  onFront(EDGE, [
    ...joints(LEFT, CAR_PARK.x0, 0, PODIUM, WALL_PANEL),
    ...joints(CAR_PARK.x0, CAR_PARK.x1, CAR_PARK.height, PODIUM, WALL_PANEL),
    ...joints(CAR_PARK.x1, RIGHT, 0, PODIUM, WALL_PANEL),
  ]),
  ...WEST.flatMap((tower) => [
    onFront(tower.z1, [...joints(tower.x0, tower.x1, WING_TOP, tower.top), ...slits([tower.x0 + 0.6, tower.x0 + 0.82], WING_TOP, tower.top)]),
    ...upperSides(tower),
  ]),
]);

/**
 * Building 68, the deanships building (مبنى العمادات), where women collect their gowns. Centred on its own origin, with the front facing +z.
 * `doorsOpen` slides the lobby doors apart, from 0 to 1.
 */
export function Building68({ doorsOpen, ...props }: ThreeElements['group'] & { doorsOpen?: RefObject<number> }) {
  return (
    <group {...props}>
      <Model geometry={building} />
      <SlidingDoors doorway={DOORWAY} glass={GLASS} handle={FRAME} open={doorsOpen} />
      <Sign
        width={3}
        height={0.56}
        lines={[{ text: 'مبنى العمادات 68', size: 0.66, color: COLORS.white }]}
        background={COLORS.deep}
        position={[entranceX, LOBBY.top + 0.45, TOWER_FACE + 0.03]}
      />
      <Sign
        width={0.56}
        height={0.3}
        lines={[{ text: '68', size: 0.8, color: COLORS.night }]}
        background={CONCRETE}
        position={[(CAR_PARK.x0 + CAR_PARK.x1) / 2, CAR_PARK.height + 0.2, EDGE + 0.02]}
      />
    </group>
  );
}
