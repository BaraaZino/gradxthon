import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { collegeByCode, GOWN_ROOM_STATION, satinOf, shortCollegeName, stations, wardrobeOf } from '@/lib/data';
import { freeArea, isWide } from '@/lib/freeArea';
import type { FollowedView, JourneyMotion } from '@/lib/motion';
import type { Piece, Profile, WardrobePiece } from '@/lib/types';
import { ROOM_LIGHT, type Doorway } from '../buildings/doors';
import { FIELD_OF_VIEW } from '../camera';
import { box, BRAND, COLORS, mix, model, Model, Sign, type Part } from '../kit';

/** Stop 0 is the welcome screen, so station i is stop i + 1. */
const STOP = stations.findIndex(({ id }) => id === GOWN_ROOM_STATION) + 1;
/** Seconds to walk in through the doors, or back out. */
const WALK_SECONDS = 2.2;
/** Seconds the camera rests on the building after arriving, before it walks in. */
const ARRIVE_PAUSE = 0.35;
/** A wider lens indoors, so even a phone's half screen holds the whole locker. */
const ROOM_FOV = 55;
/** How quickly the camera settles on a piece, or back on the whole locker. Higher is quicker. */
const GLIDE = 3.4;

/**
 * The gown room, in its own units: the floor is at y = 0, you come in at z = 0 and the room runs back to -depth.
 * A quiet locker room at night, in the ceremony's colours: deep turquoise walls, a near-black floor, rows of lockers that
 * fade into the dark, and one giant open locker against the back wall, lit from inside, with your whole outfit in it.
 * The college colour appears only on your own stole, as the brand guide asks.
 */
const ROOM = { width: 8, depth: 10, height: 3.9 };
const X0 = -ROOM.width / 2;
const X1 = ROOM.width / 2;
const Z0 = -ROOM.depth;

/** Your locker: its outside, the plinth it stands on, and the lit space inside it. */
const LOCKER = { width: 3, height: 3.5, depth: 0.8, plinth: 0.24, top: 2.98, side: 0.08, back: 0.06 };
const HALF = LOCKER.width / 2;
const INNER = HALF - LOCKER.side;
const FRONT = Z0 + LOCKER.depth;
const BACK = Z0 + LOCKER.back;
const MID = (BACK + FRONT) / 2;
/** The rail the clothes hang from, and the shelf above it for what you wear on your head. */
const RAIL_Y = 2.33;
const SHELF_TOP = 2.5;
/** The doors stand open a little past square, so they frame the locker without hiding it. */
const DOOR = { width: HALF, bottom: 0.16, height: LOCKER.top + 0.02 - 0.16, open: MathUtils.degToRad(100) };
/** The pieces on a display lean back towards you by this much, so you see their tops. */
const DISPLAY_TILT = 0.95;
const SHOES_TILT = 0.3;

const WALL = mix(BRAND.turquoise, BRAND.black, 0.72);
const WALL_LOW = mix(BRAND.turquoise, BRAND.black, 0.8);
const FLOOR = mix(BRAND.turquoise, BRAND.black, 0.9);
const PLANK = mix(BRAND.turquoise, BRAND.black, 0.82);
const CEILING = mix(BRAND.turquoise, BRAND.black, 0.86);
const BRASS = BRAND.yellow;
const DIM_BRASS = mix(BRAND.yellow, BRAND.black, 0.6);
const BODY = mix(BRAND.turquoise, BRAND.black, 0.4);
const BODY_EDGE = mix(BRAND.turquoise, BRAND.black, 0.56);
const DIM_LOCKER = mix(BRAND.turquoise, BRAND.black, 0.75);
const DIM_PLATE = mix(BRAND.beige, BRAND.black, 0.7);
/** Inside your locker, lit warm: the back palest, the sides and shelves a little deeper. */
const INSIDE = mix(BRAND.beige, BRAND.sand, 0.18);
const INSIDE_SIDE = mix(BRAND.beige, BRAND.sand, 0.42);
const INSIDE_TOP = mix(BRAND.beige, BRAND.sand, 0.6);
const SHELF = mix(BRAND.sand, BRAND.beige, 0.25);
const WOOD = BRAND.sand;
const OFF_LIGHT = mix(ROOM_LIGHT, WALL, 0.65);

const WHITE_CLOTH = mix(BRAND.white, BRAND.beige, 0.12);
const WHITE_FOLD = mix(BRAND.white, BRAND.beige, 0.4);
const BLACK_FOLD = mix(COLORS.gown, BRAND.white, 0.07);

/** A block from one corner to the opposite one. */
const span = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], color: string): Part => ({
  shape: box(x1 - x0, y1 - y0, z1 - z0, 0),
  color,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

const rod = (length: number, radius: number, color: string, position: [number, number, number], rotation: [number, number, number] = [0, 0, 0]): Part => ({
  shape: new CylinderGeometry(radius, radius, length, 12),
  color,
  position,
  rotation,
});

/** Walls, floor and ceiling: dark turquoise, a dim brass line at waist height and another under the ceiling. */
function shell(): Part[] {
  const planks = Array.from({ length: Math.floor(ROOM.width / 0.5) - 1 }, (_, i) => X0 + 0.5 * (i + 1));
  return [
    span([X0, -0.04, Z0], [X1, 0, 0], FLOOR),
    ...planks.map((x) => span([x - 0.006, 0, Z0], [x + 0.006, 0.003, 0], PLANK)),
    span([X0, ROOM.height, Z0], [X1, ROOM.height + 0.1, 0], CEILING),
    span([X0, 0, Z0 - 0.1], [X1, ROOM.height, Z0], WALL),
    span([X0 - 0.1, 0, Z0], [X0, ROOM.height, 0], WALL),
    span([X1, 0, Z0], [X1 + 0.1, ROOM.height, 0], WALL),
    span([X0, 0, Z0], [X1, 1, Z0 + 0.02], WALL_LOW),
    span([X0, 0, Z0], [X0 + 0.02, 1, 0], WALL_LOW),
    span([X1 - 0.02, 0, Z0], [X1, 1, 0], WALL_LOW),
    span([X0, 1, Z0], [X1, 1.025, Z0 + 0.035], DIM_BRASS),
    span([X0, 1, Z0], [X0 + 0.035, 1.025, 0], DIM_BRASS),
    span([X1 - 0.035, 1, Z0], [X1, 1.025, 0], DIM_BRASS),
    span([X0, ROOM.height - 0.25, Z0], [X1, ROOM.height - 0.225, Z0 + 0.035], DIM_BRASS),
  ];
}

/** A bank of ordinary lockers, two tiers high, along x from 0 to its length and facing +z. They stand in the dark. */
function bank(length: number) {
  const depth = 0.5;
  const tiers = [
    [0.1, 1.24],
    [1.28, 2.42],
  ];
  const columns = Math.max(1, Math.round(length / 0.46));
  const column = length / columns;
  const parts: Part[] = [span([0, 0, 0], [length, 2.5, depth - 0.02], DIM_LOCKER), span([-0.03, 2.5, 0], [length + 0.03, 2.56, depth + 0.03], BODY_EDGE)];
  for (let c = 0; c < columns; c++) {
    const [a, b] = [c * column, (c + 1) * column];
    for (const [y0, y1] of tiers) {
      parts.push(
        span([a + 0.015, y0 + 0.015, depth - 0.02], [b - 0.015, y1 - 0.015, depth], DIM_LOCKER),
        span([b - 0.09, (y0 + y1) / 2 - 0.08, depth], [b - 0.065, (y0 + y1) / 2 + 0.08, depth + 0.025], DIM_BRASS),
        span([(a + b) / 2 - 0.07, y1 - 0.16, depth], [(a + b) / 2 + 0.07, y1 - 0.09, depth + 0.008], DIM_PLATE),
        ...[0, 1, 2].map((i) => span([a + 0.08, y0 + 0.12 + i * 0.05, depth], [b - 0.13, y0 + 0.135 + i * 0.05, depth + 0.006], WALL_LOW)),
      );
    }
  }
  return model(parts);
}

/** The other lockers: either side of yours on the back wall, and down both side walls, with a bench before the right ones. */
function otherLockers() {
  const gap = 0.45;
  const back = X1 - 0.1 - (HALF + gap);
  const side = 3.4;
  const bench = { x0: X1 - 0.5 - 0.95, x1: X1 - 0.5 - 0.55, z0: Z0 + 1.6, z1: Z0 + 3.6 };
  return [
    bank(back).translate(-X1 + 0.1, 0, Z0),
    bank(back).translate(HALF + gap, 0, Z0),
    bank(side).rotateY(Math.PI / 2).translate(X0, 0, Z0 + 0.7 + side),
    bank(side).rotateY(-Math.PI / 2).translate(X1, 0, Z0 + 0.7),
    model([
      span([bench.x0, 0.42, bench.z0], [bench.x1, 0.48, bench.z1], BODY_EDGE),
      ...[bench.x0 + 0.06, bench.x1 - 0.06].flatMap((x) => [bench.z0 + 0.1, bench.z1 - 0.1].map((z) => span([x - 0.02, 0, z - 0.02], [x + 0.02, 0.42, z + 0.02], DIM_BRASS))),
    ]),
  ];
}

/** Your locker's outside: dark turquoise with brass edging, a frieze for the name plate and a cornice on top. */
const lockerBody = (): Part[] => [
  span([-HALF, 0, Z0], [-INNER, LOCKER.height, FRONT], BODY),
  span([INNER, 0, Z0], [HALF, LOCKER.height, FRONT], BODY),
  span([-INNER, LOCKER.top, Z0], [INNER, LOCKER.height, FRONT], BODY),
  span([-INNER, 0, Z0], [INNER, LOCKER.plinth, FRONT - 0.03], BODY_EDGE),
  span([-HALF - 0.06, LOCKER.height, Z0], [HALF + 0.06, LOCKER.height + 0.07, FRONT + 0.06], BODY_EDGE),
  span([-HALF - 0.03, LOCKER.height - 0.03, FRONT], [HALF + 0.03, LOCKER.height, FRONT + 0.04], BRASS),
  // Brass round the opening.
  span([-INNER - 0.03, LOCKER.plinth, FRONT], [-INNER, LOCKER.top, FRONT + 0.012], BRASS),
  span([INNER, LOCKER.plinth, FRONT], [INNER + 0.03, LOCKER.top, FRONT + 0.012], BRASS),
  span([-INNER - 0.03, LOCKER.top, FRONT], [INNER + 0.03, LOCKER.top + 0.03, FRONT + 0.012], BRASS),
  // Hinges.
  ...[-1, 1].flatMap((side) => [0.5, 1.6, 2.7].map((y) => rod(0.14, 0.022, BRASS, [side * (HALF + 0.01), y, FRONT + 0.01]))),
];

/** One door, hinged at x = 0 and reaching along +x (or -x for the right door), its outer face towards +z when shut. */
function lockerDoor(direction: 1 | -1) {
  const [x0, x1] = direction === 1 ? [0, DOOR.width] : [-DOOR.width, 0];
  const at = (share: number) => x0 + (x1 - x0) * share;
  const [inner, outer] = [0.002, 0.045];
  const parts: Part[] = [
    span([x0, 0, 0], [x1, DOOR.height, 0.04], BODY),
    // Outside: a brass handle and number plate near the free edge.
    span([at(0.9) - 0.015, DOOR.height * 0.42, outer - 0.005], [at(0.9) + 0.015, DOOR.height * 0.58, outer + 0.02], BRASS),
    span([at(0.5) - 0.16, DOOR.height - 0.42, outer - 0.005], [at(0.5) + 0.16, DOOR.height - 0.26, outer], BRASS),
    // Inside: vents at the top and a panel below, edged in brass.
    ...[0, 1, 2, 3].map((i) => span([at(0.18), DOOR.height - 0.3 - i * 0.07, inner - 0.01], [at(0.82), DOOR.height - 0.27 - i * 0.07, inner], BODY_EDGE)),
    span([at(0.14), 0.3, inner - 0.006], [at(0.86), DOOR.height - 0.7, inner], BODY_EDGE),
    span([at(0.14), DOOR.height - 0.71, inner - 0.012], [at(0.86), DOOR.height - 0.69, inner - 0.006], DIM_BRASS),
  ];
  return model(parts)
    .rotateY(-direction * DOOR.open)
    .translate(direction * -HALF, DOOR.bottom, FRONT);
}

/** Where a piece lives in your locker, and what the camera fits when it comes up to it. */
interface Home {
  at: Vector3;
  /** How far it leans back towards you on its display, about x. */
  tilt: number;
  tag: Vector3;
  frame: Frame;
}

interface Frame {
  center: Vector3;
  half: { width: number; height: number };
  /** How far above the piece the camera looks from, in degrees. */
  elevation: number;
}

const HANGING = new Set<Piece>(['bisht', 'thobe', 'gown', 'abaya', 'stole']);
const ON_THE_SHELF = new Set<Piece>(['ghutra', 'agal', 'cap', 'hijab']);
/** The places along the rail and on the shelf, from right to left, as the page reads. */
const RAIL_SLOTS = [0.86, 0, -0.86];
const SHELF_SLOTS = [0.55, -0.55];
/** How long each robe hangs, from the hanger's bar to the hem. */
const ROBES = {
  bisht: { color: COLORS.gown, length: 1.32, hem: 0.52, sleeve: [0.12, 0.19], spread: 0.3, trim: true },
  gown: { color: COLORS.gown, length: 1.36, hem: 0.48, sleeve: [0.09, 0.18], spread: 0.26, trim: false },
  abaya: { color: mix(COLORS.gown, BRAND.black, 0.4), length: 1.6, hem: 0.44, sleeve: [0.07, 0.1], spread: 0.16, trim: false },
  thobe: { color: WHITE_CLOTH, length: 1.62, hem: 0.38, sleeve: [0.06, 0.075], spread: 0.12, trim: false },
} as const;
const SHOULDER = 0.14;
const STOLE_LENGTH = 1;
const STAND_HEIGHT = 0.12;

/** The whole locker from a little way back, name plate and all. A phone's half screen holds just its inside, at a size you can see. */
const OVERVIEW: Frame = { center: new Vector3(0, 1.75, MID), half: { width: 1.72, height: 1.96 }, elevation: 6 };
const OVERVIEW_NARROW: Frame = { center: new Vector3(0, 1.62, MID), half: { width: 1.5, height: 1.5 }, elevation: 6 };

function homesOf(wardrobe: WardrobePiece[]) {
  const homes = new Map<Piece, Home>();
  const rail = wardrobe.filter(({ id }) => HANGING.has(id)).map(({ id }) => id);
  // The stole hangs in the middle, between the robes.
  const robes = rail.filter((id) => id !== 'stole');
  const ordered: Piece[] = rail.includes('stole') ? [...robes.slice(0, 1), 'stole', ...robes.slice(1)] : robes;
  ordered.forEach((id, i) => {
    const x = RAIL_SLOTS[i] ?? 0;
    const length = id === 'stole' ? STOLE_LENGTH : ROBES[id as keyof typeof ROBES].length;
    const drop = SHOULDER + length;
    homes.set(id, {
      at: new Vector3(x, RAIL_Y, MID),
      tilt: 0,
      tag: new Vector3(x + (id === 'stole' ? 0 : 0.17), RAIL_Y - 0.36, MID + (id === 'stole' ? 0.05 : 0.18)),
      frame: { center: new Vector3(x, RAIL_Y - drop / 2, MID), half: { width: id === 'stole' ? 0.36 : 0.64, height: drop / 2 + 0.08 }, elevation: 4 },
    });
  });
  wardrobe
    .filter(({ id }) => ON_THE_SHELF.has(id))
    .forEach(({ id }, i) => {
      const x = SHELF_SLOTS[i] ?? 0;
      const at =
        id === 'agal'
          ? new Vector3(x, 2.9, BACK + 0.05)
          : id === 'cap'
            ? new Vector3(x, SHELF_TOP + STAND_HEIGHT, MID)
            : new Vector3(x, SHELF_TOP + 0.2, MID);
      homes.set(id, {
        at,
        tilt: id === 'agal' ? 0 : id === 'cap' ? 0.4 : DISPLAY_TILT,
        tag: new Vector3(x, SHELF_TOP - 0.065, FRONT - 0.008),
        frame: { center: new Vector3(x, 2.7, id === 'agal' ? BACK + 0.1 : MID), half: { width: 0.38, height: 0.27 }, elevation: 12 },
      });
    });
  if (wardrobe.some(({ id }) => id === 'shoes')) {
    const board = new Vector3(0, 0.3, MID + 0.05);
    homes.set('shoes', {
      at: board.clone().add(new Vector3(0, Math.cos(SHOES_TILT), Math.sin(SHOES_TILT)).multiplyScalar(0.011)),
      tilt: SHOES_TILT,
      tag: new Vector3(0, 0.12, FRONT - 0.02),
      frame: { center: new Vector3(0, 0.36, MID + 0.05), half: { width: 0.36, height: 0.22 }, elevation: 24 },
    });
  }
  return homes;
}

/** Your locker's lit inside: back, sides, shelf, the light strip, and the displays the pieces stand on. Drawn without shading. */
function lockerInside(homes: Map<Piece, Home>): { lit: Part[]; fittings: Part[] } {
  const lit: Part[] = [
    span([-INNER, LOCKER.plinth, Z0], [INNER, LOCKER.top, BACK], INSIDE),
    span([-INNER, LOCKER.plinth, BACK], [-INNER + 0.012, LOCKER.top, FRONT], INSIDE_SIDE),
    span([INNER - 0.012, LOCKER.plinth, BACK], [INNER, LOCKER.top, FRONT], INSIDE_SIDE),
    span([-INNER, LOCKER.top - 0.02, BACK], [INNER, LOCKER.top, FRONT], INSIDE_TOP),
    span([-INNER, LOCKER.plinth - 0.01, BACK], [INNER, LOCKER.plinth, FRONT - 0.03], INSIDE_TOP),
    span([-INNER, SHELF_TOP - 0.04, BACK], [INNER, SHELF_TOP, FRONT - 0.02], SHELF),
    span([-INNER + 0.04, LOCKER.top - 0.035, FRONT - 0.09], [INNER - 0.04, LOCKER.top - 0.02, FRONT - 0.05], ROOM_LIGHT),
    // The shoes' rack, leaning back.
    { shape: box(0.62, 0.02, 0.38, 0), color: SHELF, position: [0, 0.3, MID + 0.05], rotation: [SHOES_TILT, 0, 0] },
  ];
  const fittings: Part[] = [
    span([-INNER, SHELF_TOP - 0.045, FRONT - 0.03], [INNER, SHELF_TOP + 0.005, FRONT - 0.015], BRASS),
    rod(INNER * 2, 0.018, BRASS, [0, RAIL_Y, MID], [0, 0, Math.PI / 2]),
    ...[-1, 1].map((side) => rod(0.06, 0.03, BRASS, [side * (INNER - 0.03), RAIL_Y, MID], [0, 0, Math.PI / 2])),
  ];
  for (const [id, { at, tilt }] of homes) {
    if (id === 'ghutra' || id === 'hijab') {
      const under = at.clone().sub(new Vector3(0, Math.cos(tilt), Math.sin(tilt)).multiplyScalar(0.012));
      lit.push({ shape: box(0.52, 0.02, 0.4, 0), color: SHELF, position: under.toArray(), rotation: [tilt, 0, 0] });
    } else if (id === 'cap') {
      fittings.push(
        { shape: new CylinderGeometry(0.03, 0.04, STAND_HEIGHT, 16), color: BRASS, position: [at.x, SHELF_TOP + STAND_HEIGHT / 2, at.z] },
        { shape: new CylinderGeometry(0.1, 0.1, 0.015, 24), color: BRASS, position: [at.x, SHELF_TOP + 0.008, at.z] },
      );
    } else if (id === 'agal') {
      fittings.push(rod(0.09, 0.01, BRASS, [at.x, at.y, BACK + 0.045], [Math.PI / 2, 0, 0]));
    }
  }
  return { lit, fittings };
}

/** Lights: two brass spotlights on your locker, and the room's other lights, dimmed. Lit parts are drawn without shading. */
function lights(): { lit: Part[]; fittings: Part[] } {
  const lit: Part[] = [];
  const fittings: Part[] = [];
  for (const x of [-2.6, 2.6]) {
    for (const z of [-2.2, -5.2]) {
      lit.push({ shape: new CylinderGeometry(0.2, 0.2, 0.02, 24), color: OFF_LIGHT, position: [x, ROOM.height - 0.01, z] });
      fittings.push({ shape: new CylinderGeometry(0.25, 0.25, 0.02, 24), color: DIM_BRASS, position: [x, ROOM.height - 0.005, z] });
    }
  }
  for (const x of [-0.9, 0.9]) {
    const z = FRONT + 1.3;
    fittings.push(rod(0.3, 0.015, DIM_BRASS, [x, ROOM.height - 0.15, z]), { shape: new CylinderGeometry(0.07, 0.11, 0.22, 16), color: BRASS, position: [x, ROOM.height - 0.38, z], rotation: [-0.6, 0, 0] });
    lit.push({ shape: new CylinderGeometry(0.075, 0.075, 0.01, 16), color: ROOM_LIGHT, position: [x, ROOM.height - 0.48, z - 0.06], rotation: [-0.6, 0, 0] });
  }
  return { lit, fittings };
}

/** A wooden hanger on a brass hook, hooked over the rail at y = 0. */
const hanger = (): Part[] => [
  rod(0.1, 0.006, BRASS, [0, -0.03, 0]),
  ...[-1, 1].map((side): Part => ({ shape: box(0.25, 0.022, 0.026, 0.008), color: WOOD, position: [side * 0.115, -0.12, 0], rotation: [0, 0, side * -0.3] })),
];

/** A robe on its hanger, front to you: the bisht open and edged in gold, the gown, the abaya, or the white thobe. */
function robeModel(kind: keyof typeof ROBES) {
  const { color, length, hem, sleeve, spread, trim } = ROBES[kind];
  const top = -SHOULDER;
  const sleeveLength = 0.6;
  const [zTop, zHem] = [0.17 * 0.34, hem * 0.34];
  const slope = Math.atan((zHem - zTop) / length);
  const parts: Part[] = [
    ...hanger(),
    { shape: new CylinderGeometry(0.17, hem, length, 24), color, position: [0, top - length / 2, 0], scale: [1, 1, 0.34] },
    { shape: box(0.52, 0.1, 0.17, 0.04), color, position: [0, top - 0.03, 0] },
    ...[-1, 1].flatMap((side): Part[] => {
      const [x, y] = [side * (0.26 + (Math.sin(spread) * sleeveLength) / 2), top - 0.03 - (Math.cos(spread) * sleeveLength) / 2];
      const sleevePart: Part = { shape: new CylinderGeometry(sleeve[0], sleeve[1], sleeveLength, 12), color, position: [x, y, 0], rotation: [0, 0, side * spread], scale: [1, 1, 0.6] };
      if (!trim) return [sleevePart];
      const end = [side * (0.26 + Math.sin(spread) * sleeveLength), top - 0.03 - Math.cos(spread) * sleeveLength] as const;
      return [sleevePart, { shape: new CylinderGeometry(sleeve[1] + 0.006, sleeve[1] + 0.006, 0.04, 12), color: COLORS.gold, position: [end[0], end[1] + 0.02, 0], rotation: [0, 0, side * spread], scale: [1, 1, 0.6] }];
    }),
  ];
  if (kind === 'bisht') {
    // Open down the front, edged in gold.
    parts.push(
      ...[-1, 1].map((side): Part => ({
        shape: box(0.035, length * 0.97, 0.012, 0),
        color: COLORS.gold,
        position: [side * (0.05 + hem * 0.12), top - length / 2, (zTop + zHem) / 2 + 0.01],
        rotation: [-slope, 0, side * Math.atan((hem * 0.24) / length)],
      })),
      { shape: box(0.1, length * 0.97, 0.01, 0), color: BLACK_FOLD, position: [0, top - length / 2, (zTop + zHem) / 2 - 0.004], rotation: [-slope, 0, 0] },
    );
  } else if (kind === 'gown') {
    // The gown's facings down the front, a shade lighter.
    parts.push(
      ...[-1, 1].map((side): Part => ({
        shape: box(0.06, length * 0.97, 0.01, 0),
        color: BLACK_FOLD,
        position: [side * (0.06 + hem * 0.1), top - length / 2, (zTop + zHem) / 2 + 0.008],
        rotation: [-slope, 0, side * Math.atan((hem * 0.2) / length)],
      })),
    );
  } else if (kind === 'thobe') {
    // A collar and the placket down the chest.
    parts.push(
      { shape: new CylinderGeometry(0.07, 0.075, 0.06, 16), color: WHITE_CLOTH, position: [0, top + 0.02, 0.01] },
      { shape: box(0.035, 0.34, 0.008, 0), color: WHITE_FOLD, position: [0, top - 0.2, zTop + 0.012], rotation: [-slope, 0, 0] },
    );
  }
  return model(parts);
}

/** The stole on its hanger, both ends hanging in your college's colour. */
const stoleModel = (satin: string) =>
  model([
    ...hanger(),
    { shape: box(0.34, 0.05, 0.05, 0.02), color: satin, position: [0, -0.11, 0] },
    ...[-1, 1].map((side): Part => ({ shape: box(0.13, STOLE_LENGTH, 0.016, 0.005), color: satin, position: [side * 0.09, -0.12 - STOLE_LENGTH / 2, 0.012] })),
  ]);

/** The cap, with its board on top and the gold tassel. It sits on y = 0. */
const capModel = () =>
  model([
    { shape: new CylinderGeometry(0.15, 0.16, 0.09, 24), color: COLORS.gown, position: [0, 0.045, 0] },
    { shape: box(0.46, 0.016, 0.46, 0), color: COLORS.gown, position: [0, 0.098, 0], rotation: [0, Math.PI / 4, 0] },
    { shape: new CylinderGeometry(0.018, 0.018, 0.014, 10), color: COLORS.gold, position: [0, 0.112, 0] },
    { shape: box(0.325, 0.008, 0.008, 0), color: COLORS.gold, position: [0.1625, 0.11, 0] },
    { shape: new CylinderGeometry(0.008, 0.008, 0.12, 6), color: COLORS.gold, position: [0.325, 0.05, 0] },
    { shape: new CylinderGeometry(0.012, 0.03, 0.08, 8), color: COLORS.gold, position: [0.325, -0.03, 0] },
  ]);

/** Cloth folded on a display: the white ghutra with its triangle fold on top, or the black hijab. It lies on y = 0. */
const foldedModel = (white: boolean) =>
  model([
    { shape: box(0.46, 0.035, 0.34, 0.012), color: white ? WHITE_CLOTH : COLORS.gown, position: [0, 0.018, 0] },
    { shape: box(0.42, 0.03, 0.3, 0.01), color: white ? WHITE_FOLD : BLACK_FOLD, position: [0, 0.048, 0] },
    ...(white ? [{ shape: new CylinderGeometry(0.2, 0.2, 0.012, 3), color: WHITE_CLOTH, position: [0, 0.069, 0.02], rotation: [0, Math.PI, 0] } as Part] : []),
  ]);

/** The black agal, its double cord hanging from a peg at y = 0, with its two tassel cords behind. */
const agalModel = () =>
  model([
    { shape: new TorusGeometry(0.115, 0.017, 10, 40), color: COLORS.gown, position: [0, -0.115, 0.02] },
    { shape: new TorusGeometry(0.115, 0.017, 10, 40), color: COLORS.gown, position: [0.012, -0.127, 0.052] },
    ...[-1, 1].map((side) => rod(0.16, 0.006, COLORS.gown, [side * 0.03, -0.3, 0.035])),
  ]);

/** A pair of black formal shoes, toes to you. A man's have a low heel; a woman's are flat. They stand on y = 0. */
const shoesModel = (heeled: boolean) =>
  model(
    [-1, 1].flatMap((side): Part[] => {
      const x = side * 0.09;
      const turn = side * 0.08;
      return [
        { shape: box(0.1, 0.022, 0.27, 0.01), color: COLORS.gown, position: [x, 0.011, 0], rotation: [0, turn, 0] },
        ...(heeled ? [{ shape: box(0.085, 0.03, 0.07, 0.01), color: COLORS.gown, position: [x - Math.sin(turn) * 0.1, 0.03, -0.1], rotation: [0, turn, 0] } as Part] : []),
        { shape: new SphereGeometry(1, 16, 12), color: COLORS.gown, position: [x, 0.03, 0.01], rotation: [0, turn, 0], scale: [0.05, heeled ? 0.05 : 0.036, 0.125] },
      ];
    }),
  );

function pieceModel(id: Piece, satin: string, male: boolean) {
  switch (id) {
    case 'stole':
      return stoleModel(satin);
    case 'cap':
      return capModel();
    case 'ghutra':
      return foldedModel(true);
    case 'hijab':
      return foldedModel(false);
    case 'agal':
      return agalModel();
    case 'shoes':
      return shoesModel(male);
    default:
      return robeModel(id);
  }
}

/** A soft round glow, white in the middle and clear at the edge, for pools of light. */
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

/** Working vectors for the frame loop. There is one gown room at a time. */
const eye = new Vector3();
const target = new Vector3();
const scratch = { a: new Vector3(), b: new Vector3(), c: new Vector3() };

const smoother = (t: number) => MathUtils.smootherstep(t, 0, 1);
const approach = (value: number, goal: number, step: number) => (value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step));

/** The camera's way in: up to the doors while they open, then a step into the light, then into the room up to your locker. */
const DOORS_OPEN = [0.1, 0.36] as const;
const CUT = 0.5;
const flashAt = (p: number) => (p < CUT ? MathUtils.smoothstep(p, 0.3, CUT) : 1 - MathUtils.smoothstep(p, CUT, 0.72));

/** Where the camera stands to see a frame whole, in the part of the screen no card covers, straight on and a little above, with some air round it. */
function viewOf({ center, half, elevation }: Frame, margin: number, width: number, height: number, eyeOut: Vector3, targetOut: Vector3) {
  const area = freeArea(width, height);
  const lensHalf = Math.tan(MathUtils.degToRad(ROOM_FOV / 2));
  const fit = Math.max(half.height / (lensHalf * (area.height / height)), half.width / (lensHalf * (area.width / height)));
  const distance = MathUtils.clamp(fit * margin, 1, ROOM.depth - 0.4);
  const up = MathUtils.degToRad(elevation);
  targetOut.copy(center);
  eyeOut.set(0, Math.sin(up), Math.cos(up)).multiplyScalar(distance).add(center);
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
  /** The building and room, as the data gives them, for the sign on the wall. */
  location: string;
}

/**
 * Station 3, inside: once the camera arrives at the pickup building it walks through the doors into the gown room, up to
 * your locker. Everything you wear on the day hangs or stands in it, from the data, each with its name on a tag. Tap one,
 * here or in the card, and the camera comes up to it; tap it again, or go back, to see the whole locker.
 */
export function GownRoom({ motion, profile, reducedMotion, inside, focus, onFocus, door, doorsRef, outdoorsRef, location }: Props) {
  const invalidate = useThree((state) => state.invalidate);
  const room = useRef<Group>(null);
  const flash = useRef<Mesh>(null);
  const items = useRef(new Map<Piece, Group>());
  const hovered = useRef<Piece | null>(null);

  const male = profile.gender === 'ذكر';
  const satin = satinOf(profile) ?? COLORS.gold;
  const college = collegeByCode(profile.collegeCode);
  const wardrobe = useMemo(() => wardrobeOf(profile.gender), [profile.gender]);
  const homes = useMemo(() => homesOf(wardrobe), [wardrobe]);
  const models = useMemo(() => new Map(wardrobe.map(({ id }) => [id, pieceModel(id, satin, male)])), [wardrobe, satin, male]);
  const { surfaces, glows } = useMemo(() => {
    const fixtures = lights();
    const locker = lockerInside(homes);
    return {
      surfaces: mergeGeometries([
        model([...shell(), ...lockerBody(), ...fixtures.fittings, ...locker.fittings]),
        ...otherLockers(),
        lockerDoor(1),
        lockerDoor(-1),
      ]),
      glows: model([...fixtures.lit, ...locker.lit]),
    };
  }, [homes]);
  const glow = useMemo(() => glowTexture(), []);
  useEffect(() => () => models.forEach((geometry) => geometry.dispose()), [models]);
  useEffect(() => () => [surfaces, glows].forEach((geometry: BufferGeometry) => geometry.dispose()), [surfaces, glows]);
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
  });

  // Leaving the scene puts everything back as it was outside.
  useEffect(
    () => () => {
      if (motion.follow && motion.follow === run.current.follow) motion.followView(null);
      if (outdoorsRef.current) outdoorsRef.current.visible = true;
      doorsRef.current = 0;
      document.body.style.cursor = '';
    },
    [motion, outdoorsRef, doorsRef],
  );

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
        // In the room: from just inside the doorway up to the whole locker, or to the piece you chose. The view stays put.
        const close = chosen ? homes.get(chosen)?.frame : undefined;
        const frame = close ?? (isWide(size.width) ? OVERVIEW : OVERVIEW_NARROW);
        viewOf(frame, close ? 1.25 : 1.1, size.width, size.height, scratch.b, scratch.c);
        const rest = 1 - (p < 1 ? smoother((p - CUT) / (1 - CUT)) : 1);
        const back = scratch.a.copy(scratch.b).sub(scratch.c).normalize();
        scratch.b.addScaledVector(back, 1.8 * rest);
        scratch.b.y += 0.3 * rest;
        scratch.c.y += 0.2 * rest;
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
      item.scale.setScalar(1 + share * 0.04);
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

  return (
    <>
      <group ref={room} position={origin} visible={false}>
        <Model geometry={surfaces} castShadow={false} />
        <mesh geometry={glows}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        {/* Warm light on the floor before your locker, and a glow on the wall behind it. */}
        <mesh position={[0, 0.01, FRONT + 1.3]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[4.8, 4.8]} />
          <meshBasicMaterial map={glow} color={BRAND.yellow} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.9, Z0 + 0.012]}>
          <planeGeometry args={[6.4, 5]} />
          <meshBasicMaterial map={glow} color={ROOM_LIGHT} transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>

        <Sign
          width={1.9}
          height={0.34}
          lines={[{ text: location, size: 0.5, color: BRAND.beige }]}
          background={mix(BRAND.turquoise, BRAND.black, 0.4)}
          position={[X0 + 1.6, 3.05, Z0 + 0.03]}
        />
        {/* Your name on a brass plate above your locker. */}
        {name && (
          <Sign
            width={2.5}
            height={0.36}
            lines={[
              { text: name, size: 0.46, color: COLORS.deep },
              ...(college ? [{ text: shortCollegeName(college.name), size: 0.27, color: COLORS.deep }] : []),
            ]}
            background={BRASS}
            backgroundEnd={mix(BRASS, BRAND.sand, 0.45)}
            position={[0, (LOCKER.top + LOCKER.height) / 2, FRONT + 0.006]}
          />
        )}

        {wardrobe.map(({ id, name: label }) => {
          const home = homes.get(id);
          const geometry = models.get(id);
          if (!home || !geometry) return null;
          const chosen = focus === id;
          return (
            <group key={id}>
              <group
                ref={(group) => void (group ? items.current.set(id, group) : items.current.delete(id))}
                position={home.at}
                rotation-x={home.tilt}
                onClick={pick(id)}
                onPointerOver={point(id)}
                onPointerOut={point(null)}
              >
                <Model geometry={geometry} castShadow={false} />
              </group>
              {/* A brass-edged tag with the piece's name. */}
              <group position={home.tag} onClick={pick(id)} onPointerOver={point(id)} onPointerOut={point(null)}>
                <mesh position-z={-0.002}>
                  <planeGeometry args={[0.45, 0.15]} />
                  <meshBasicMaterial color={BRASS} toneMapped={false} />
                </mesh>
                <Sign width={0.42} height={0.12} lines={[{ text: label, size: 0.58, color: COLORS.deep }]} background={chosen ? BRAND.yellow : BRAND.beige} />
              </group>
            </group>
          );
        })}
      </group>

      <mesh ref={flash} visible={false} renderOrder={1000} frustumCulled={false}>
        <planeGeometry args={[12, 12]} />
        <meshBasicMaterial color={ROOM_LIGHT} transparent opacity={0} depthTest={false} depthWrite={false} fog={false} toneMapped={false} />
      </mesh>
    </>
  );
}
