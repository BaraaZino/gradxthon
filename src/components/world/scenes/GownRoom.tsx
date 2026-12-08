import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  AdditiveBlending,
  Box3,
  CanvasTexture,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { collegeByCode, GOWN_ROOM_STATION, satinOf, shortCollegeName, stations, wardrobeOf } from '@/lib/data';
import { freeArea, isWide } from '@/lib/freeArea';
import type { FollowedView, JourneyMotion } from '@/lib/motion';
import type { Piece, Profile } from '@/lib/types';
import { ROOM_LIGHT, type Doorway } from '../buildings/doors';
import { FIELD_OF_VIEW } from '../camera';
import { box, BRAND, COLORS, mix, model, type Part, type SignLine } from '../kit';
import { BRASS as BRASS_COLOR, engraving, roomFinishes, roomReflections, WARM } from './finishes';
import { coatHook, garment, tagOf } from './garments';

RectAreaLightUniformsLib.init();

/** Stop 0 is the welcome screen, so station i is stop i + 1. */
const STOP = stations.findIndex(({ id }) => id === GOWN_ROOM_STATION) + 1;
/** Seconds to walk in through the doors, or back out. */
const WALK_SECONDS = 2.2;
/** Seconds the camera rests on the building after arriving, before it walks in. */
const ARRIVE_PAUSE = 0.35;
/** A wider lens indoors, so even a phone's half screen holds the locker. */
const ROOM_FOV = 50;
/** How quickly the camera settles on a piece, or back on the whole locker. Higher is quicker. */
const GLIDE = 3.4;

/**
 * The gown room, in its own units (metres): the floor is at y = 0, you come in at z = 0 and the room runs back to -depth.
 * A quiet locker room at night in the ceremony's colours: deep turquoise walls, a dark polished floor, rows of lacquered
 * lockers in the dark, and one giant open locker against the back wall under warm light, with your whole outfit in it.
 * You see it from its left, at an angle: the long pieces hang side by side along the rail, in the order you put them on,
 * and the small ones hang on hooks inside its right-hand door. The college colour appears only on your own stole.
 */
const ROOM = { width: 12, depth: 11, height: 3.9 };
const X0 = -ROOM.width / 2;
const X1 = ROOM.width / 2;
const Z0 = -ROOM.depth;

/** Your locker: its outside, the plinth it stands on, and the lined space inside it. */
const LOCKER = { width: 3, height: 3.5, depth: 0.85, plinth: 0.24, top: 2.98, side: 0.08, back: 0.06, floor: 0.012 };
const HALF = LOCKER.width / 2;
const INNER = HALF - LOCKER.side;
const FRONT = Z0 + LOCKER.depth;
const BACK = Z0 + LOCKER.back;
const MID = (BACK + FRONT) / 2;
/** The rail the clothes hang from. */
const RAIL_Y = 2.56;
/** The doors: the left one folded right back out of your way, the right one open towards you, with the hooks inside it. */
const DOOR = { width: HALF, bottom: 0.16, height: LOCKER.top + 0.02 - 0.16, thick: 0.045 };
const LEFT_OPEN = MathUtils.degToRad(166);
const RIGHT_OPEN = MathUtils.degToRad(122);
/** How high the hooks are on the door, from its bottom edge, and how far in front of its inside face they hang. */
const HOOK_Y = 2.02;
const HOOK_OUT = 0.072;

/** The long pieces along the rail, from the left, nearest you, in the order you put them on. */
const DRESSING: Piece[] = ['thobe', 'abaya', 'bisht', 'gown', 'stole'];
const RAIL_SLOTS = [-0.94, 0, 0.94];
/** The small pieces on the door, from its hinge outwards, also in the order you put them on. */
const ON_THE_DOOR: Piece[] = ['ghutra', 'hijab', 'agal', 'cap'];
const DOOR_SLOTS = [-0.5, -1.15];

/** The view: from the locker's left, a little above it. Close up, the camera keeps the same angle. */
const AZIMUTH = MathUtils.degToRad(-38);
const ELEVATION = MathUtils.degToRad(9);
const CLOSE_ELEVATION = MathUtils.degToRad(5);

const TAG = { width: 0.27, height: 0.085, thick: 0.005 };

const WALL_COLOR = mix(BRAND.turquoise, BRAND.black, 0.62);
const WALL_LOW = mix(BRAND.turquoise, BRAND.black, 0.72);
const FLOOR = mix(BRAND.turquoise, BRAND.black, 0.86);
const SEAM = mix(BRAND.turquoise, BRAND.black, 0.93);
const CEILING = mix(BRAND.turquoise, BRAND.black, 0.8);
const BODY = mix(BRAND.turquoise, BRAND.black, 0.42);
const BODY_EDGE = mix(BRAND.turquoise, BRAND.black, 0.56);
const DIM_LOCKER = mix(BRAND.turquoise, BRAND.black, 0.62);
const DIM_EDGE = mix(BRAND.turquoise, BRAND.black, 0.72);
const DIM_PLATE = mix(BRAND.beige, BRAND.black, 0.62);
/** The lining inside your locker: light oak boards, the back a touch paler than the sides. */
const LINING = mix(BRAND.beige, BRAND.sand, 0.22);
const LINING_SIDE = mix(BRAND.beige, BRAND.sand, 0.42);
const LINING_SEAM = mix(BRAND.sand, BRAND.black, 0.35);
const OFF_LIGHT = mix(ROOM_LIGHT, WALL_COLOR, 0.7);
const GOLD = BRAND.yellow;

const Y_AXIS = new Vector3(0, 1, 0);

/** The surfaces of the room, sorted by what they are made of. */
interface Sorted {
  lacquer: Part[];
  dimLacquer: Part[];
  brass: Part[];
  dimBrass: Part[];
  matte: Part[];
  floor: Part[];
  lining: Part[];
  glow: Part[];
}
type Kind = keyof Sorted;
const sorted = (): Sorted => ({ lacquer: [], dimLacquer: [], brass: [], dimBrass: [], matte: [], floor: [], lining: [], glow: [] });

/** A block from one corner to the opposite one, its edges eased so they catch the light. */
const span = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], color: string, round = 0): Part => ({
  shape: box(x1 - x0, y1 - y0, z1 - z0, round),
  color,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

const rod = (length: number, radius: number, color: string, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): Part => ({
  shape: new CylinderGeometry(radius, radius, length, 20),
  color,
  position,
  rotation,
});

/** Walls, floor and ceiling: dark turquoise, a dim brass line at waist height, and a polished floor of wide boards. */
function shell(into: Sorted) {
  const boards = Array.from({ length: Math.floor(ROOM.width / 0.6) - 1 }, (_, i) => X0 + 0.6 * (i + 1));
  into.floor.push(span([X0, -0.04, Z0], [X1, 0, 0], FLOOR), ...boards.map((x) => span([x - 0.004, 0, Z0], [x + 0.004, 0.001, 0], SEAM)));
  into.matte.push(
    span([X0, ROOM.height, Z0], [X1, ROOM.height + 0.1, 0], CEILING),
    span([X0, 0, Z0 - 0.1], [X1, ROOM.height, Z0], WALL_COLOR),
    span([X0 - 0.1, 0, Z0], [X0, ROOM.height, 0], WALL_COLOR),
    span([X1, 0, Z0], [X1 + 0.1, ROOM.height, 0], WALL_COLOR),
    span([X0, 0, Z0], [X1, 1, Z0 + 0.02], WALL_LOW),
    span([X0, 0, Z0], [X0 + 0.02, 1, 0], WALL_LOW),
    span([X1 - 0.02, 0, Z0], [X1, 1, 0], WALL_LOW),
  );
  into.dimBrass.push(
    span([X0, 1, Z0], [X1, 1.025, Z0 + 0.035], BRASS_COLOR),
    span([X0, 1, Z0], [X0 + 0.035, 1.025, 0], BRASS_COLOR),
    span([X1 - 0.035, 1, Z0], [X1, 1.025, 0], BRASS_COLOR),
  );
}

/** A bank of ordinary lockers, two tiers high, along x from 0 to its length and facing +z, standing in the dark. */
function bank(length: number) {
  const depth = 0.5;
  const tiers = [
    [0.1, 1.24],
    [1.28, 2.42],
  ];
  const columns = Math.max(1, Math.round(length / 0.46));
  const column = length / columns;
  const lacquer: Part[] = [span([0, 0, 0], [length, 2.5, depth - 0.02], DIM_LOCKER), span([-0.03, 2.5, 0], [length + 0.03, 2.56, depth + 0.03], DIM_EDGE, 0.01)];
  const brass: Part[] = [];
  for (let c = 0; c < columns; c++) {
    const [a, b] = [c * column, (c + 1) * column];
    for (const [y0, y1] of tiers) {
      lacquer.push(
        span([a + 0.012, y0 + 0.012, depth - 0.02], [b - 0.012, y1 - 0.012, depth], DIM_LOCKER, 0.006),
        span([(a + b) / 2 - 0.07, y1 - 0.16, depth], [(a + b) / 2 + 0.07, y1 - 0.09, depth + 0.006], DIM_PLATE),
        ...[0, 1, 2].map((i) => span([a + 0.08, y0 + 0.12 + i * 0.05, depth], [b - 0.13, y0 + 0.132 + i * 0.05, depth + 0.004], DIM_EDGE)),
      );
      brass.push(span([b - 0.09, (y0 + y1) / 2 - 0.08, depth], [b - 0.066, (y0 + y1) / 2 + 0.08, depth + 0.024], BRASS_COLOR, 0.008));
    }
  }
  return { lacquer: model(lacquer), brass: model(brass) };
}

/** The other lockers: either side of yours on the back wall, and down both side walls, with a bench before the right ones. */
function otherLockers() {
  const gap = 0.5;
  const back = X1 - 0.1 - (HALF + gap);
  const side = 4;
  const banks = [
    [bank(back), (g: BufferGeometry) => g.translate(-X1 + 0.1, 0, Z0)],
    [bank(back), (g: BufferGeometry) => g.translate(HALF + gap, 0, Z0)],
    [bank(side), (g: BufferGeometry) => g.rotateY(Math.PI / 2).translate(X0, 0, Z0 + 0.7 + side)],
    [bank(side), (g: BufferGeometry) => g.rotateY(-Math.PI / 2).translate(X1, 0, Z0 + 0.7)],
  ] as const;
  const bench = { x0: X1 - 0.6 - 0.42, x1: X1 - 0.6, z0: Z0 + 1.8, z1: Z0 + 3.9 };
  return {
    lacquer: [...banks.map(([{ lacquer }, place]) => place(lacquer)), model([span([bench.x0, 0.42, bench.z0], [bench.x1, 0.48, bench.z1], DIM_EDGE, 0.015)])],
    brass: [
      ...banks.map(([{ brass }, place]) => place(brass)),
      model([bench.x0 + 0.06, bench.x1 - 0.06].flatMap((x) => [bench.z0 + 0.1, bench.z1 - 0.1].map((z) => rod(0.42, 0.018, BRASS_COLOR, [x, 0.21, z])))),
    ],
  };
}

/** Your locker's outside: lacquered dark turquoise, edged in brass, with a frieze for the name plate and a cornice on top. */
function lockerBody(into: Sorted) {
  into.lacquer.push(
    span([-HALF, 0, Z0], [-INNER, LOCKER.height, FRONT], BODY, 0.01),
    span([INNER, 0, Z0], [HALF, LOCKER.height, FRONT], BODY, 0.01),
    span([-INNER, LOCKER.top, Z0], [INNER, LOCKER.height, FRONT], BODY, 0.01),
    // The plinth stops just under the locker's floor boards: a face shared with them would flicker.
    span([-INNER, 0, Z0], [INNER, LOCKER.plinth - LOCKER.floor - 0.002, FRONT - 0.03], BODY_EDGE, 0.01),
    span([-HALF - 0.06, LOCKER.height, Z0], [HALF + 0.06, LOCKER.height + 0.07, FRONT + 0.06], BODY_EDGE, 0.015),
  );
  into.brass.push(
    span([-HALF - 0.03, LOCKER.height - 0.03, FRONT], [HALF + 0.03, LOCKER.height, FRONT + 0.04], BRASS_COLOR, 0.008),
    // Brass round the opening.
    span([-INNER - 0.03, LOCKER.plinth, FRONT], [-INNER, LOCKER.top, FRONT + 0.012], BRASS_COLOR, 0.004),
    span([INNER, LOCKER.plinth, FRONT], [INNER + 0.03, LOCKER.top, FRONT + 0.012], BRASS_COLOR, 0.004),
    span([-INNER - 0.03, LOCKER.top, FRONT], [INNER + 0.03, LOCKER.top + 0.03, FRONT + 0.012], BRASS_COLOR, 0.004),
    // Hinges.
    ...[-1, 1].flatMap((side) => [0.55, 1.6, 2.65].map((y) => rod(0.16, 0.022, BRASS_COLOR, [side * (HALF + 0.012), y, FRONT + 0.012]))),
  );
}

/** Inside your locker: oak boards lining the back, the sides, the rail on its brackets, and the light strip under the top. */
function lockerInside(into: Sorted) {
  const boards = 20;
  const board = (INNER * 2) / boards;
  for (let i = 0; i < boards; i++) {
    const x = -INNER + i * board;
    into.lining.push(span([x + 0.002, LOCKER.plinth, Z0], [x + board - 0.002, LOCKER.top, BACK], LINING));
  }
  into.lining.push(
    span([-INNER, LOCKER.plinth, Z0 - 0.002], [INNER, LOCKER.top, BACK - 0.004], LINING_SEAM),
    span([-INNER, LOCKER.plinth, BACK], [-INNER + 0.012, LOCKER.top, FRONT], LINING_SIDE),
    span([INNER - 0.012, LOCKER.plinth, BACK], [INNER, LOCKER.top, FRONT], LINING_SIDE),
    span([-INNER, LOCKER.top - 0.02, BACK], [INNER, LOCKER.top, FRONT], LINING_SIDE),
  );
  // The floor: the same oak boards as the back, running on from it to the front, over a dark seam that shows between them.
  const under = LOCKER.plinth - LOCKER.floor;
  for (let i = 0; i < boards; i++) {
    const x = -INNER + i * board;
    into.lining.push(span([x + 0.002, under, BACK], [x + board - 0.002, LOCKER.plinth, FRONT - 0.03], LINING));
  }
  into.lining.push(span([-INNER, under, BACK + 0.002], [INNER, LOCKER.plinth - 0.004, FRONT - 0.032], LINING_SEAM));
  into.glow.push(span([-INNER + 0.05, LOCKER.top - 0.03, MID + 0.08], [INNER - 0.05, LOCKER.top - 0.02, MID + 0.2], ROOM_LIGHT));
  into.brass.push(
    rod(INNER * 2, 0.016, BRASS_COLOR, [0, RAIL_Y, MID], [0, 0, Math.PI / 2]),
    ...[-1, 1].flatMap((side) => [
      rod(0.05, 0.028, BRASS_COLOR, [side * (INNER - 0.025), RAIL_Y, MID], [0, 0, Math.PI / 2]),
      { shape: new CylinderGeometry(0.045, 0.045, 0.012, 24), color: BRASS_COLOR, position: [side * (INNER - 0.006), RAIL_Y, MID], rotation: [0, 0, Math.PI / 2] } as Part,
    ]),
  );
}

/** One door, hinged at x = 0 and reaching along +x (the left door) or -x (the right), its outside towards +z when shut. */
function lockerDoor(direction: 1 | -1, open: number) {
  const [x0, x1] = direction === 1 ? [0, DOOR.width] : [-DOOR.width, 0];
  const at = (share: number) => x0 + (x1 - x0) * share;
  const lacquer: Part[] = [
    span([x0, 0, 0], [x1, DOOR.height, DOOR.thick], BODY, 0.012),
    // Inside: a raised panel, with vents at the top.
    span([at(0.1), 0.25, -0.012], [at(0.9), DOOR.height - 0.55, 0.002], BODY_EDGE, 0.01),
    ...[0, 1, 2, 3].map((i) => span([at(0.2), DOOR.height - 0.3 - i * 0.065, -0.008], [at(0.8), DOOR.height - 0.27 - i * 0.065, 0.002], BODY_EDGE, 0.004)),
  ];
  const brass: Part[] = [
    // Outside: a long handle near the free edge, and a number plate.
    span([at(0.9) - 0.014, DOOR.height * 0.4, DOOR.thick], [at(0.9) + 0.014, DOOR.height * 0.6, DOOR.thick + 0.022], BRASS_COLOR, 0.007),
    span([at(0.5) - 0.16, DOOR.height - 0.42, DOOR.thick], [at(0.5) + 0.16, DOOR.height - 0.26, DOOR.thick + 0.005], BRASS_COLOR, 0.003),
    // Inside: a fine brass line round the panel.
    span([at(0.1), DOOR.height - 0.56, -0.016], [at(0.9), DOOR.height - 0.545, -0.01], BRASS_COLOR, 0.002),
  ];
  const place = (geometry: BufferGeometry) => geometry.rotateY(-direction * open).translate(direction * -HALF, DOOR.bottom, FRONT);
  return { lacquer: place(model(lacquer)), brass: place(model(brass)) };
}

/** A point on the right door, from its own space (hinge at x = 0, the door reaching to -x, inside face at z = 0) into the room's. */
const onRightDoor = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyAxisAngle(Y_AXIS, RIGHT_OPEN).add(new Vector3(HALF, DOOR.bottom, FRONT));

/** Ceiling lamps: the two warm spotlights on your locker, and the room's other lamps, dimmed. */
function lamps(into: Sorted) {
  for (const [x, z] of [
    [-3.2, -2.4],
    [3.2, -2.4],
    [-3.2, -6.2],
    [3.2, -6.2],
  ]) {
    into.glow.push({ shape: new CylinderGeometry(0.2, 0.2, 0.02, 32), color: OFF_LIGHT, position: [x, ROOM.height - 0.012, z] });
    into.dimBrass.push({ shape: new CylinderGeometry(0.25, 0.25, 0.02, 32), color: BRASS_COLOR, position: [x, ROOM.height - 0.006, z] });
  }
  for (const [x, z] of [KEY_LIGHT, DOOR_LIGHT].map(({ position: [x, , z] }) => [x, z])) {
    into.brass.push({ shape: new CylinderGeometry(0.11, 0.09, 0.18, 32, 1, true), color: BRASS_COLOR, position: [x, ROOM.height - 0.09, z] });
    into.glow.push({ shape: new CylinderGeometry(0.085, 0.085, 0.01, 32), color: ROOM_LIGHT, position: [x, ROOM.height - 0.17, z] });
  }
}

const KEY_LIGHT = { position: [-1.7, ROOM.height - 0.18, FRONT + 2.4] as [number, number, number], target: new Vector3(0.2, 1.5, MID) };
const DOOR_LIGHT = { position: [3, ROOM.height - 0.18, FRONT + 2.6] as [number, number, number], target: onRightDoor(-0.8, 1.7, -0.1) };

/** The room's surfaces, one merged mesh per material. */
function roomSurfaces() {
  const parts = sorted();
  shell(parts);
  lockerBody(parts);
  lockerInside(parts);
  lamps(parts);
  const others = otherLockers();
  const left = lockerDoor(1, LEFT_OPEN);
  const right = lockerDoor(-1, RIGHT_OPEN);
  const extra: Partial<Record<Kind, BufferGeometry[]>> = {
    lacquer: [left.lacquer, right.lacquer],
    brass: [left.brass, right.brass],
    dimLacquer: others.lacquer,
    dimBrass: others.brass,
  };
  return (Object.keys(parts) as Kind[]).map((kind) => {
    const geometries = [...(parts[kind].length ? [model(parts[kind])] : []), ...(extra[kind] ?? [])];
    return { kind, geometry: mergeGeometries(geometries) };
  });
}

/** Where a piece hangs: on the rail, or on a hook inside the right door, and where along it. */
function homesOf(pieces: Piece[]) {
  const rail = DRESSING.filter((id) => pieces.includes(id));
  const door = ON_THE_DOOR.filter((id) => pieces.includes(id));
  return new Map<Piece, { on: 'rail' | 'door'; x: number }>([
    ...rail.map((id, i) => [id, { on: 'rail' as const, x: RAIL_SLOTS[i] ?? 0 }] as const),
    ...door.map((id, i) => [id, { on: 'door' as const, x: DOOR_SLOTS[i] ?? -0.75 }] as const),
  ]);
}

/** The views of the whole locker: wide screens take in all of it with the open door; a phone's half screen its inside. */
const OVERVIEW = [
  new Vector3(-HALF, 0.05, FRONT),
  new Vector3(-HALF, LOCKER.height + 0.08, FRONT),
  new Vector3(HALF, LOCKER.height + 0.08, FRONT),
  onRightDoor(-DOOR.width, 0.2),
  onRightDoor(-DOOR.width, DOOR.height),
];
const OVERVIEW_NARROW = [
  new Vector3(-INNER, 0.78, FRONT),
  new Vector3(-INNER, LOCKER.top - 0.05, FRONT),
  new Vector3(INNER, LOCKER.top - 0.05, FRONT),
  onRightDoor(-DOOR.width * 0.85, 1.3),
  onRightDoor(-DOOR.width * 0.85, 2.5),
];

/** Working vectors for the frame loop. There is one gown room at a time. */
const eye = new Vector3();
const target = new Vector3();
const scratch = { a: new Vector3(), b: new Vector3(), c: new Vector3(), forward: new Vector3(), right: new Vector3(), up: new Vector3(), back: new Vector3(), box: new Box3() };

const smoother = (t: number) => MathUtils.smootherstep(t, 0, 1);
const approach = (value: number, goal: number, step: number) => (value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step));

/** The camera's way in: up to the doors while they open, then a step into the light, then into the room up to your locker. */
const DOORS_OPEN = [0.1, 0.36] as const;
const CUT = 0.5;
const flashAt = (p: number) => (p < CUT ? MathUtils.smoothstep(p, 0.3, CUT) : 1 - MathUtils.smoothstep(p, CUT, 0.72));

/** How far the camera can stand from a point, looking along `back` towards it, without leaving the room. */
function reach(from: Vector3, back: Vector3) {
  const bounds = [
    [X0 + 0.35, X1 - 0.35],
    [0.4, ROOM.height - 0.3],
    [Z0 + 1.2, -0.4],
  ];
  let most = Infinity;
  [back.x, back.y, back.z].forEach((step, axis) => {
    if (Math.abs(step) < 1e-6) return;
    const start = [from.x, from.y, from.z][axis];
    const wall = bounds[axis][step > 0 ? 1 : 0];
    most = Math.min(most, (wall - start) / step);
  });
  return Math.max(0.5, most);
}

/**
 * Where the camera stands to see some points whole, from the given angle, in the part of the screen no card covers,
 * with some air round them. Near points look bigger, so each is fitted for its own depth.
 */
function fitView(points: Vector3[], elevation: number, margin: number, width: number, height: number, eyeOut: Vector3, targetOut: Vector3) {
  scratch.box.setFromPoints(points).getCenter(targetOut);
  const { forward, right, up } = scratch;
  forward.set(-Math.sin(AZIMUTH) * Math.cos(elevation), -Math.sin(elevation), -Math.cos(AZIMUTH) * Math.cos(elevation));
  right.set(-forward.z, 0, forward.x).normalize();
  up.crossVectors(right, forward);
  const area = freeArea(width, height);
  const lens = Math.tan(MathUtils.degToRad(ROOM_FOV / 2)) / margin;
  const [tall, wide] = [lens * (area.height / height), lens * (area.width / height)];
  let distance = 1.2;
  for (const point of points) {
    const offset = scratch.a.subVectors(point, targetOut);
    const depth = offset.dot(forward);
    distance = Math.max(distance, Math.abs(offset.dot(right)) / wide - depth, Math.abs(offset.dot(up)) / tall - depth);
  }
  const back = scratch.back.copy(forward).negate();
  eyeOut.copy(targetOut).addScaledVector(back, Math.min(distance, reach(targetOut, back)));
}

/** The eight corners of a box. */
const corners = ({ min, max }: Box3) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z));

/** A soft round glow, white in the middle and clear at the edge, for light on the wall. */
function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

/** A thin cord from one point to another. */
function cordBetween(from: Vector3, to: Vector3) {
  const length = from.distanceTo(to);
  const geometry = new CylinderGeometry(0.0012, 0.0012, length, 6);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(Y_AXIS, to.clone().sub(from).normalize()));
  return geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

interface EngravedProps {
  lines: SignLine[];
  width: number;
  height: number;
  thick: number;
  plate: Material;
  reflections: Texture;
  /** Lit up a little, for the piece you have chosen. */
  lit?: boolean;
}

/** A brass plate with words engraved on its face. */
function Engraved({ lines, width, height, thick, plate, reflections, lit = false }: EngravedProps) {
  const content = JSON.stringify(lines);
  const face = useMemo(() => engraving(JSON.parse(content) as SignLine[], width, height), [content, width, height]);
  const slab = useMemo(() => new RoundedBoxGeometry(width, height, thick, 2, Math.min(thick / 2, 0.006)), [width, height, thick]);
  useEffect(() => () => face.dispose(), [face]);
  useEffect(() => () => slab.dispose(), [slab]);
  return (
    <group>
      <mesh geometry={slab} material={plate} castShadow />
      <mesh position-z={thick / 2 + 0.0004}>
        <planeGeometry args={[width * 0.985, height * 0.95]} />
        <meshStandardMaterial
          map={face}
          metalness={0.8}
          roughness={0.3}
          envMap={reflections}
          envMapIntensity={1}
          emissive={GOLD}
          emissiveIntensity={lit ? 0.3 : 0}
        />
      </mesh>
    </group>
  );
}

interface Props {
  motion: JourneyMotion;
  profile: Profile;
  reducedMotion: boolean;
  /** True while the graduate is at station 3 and hasn't stepped back out to see the building. */
  inside: boolean;
  /** The piece the camera has come up to, if any. */
  focus: Piece | null;
  onFocus: (piece: Piece | null) => void;
  /** The pickup building's front doors, in the scene's units. */
  door: Doorway;
  /** How far the building's doors are open. The room opens them as the camera walks up. */
  doorsRef: RefObject<number>;
  /** Everything outside, hidden once the camera is in the room. */
  outdoorsRef: RefObject<Group | null>;
  /** The building and room, as the data gives them, for the plaque on the wall. */
  location: string;
}

/**
 * Station 3, inside: once the camera arrives at the pickup building it walks through the doors into the gown room, up to
 * your locker. Everything you wear on the day hangs in it, from the data, each with its name on a brass tag. Tap one,
 * here or in the card, and the camera comes up to it; tap it again, or go back, to see the whole locker.
 */
export function GownRoom({ motion, profile, reducedMotion, inside, focus, onFocus, door, doorsRef, outdoorsRef, location }: Props) {
  const invalidate = useThree((state) => state.invalidate);
  const renderer = useThree((state) => state.gl);
  const room = useRef<Group>(null);
  const flash = useRef<Mesh>(null);
  const items = useRef(new Map<Piece, Group>());
  const hovered = useRef<Piece | null>(null);

  const satin = satinOf(profile) ?? COLORS.gold;
  const college = collegeByCode(profile.collegeCode);
  const wardrobe = useMemo(() => wardrobeOf(profile.gender), [profile.gender]);
  const homes = useMemo(() => homesOf(wardrobe.map(({ id }) => id)), [wardrobe]);
  const reflections = useMemo(() => roomReflections(renderer), [renderer]);
  const finishes = useMemo(() => roomFinishes(reflections, satin), [reflections, satin]);
  const surfaces = useMemo(() => roomSurfaces(), []);
  const pieces = useMemo(() => new Map(wardrobe.map(({ id }) => [id, garment(id)])), [wardrobe]);
  const hook = useMemo(() => coatHook(), []);
  const cords = useMemo(() => new Map(wardrobe.map(({ id }) => [id, cordBetween(tagOf(id).tie, tagOf(id).tag.clone().add(new Vector3(0, TAG.height / 2, 0)))])), [wardrobe]);
  const glow = useMemo(() => glowTexture(), []);
  const lights = useMemo(() => ({ key: new Object3D(), door: new Object3D() }), []);
  useEffect(() => () => reflections.dispose(), [reflections]);
  useEffect(() => () => finishes.dispose(), [finishes]);
  useEffect(() => () => surfaces.forEach(({ geometry }) => geometry.dispose()), [surfaces]);
  useEffect(() => () => pieces.forEach((layers) => layers.forEach(({ geometry }) => geometry.dispose())), [pieces]);
  useEffect(() => () => cords.forEach((geometry) => geometry.dispose()), [cords]);
  useEffect(() => () => hook.dispose(), [hook]);
  useEffect(() => () => glow.dispose(), [glow]);

  // Everything the frame loop needs from the latest render, without re-subscribing.
  const latest = useRef({ inside, focus, reducedMotion });
  useEffect(() => {
    latest.current = { inside, focus, reducedMotion };
    invalidate();
  }, [inside, focus, reducedMotion, invalidate]);

  const run = useRef({
    /** 0 outside, 1 in the room. */
    walk: 0,
    /** Set once the camera has arrived and the walk in has begun; cleared when you leave. */
    entering: false,
    /** Seconds the camera has been at rest at this station. */
    settled: 0,
    /** A flash that is fading, after a jump out of the room. */
    flash: 0,
    follow: null as FollowedView | null,
    /** The camera's eye and target in the room, eased towards the view it is going to. */
    eye: new Vector3(),
    target: new Vector3(),
    placed: false,
    hover: new Map<Piece, number>(),
    /** Each piece's corners in the room, measured the first time the camera goes up to it. */
    frames: new Map<Piece, Vector3[]>(),
  });

  // Leaving the scene puts everything back as it was outside.
  useEffect(
    () => () => {
      if (motion.follow && motion.follow === run.current.follow) motion.followView(null);
      motion.setIndoors(0);
      if (outdoorsRef.current) outdoorsRef.current.visible = true;
      doorsRef.current = 0;
      document.body.style.cursor = '';
    },
    [motion, outdoorsRef, doorsRef],
  );

  /** The corners of a piece and its tag, in the room's space. */
  const frameOf = (id: Piece) => {
    const known = run.current.frames.get(id);
    if (known) return known;
    const item = items.current.get(id);
    if (!item || !room.current) return null;
    item.updateWorldMatrix(true, true);
    const points = corners(scratch.box.setFromObject(item)).map((point) => room.current?.worldToLocal(point) ?? point);
    run.current.frames.set(id, points);
    return points;
  };

  useFrame(({ camera, size }, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    const now = run.current;
    const { inside: wanted, focus: chosen, reducedMotion: still } = latest.current;
    const away = Math.abs(motion.current - STOP);
    const arrived = motion.flyingTo === null && away < 0.02;
    now.settled = arrived ? now.settled + delta : 0;
    const lens = camera as PerspectiveCamera;
    const setFollow = (view: FollowedView | null) => {
      if (view || motion.follow === now.follow) motion.followView(view);
      now.follow = view;
    };

    // Leaving the station from inside, by swiping, the ribbon or a flight: jump out through a flash of the room's light.
    // A pull on the journey that has not let go stays under a third of a trip, so it leaves you in the room.
    if (now.walk > 0 && (motion.flyingTo !== null || away > (wanted ? 0.33 : 0.02))) {
      now.walk = 0;
      now.entering = false;
      now.flash = still ? 0 : 1;
      setFollow(motion.flyingTo === null ? { stop: STOP, target: [0, 0, 0], azimuth: 0, elevation: 0, radius: 1, weight: 0 } : null);
    } else if (away > 1.2 && now.walk === 0 && now.flash === 0) {
      now.entering = false;
      if (now.follow) setFollow(null);
      return;
    } else {
      // Once the camera has come to rest at the building, it carries on through the doors.
      if (!wanted) now.entering = false;
      else if (now.walk > 0 || (arrived && (still || now.settled >= ARRIVE_PAUSE))) now.entering = true;
      const goal = now.entering ? 1 : 0;
      now.walk = still ? goal : approach(now.walk, goal, delta / WALK_SECONDS);
    }

    const p = now.walk;
    const indoors = p >= CUT;
    if (room.current) room.current.visible = indoors;
    if (outdoorsRef.current) outdoorsRef.current.visible = !indoors;
    // Indoors, the room's own lamps light everything: the sun and the sky's light go out.
    motion.setIndoors(indoors ? 1 : 0);
    doorsRef.current = MathUtils.smoothstep(p, ...DOORS_OPEN);
    const fov = indoors ? ROOM_FOV : FIELD_OF_VIEW;
    if (lens.fov !== fov) lens.fov = fov;
    if (!indoors) now.placed = false;

    // The camera's path, worked out in the room's units and then placed in the world.
    const toWorld = (point: Vector3) => room.current?.localToWorld(point) ?? point;
    if (p > 0 && room.current) {
      room.current.updateWorldMatrix(true, false);
      if (!indoors) {
        // Up to the doors: a view straight at them, close enough that they fill the screen as they open.
        const mid = door.bottom + door.height / 2 - room.current.position.y;
        target.set(0, mid, -1.2);
        eye.set(0, mid + door.height * 0.08, door.z - room.current.position.z + door.height * 2.4);
        const share = smoother(p / CUT);
        setFollow({ stop: STOP, target: toWorld(target).toArray(), eye: toWorld(eye).toArray(), azimuth: 0, elevation: 0, radius: 2, weight: share, freedom: 1 - share });
      } else {
        // In the room: from a step back up to the whole locker, or to the piece you chose. The view stays put.
        const close = chosen ? frameOf(chosen) : null;
        const points = close ?? (isWide(size.width) ? OVERVIEW : OVERVIEW_NARROW);
        fitView(points, close ? CLOSE_ELEVATION : ELEVATION, close ? 1.22 : 1.08, size.width, size.height, scratch.b, scratch.c);
        const rest = 1 - (p < 1 ? smoother((p - CUT) / (1 - CUT)) : 1);
        if (rest > 0) {
          const back = scratch.a.copy(scratch.b).sub(scratch.c).normalize();
          scratch.b.addScaledVector(back, Math.min(1.6, reach(scratch.b, back)) * rest);
          scratch.b.y += 0.25 * rest;
          scratch.c.y += 0.15 * rest;
        }
        if (!now.placed || still) {
          now.eye.copy(scratch.b);
          now.target.copy(scratch.c);
        } else {
          const ease = 1 - Math.exp(-(p < 1 ? 10 : GLIDE) * delta);
          now.eye.lerp(scratch.b, ease);
          now.target.lerp(scratch.c, ease);
        }
        now.placed = true;
        setFollow({
          stop: STOP,
          target: toWorld(target.copy(now.target)).toArray(),
          eye: toWorld(eye.copy(now.eye)).toArray(),
          azimuth: 0,
          elevation: 0,
          radius: 2,
          weight: 1,
          freedom: 0,
        });
      }
    } else if (now.follow && now.follow.weight === 0 && now.flash < 1) {
      setFollow(null);
    } else if (now.follow && p === 0 && now.follow.weight !== 0) {
      setFollow(null);
    }

    // The light that fills the screen as you step through the doors, held in front of the camera.
    if (!still) now.flash = Math.max(0, now.flash - delta / 0.45);
    const flashShare = still ? 0 : Math.max(flashAt(p), now.flash);
    if (flash.current) {
      flash.current.visible = flashShare > 0.004;
      (flash.current.material as MeshBasicMaterial).opacity = flashShare;
      if (flash.current.visible) {
        flash.current.position.copy(camera.position).addScaledVector(camera.getWorldDirection(scratch.a), 1.3);
        flash.current.parent?.worldToLocal(flash.current.position);
        flash.current.quaternion.copy(camera.quaternion);
      }
    }

    // A piece under the pointer leans out a touch.
    if (!indoors) return;
    for (const [id, item] of items.current) {
      const share = still ? (hovered.current === id ? 1 : 0) : MathUtils.damp(now.hover.get(id) ?? 0, hovered.current === id ? 1 : 0, 12, delta);
      now.hover.set(id, share);
      item.scale.setScalar(1 + share * 0.03);
    }
  }, -2);

  /** A tap on a piece, once you are in the room. A drag that happens to end on one is not a tap. */
  const pick = (id: Piece) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (run.current.walk < 1 || event.delta > 8) return;
    onFocus(focus === id ? null : id);
  };
  const point = (id: Piece | null) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const active = id !== null && run.current.walk >= 1;
    hovered.current = active ? id : null;
    document.body.style.cursor = active ? 'pointer' : '';
    invalidate();
  };

  const origin: [number, number, number] = [door.x, 0.3, door.z - 0.3];
  const name = profile.graduate?.name;
  const { clothes, room: surfacesOf } = finishes;

  /** One piece in its place, with its tag. Pieces on the door are turned to face out of it. */
  const pieceAt = (id: Piece, label: string) => {
    const home = homes.get(id);
    const layers = pieces.get(id);
    const cord = cords.get(id);
    if (!home || !layers || !cord) return null;
    const { tag } = tagOf(id);
    const onDoor = home.on === 'door';
    return (
      <group
        key={id}
        ref={(group) => void (group ? items.current.set(id, group) : items.current.delete(id))}
        position={onDoor ? [home.x, HOOK_Y, -HOOK_OUT] : [home.x, RAIL_Y, MID]}
        rotation-y={onDoor ? Math.PI : 0}
        onClick={pick(id)}
        onPointerOver={point(id)}
        onPointerOut={point(null)}
      >
        {layers.map(({ finish, geometry }) => (
          <mesh key={finish} geometry={geometry} material={clothes[finish]} castShadow receiveShadow />
        ))}
        {onDoor && <mesh geometry={hook} material={surfacesOf.brass} castShadow />}
        <mesh geometry={cord} material={clothes.tassel} />
        <group position={[tag.x, tag.y, tag.z]} rotation-y={onDoor ? 0 : AZIMUTH}>
          <Engraved lines={[{ text: label, size: 0.5 }]} width={TAG.width} height={TAG.height} thick={TAG.thick} plate={surfacesOf.brass} reflections={reflections} lit={focus === id} />
        </group>
      </group>
    );
  };

  return (
    <>
      <group ref={room} position={origin} visible={false}>
        {surfaces.map(({ kind, geometry }) => (
          <mesh key={kind} geometry={geometry} material={surfacesOf[kind]} receiveShadow={kind !== 'glow'} />
        ))}
        {/* A soft warm glow on the wall behind your locker. */}
        <mesh position={[0, 2, Z0 + 0.012]}>
          <planeGeometry args={[7, 5]} />
          <meshBasicMaterial map={glow} color={WARM} transparent opacity={0.1} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>

        {/* The room's light: a dim fill, a warm spotlight on your locker, one on its open door, and the strip inside it. */}
        <hemisphereLight args={[mix(BRAND.turquoise, BRAND.white, 0.2), BRAND.black, 0.32]} />
        <primitive object={lights.key} position={KEY_LIGHT.target} />
        <primitive object={lights.door} position={DOOR_LIGHT.target} />
        <spotLight
          position={KEY_LIGHT.position}
          target={lights.key}
          color={WARM}
          intensity={38}
          angle={0.58}
          penumbra={0.8}
          decay={2}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.015}
          shadow-radius={6}
          shadow-camera-near={0.5}
          shadow-camera-far={10}
        />
        <spotLight position={DOOR_LIGHT.position} target={lights.door} color={WARM} intensity={20} angle={0.5} penumbra={0.85} decay={2} />
        <rectAreaLight args={[WARM, 9, INNER * 2 - 0.1, 0.1]} position={[0, LOCKER.top - 0.035, MID + 0.14]} rotation-x={-Math.PI / 2} />

        <group position={[-HALF - 1.6, 3.05, Z0 + 0.02]}>
          <Engraved lines={[{ text: location, size: 0.46 }]} width={1.7} height={0.3} thick={0.012} plate={surfacesOf.dimBrass} reflections={reflections} />
        </group>
        {/* Your name, engraved on a brass plate above your locker. */}
        {name && (
          <group position={[0, (LOCKER.top + LOCKER.height) / 2 + 0.01, FRONT + 0.008]}>
            <Engraved
              lines={[{ text: name, size: 0.42 }, ...(college ? [{ text: shortCollegeName(college.name), size: 0.24 }] : [])]}
              width={2.45}
              height={0.38}
              thick={0.014}
              plate={surfacesOf.brass}
              reflections={reflections}
            />
          </group>
        )}

        {wardrobe.filter(({ id }) => homes.get(id)?.on === 'rail').map(({ id, name: label }) => pieceAt(id, label))}
        <group position={[HALF, DOOR.bottom, FRONT]} rotation-y={RIGHT_OPEN}>
          {wardrobe.filter(({ id }) => homes.get(id)?.on === 'door').map(({ id, name: label }) => pieceAt(id, label))}
        </group>
      </group>

      <mesh ref={flash} visible={false} renderOrder={1000} frustumCulled={false}>
        <planeGeometry args={[12, 12]} />
        <meshBasicMaterial color={ROOM_LIGHT} transparent opacity={0} depthTest={false} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </>
  );
}

