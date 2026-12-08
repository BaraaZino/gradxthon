import type { ThreeElements } from '@react-three/fiber';
import type { RefObject } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';
import { SlidingDoors, type Doorway } from './doors';

const STONE = '#f6e3bf';
const PANEL = '#ddb985';
const GLASS = '#14424f';
const ROOF = '#fff8ea';
const PAVING = '#f3ead6';

/**
 * The real hall is about 67 x 78 m and three bays tall. Along its front are blank bays, a deep entrance, then four glazed bays.
 * Here the blank part and the depth are shortened, so the entrance and windows stay readable on a phone.
 * We found no photo of the back or the left side, so those repeat the blank panels.
 */
const BAY = 1.5;
const BLANK_BAYS = 5;
const GLAZED_BAYS = 4;
const SIDE_BAYS = 7;
const ENTRANCE = { width: 2.5 * BAY, depth: 1.9, door: 2 };
const WIDTH = (BLANK_BAYS + GLAZED_BAYS) * BAY + ENTRANCE.width;
const DEPTH = SIDE_BAYS * BAY;
const FRONT = DEPTH / 2;
const entranceX = (BLANK_BAYS - GLAZED_BAYS) * (BAY / 2);

/** Heights of the two window rows, then of the frieze above them. */
const TALL = { bottom: 0.3, top: 2.05 };
const SMALL = { bottom: 3.45, top: 4 };
const FRIEZE = { bottom: 4.25, top: 5.65 };
/** How far the stone frame stands out from the panels. */
const RELIEF = 0.14;

type Size = [width: number, height: number, depth: number];

/** A plain block standing at height y. */
const slab = (color: string, [width, height, depth]: Size, x: number, y: number, z: number): Part => ({
  shape: box(width, height, depth, 0),
  color,
  position: [x, y + height / 2, z],
});

/** One part in the middle of each bay along a length. */
const perBay = (bays: number, length: number, make: (x: number) => Part) =>
  Array.from({ length: bays }, (_, i) => make(((i + 0.5) / bays - 0.5) * length));

/** One part at every bay's edge, both ends included. */
const betweenBays = (bays: number, length: number, make: (x: number) => Part) =>
  Array.from({ length: bays + 1 }, (_, i) => make((i / bays - 0.5) * length));

/** A stretch of wall facing +z, with its face at z = 0: a stone frame in front of blank panels or glass. */
const wall = (bays: number, glazed: boolean, length = bays * BAY): Part[] => {
  const frame = (width: number, bottom: number, top: number, x = 0) => slab(STONE, [width, top - bottom, RELIEF], x, bottom, -RELIEF / 2);
  return [
    frame(length, 0, TALL.bottom),
    frame(length, TALL.top, TALL.top + 0.22),
    frame(length, SMALL.bottom - 0.2, SMALL.bottom),
    frame(length, SMALL.top, FRIEZE.bottom),
    ...betweenBays(bays, length, (x) => frame(0.28, 0, FRIEZE.bottom, x)),
    ...perBay(bays, length, (x) => frame(0.2, SMALL.bottom, SMALL.top, x)),
    ...(glazed
      ? [
          ...perBay(bays, length, (x) => frame(0.2, TALL.bottom, TALL.top, x)),
          ...[TALL, SMALL].map(({ bottom, top }) => slab(GLASS, [length, top - bottom, 0.04], 0, bottom, -RELIEF)),
        ]
      : []),
  ];
};

/** The stone between the frieze's tall panels, two panels to a bay. */
const frieze = (bays: number, length = bays * BAY) =>
  betweenBays(bays * 2, length, (x) => slab(STONE, [0.42, FRIEZE.top - FRIEZE.bottom, RELIEF], x, FRIEZE.bottom, RELIEF / 2));

const solid: Part[] = [
  slab(PANEL, [WIDTH - 2 * RELIEF, FRIEZE.bottom, DEPTH - ENTRANCE.depth - RELIEF], 0, 0, (RELIEF - ENTRANCE.depth) / 2),
  ...([[-1, BLANK_BAYS], [1, GLAZED_BAYS]] as const).map(([side, bays]) =>
    slab(PANEL, [bays * BAY - RELIEF, FRIEZE.bottom, ENTRANCE.depth - RELIEF], side * (WIDTH - bays * BAY - RELIEF) / 2, 0, FRONT - (ENTRANCE.depth + RELIEF) / 2),
  ),
  slab(PANEL, [WIDTH, FRIEZE.top - FRIEZE.bottom, DEPTH], 0, FRIEZE.bottom, 0),
  slab(STONE, [WIDTH + 2 * RELIEF, 0.28, DEPTH + 2 * RELIEF], 0, FRIEZE.bottom, 0),
  slab(STONE, [WIDTH + 2 * RELIEF, 0.22, DEPTH + 2 * RELIEF], 0, FRIEZE.top - 0.22, 0),
  slab(STONE, [WIDTH + 0.5, 0.12, DEPTH + 0.5], 0, FRIEZE.bottom, 0),
  slab(STONE, [WIDTH + 0.7, 0.16, DEPTH + 0.7], 0, FRIEZE.top, 0),
];

/** A pale flat roof, with the air conditioning lined up along one edge. */
const roof: Part[] = [
  slab(ROOF, [WIDTH - 1.6, 0.1, DEPTH - 0.4], 0.6, FRIEZE.top + 0.13, 0),
  ...perBay(SIDE_BAYS, DEPTH - 0.6, (z) => slab(COLORS.white, [0.8, 0.45, 1], -WIDTH / 2 + 0.6, FRIEZE.top + 0.13, z)),
];

/** The sliding doors: the middle two of the entrance's four glass bays, standing on the paving. */
const SILL = 0.08;
export const DOORWAY: Doorway = { x: entranceX, bottom: SILL, z: FRONT - ENTRANCE.depth + 0.06, width: ENTRANCE.width / 2, height: ENTRANCE.door - SILL };

/** A real opening: you walk under the balcony that carries the name, up to the glass doors. Centred on x = 0, with the front at z = 0. */
const entrance: Part[] = [
  // Fixed glass in the outer bays below, either side of the doors, and one long window above the balcony.
  ...[-1, 1].map((side) => slab(GLASS, [ENTRANCE.width / 4, ENTRANCE.door, 0.06], (side * 3 * ENTRANCE.width) / 8, 0, -ENTRANCE.depth)),
  slab(GLASS, [ENTRANCE.width, 1, 0.06], 0, 2.75, -ENTRANCE.depth),
  // The stone mullions, but none where the doors meet.
  ...betweenBays(4, ENTRANCE.width, (x) => slab(STONE, [0.1, ENTRANCE.door, 0.12], x, 0, -ENTRANCE.depth)).filter((_, i) => i !== 2),
  ...betweenBays(4, ENTRANCE.width, (x) => slab(STONE, [0.1, 1, 0.12], x, 2.75, -ENTRANCE.depth)),
  slab(STONE, [ENTRANCE.width, 0.2, ENTRANCE.depth], 0, ENTRANCE.door, -ENTRANCE.depth / 2),
  slab(STONE, [ENTRANCE.width, 1.05, 0.3], 0, ENTRANCE.door, -0.15),
  ...perBay(8, ENTRANCE.width - 0.2, (x) => slab(PANEL, [0.24, 0.2, 0.04], x, ENTRANCE.door + 0.1, 0)),
  slab(PAVING, [ENTRANCE.width, 0.08, ENTRANCE.depth], 0, 0, -ENTRANCE.depth / 2),
];

const hall = mergeGeometries([
  model([...solid, ...roof, slab(PAVING, [WIDTH, 0.08, 1.3], 0, 0, FRONT + 0.65)]),
  model(entrance).translate(entranceX, 0, FRONT),
  model(wall(BLANK_BAYS, false)).translate((BLANK_BAYS * BAY - WIDTH) / 2, 0, FRONT),
  model(wall(GLAZED_BAYS, true)).translate((WIDTH - GLAZED_BAYS * BAY) / 2, 0, FRONT),
  model(frieze(WIDTH / BAY)).translate(0, 0, FRONT),
  model([...wall(SIDE_BAYS, true), ...frieze(SIDE_BAYS)]).rotateY(Math.PI / 2).translate(WIDTH / 2, 0, 0),
  model([...wall(SIDE_BAYS, false), ...frieze(SIDE_BAYS)]).rotateY(-Math.PI / 2).translate(-WIDTH / 2, 0, 0),
  model([...wall(11, false, WIDTH), ...frieze(WIDTH / BAY)]).rotateY(Math.PI).translate(0, 0, -FRONT),
]);

/**
 * Building 54, the exhibition hall (مبنى المعارض), where men collect their gowns. Centred on its own origin, with the front facing +z.
 * A pickup building we haven't modelled borrows the same hall under its own `sign`. `doorsOpen` slides its doors apart, from 0 to 1.
 */
export function Building54({ sign = 'مبنى المعارض 54', doorsOpen, ...props }: ThreeElements['group'] & { sign?: string; doorsOpen?: RefObject<number> }) {
  return (
    <group {...props}>
      <Model geometry={hall} />
      <SlidingDoors doorway={DOORWAY} glass={GLASS} handle={STONE} open={doorsOpen} />
      <Sign
        width={3.4}
        height={0.64}
        lines={[{ text: sign, size: 0.7, color: COLORS.white }]}
        background={COLORS.deep}
        position={[entranceX, ENTRANCE.door + 0.69, FRONT + 0.03]}
      />
    </group>
  );
}
