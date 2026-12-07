import { CylinderGeometry, IcosahedronGeometry, MathUtils, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';

const STONE = '#fdeee3';
const STONE_SHADE = '#e8ccae';
const GLASS = ['#17495a', '#2a7289', '#1f5b6e'];
const LIT = '#ffcf5c';
const FRAME = '#0f323d';
const PAVING = '#f1ebe0';
const FLOWER = '#e83e8c';

const BAY = 1.6;
const PIER = 0.34;
const FLOOR = 1.35;
const FLOORS = 4;
const PARAPET = 1.15;
const HEIGHT = FLOORS * FLOOR + PARAPET;
const RECESS = 0.5;

/** Bays on each face. The real wings are longer. */
const FRONT = 4;
const SIDE = 3;
const RIGHT = 5;
const END_WALL = 1.8;
const LEFT = 8.6;
const DEPTH = 3.4;

/** A block from one corner to the opposite one, which is easier to line up than a centre and a size. */
const span = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], color: string): Part => ({
  shape: box(x1 - x0, y1 - y0, z1 - z0, 0),
  color,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

/** Every face is drawn from x = 0 to the right, looking towards +z, then turned into place. */
const place = (parts: Part[], [x, z]: number[], turn = 0): BufferGeometry => model(parts).rotateY(turn).translate(x, 0, z);

/** Stone piers with recessed windows. Bays listed in `tall` are glass from the ground to the third floor. */
const gridFace = (bays: number, tall: number[] = []): Part[] => {
  const width = bays * BAY;
  const parts = [span([0, FLOORS * FLOOR, -RECESS], [width, HEIGHT, 0], STONE)];
  for (let bay = 0; bay <= bays; bay++) {
    const left = MathUtils.clamp(bay * BAY - PIER / 2, 0, width - PIER);
    parts.push(span([left, 0, -RECESS], [left + PIER, FLOORS * FLOOR, 0], STONE));
  }
  for (let bay = 0; bay < bays; bay++) {
    const [left, right] = [bay * BAY + PIER / 2, (bay + 1) * BAY - PIER / 2];
    const tallFloors = tall.includes(bay) ? FLOORS - 1 : 0;
    if (tallFloors) {
      const top = tallFloors * FLOOR;
      parts.push(span([left, 0, -RECESS], [right, top, -RECESS + 0.05], GLASS[1]));
      for (const x of [1, 2]) parts.push(span([left + (x * (right - left)) / 3 - 0.02, 0, -RECESS], [left + (x * (right - left)) / 3 + 0.02, top, -RECESS + 0.09], FRAME));
      for (let y = FLOOR / 2; y < top; y += FLOOR / 2) parts.push(span([left, y - 0.02, -RECESS], [right, y + 0.02, -RECESS + 0.09], FRAME));
    }
    for (let floor = tallFloors; floor < FLOORS; floor++) {
      const y = floor * FLOOR;
      parts.push(span([left, y, -RECESS], [right, y + FLOOR, -RECESS + 0.05], (bay * 5 + floor * 3) % 13 === 4 ? LIT : GLASS[(bay + floor * 2) % 3]));
      if (floor) parts.push(span([left, y - 0.12, -RECESS], [right, y + 0.3, -0.14], STONE_SHADE));
      parts.push(span([left, y + FLOOR - 0.34, -0.3], [right, y + FLOOR - 0.24, -0.08], STONE));
    }
  }
  return parts;
};

/** Joints between the stone panels on plain walls. */
const joints = (width: number): Part[] => [1, 2, 3, 4, 5, 6].map((row) => span([0, row - 0.02, 0], [width, row + 0.02, 0.015], STONE_SHADE));

/** Small openings in rows, each from the left and bottom given. */
const openings = (x: number, y: number, columns: number, rows: number, width: number, height: number, gap: number): Part[] =>
  Array.from({ length: columns * rows }, (_, i) => {
    const left = x + (i % columns) * (width + gap);
    const bottom = y + Math.floor(i / columns) * (height + gap);
    return span([left, bottom, 0], [left + width, bottom + height, 0.03], FRAME);
  });

const glassDoorway = (x: number, width: number, height: number): Part[] => [
  span([x - 0.1, 0, 0], [x + width + 0.1, height + 0.1, 0.05], STONE_SHADE),
  span([x, 0, 0], [x + width, height, 0.08], GLASS[0]),
  ...[1, 2, 3].map((i) => span([x + (i * width) / 4 - 0.02, 0, 0], [x + (i * width) / 4 + 0.02, height, 0.11], GLASS[1])),
  ...[1, 2, 3].map((i) => span([x, (i * height) / 4 - 0.02, 0], [x + width, (i * height) / 4 + 0.02, 0.11], GLASS[1])),
];

/** The flat wing: small square windows, slits and two tall glass doorways. */
const flatFace: Part[] = [
  ...joints(LEFT),
  span([LEFT - 0.22, 0, 0], [LEFT, HEIGHT, 0.04], FRAME),
  ...[0.75, 5].flatMap((x) => [
    ...openings(x, 4.85, 3, 3, 0.15, 0.15, 0.13),
    ...openings(x, 3.65, 3, 3, 0.15, 0.15, 0.13),
    ...openings(x, 2.2, 3, 1, 0.13, 0.62, 0.17),
    ...openings(x, 0.75, 3, 1, 0.13, 0.62, 0.17),
  ]),
  ...glassDoorway(2.05, 2.4, 2.9),
  ...[3.6, 4.8].flatMap((y) => openings(2.05, y, 9, 1, 0.13, 0.75, 0.152)),
  ...glassDoorway(6.4, 1.5, 2.7),
  ...[3.6, 4.8].flatMap((y) => openings(6.4, y, 5, 1, 0.13, 0.75, 0.21)),
];

const frontWidth = FRONT * BAY;
const sideDepth = SIDE * BAY;
const rightWidth = RIGHT * BAY;
const back = -sideDepth - DEPTH;
const backBays = Math.floor((LEFT - back) / BAY);

/** The corner of the middle block is at the origin. */
const building = mergeGeometries([
  model([
    span([-frontWidth - 0.1, 0, back], [-RECESS, HEIGHT - 0.12, -RECESS], STONE),
    span([-RECESS, 0, back], [rightWidth, HEIGHT - 0.12, -sideDepth - RECESS], STONE),
    span([rightWidth, 0, back], [rightWidth + END_WALL, HEIGHT, -sideDepth], STONE),
    span([-frontWidth - DEPTH + RECESS, 0, back], [-frontWidth, HEIGHT, LEFT], STONE),
    span([-frontWidth - DEPTH, 0, back + backBays * BAY], [-frontWidth, HEIGHT, LEFT], STONE),
    span([-frontWidth - 2.4, HEIGHT, 1.6], [-frontWidth - 1, HEIGHT + 0.4, 3.2], STONE),
    span([rightWidth - 1.8, HEIGHT - 0.12, back + 0.8], [rightWidth - 0.4, HEIGHT + 0.4, back + 2], STONE),
    span([3.1 * BAY + PIER, 0, -sideDepth - RECESS], [3.9 * BAY - PIER / 2, 0.95, -sideDepth - RECESS + 0.1], LIT),
  ]),
  place(gridFace(FRONT, [2, 3]), [-frontWidth, 0]),
  place(gridFace(SIDE, [0, 1]), [0, 0], Math.PI / 2),
  place(gridFace(RIGHT), [0, -sideDepth]),
  place(joints(END_WALL), [rightWidth, -sideDepth]),
  place(joints(DEPTH), [rightWidth + END_WALL, -sideDepth], Math.PI / 2),
  place(joints(DEPTH), [-frontWidth - DEPTH, LEFT]),
  place(flatFace, [-frontWidth, LEFT], Math.PI / 2),
  place(gridFace(backBays), [-frontWidth - DEPTH, back], -Math.PI / 2),
]);

const globe = new IcosahedronGeometry(0.2, 2);
const lamp = (x: number, z: number): Part[] => [
  { shape: new CylinderGeometry(0.045, 0.06, 2.5, 8), color: COLORS.white, position: [x, 1.25, z] },
  { shape: globe, color: COLORS.white, position: [x, 2.65, z] },
];
const bench = (x: number, z: number): Part[] => [
  span([x - 0.65, 0.28, z - 0.22], [x + 0.65, 0.42, z + 0.22], STONE),
  span([x - 0.45, 0, z - 0.16], [x - 0.25, 0.28, z + 0.16], STONE_SHADE),
  span([x + 0.25, 0, z - 0.16], [x + 0.45, 0.28, z + 0.16], STONE_SHADE),
];

const leaves = new IcosahedronGeometry(0.5, 1);
const petals = new IcosahedronGeometry(0.1, 0);
const flowerBush = (x: number, z: number): Part[] => [
  { shape: leaves, color: COLORS.leaf, position: [x, 0.3, z], scale: [1.2, 0.85, 1] },
  ...[0, 1, 2, 3, 4, 5].map((i): Part => ({ shape: petals, color: FLOWER, position: [x + Math.cos(i * 1.9) * 0.4, 0.5 + (i % 3) * 0.1, z + Math.sin(i * 1.9) * 0.34] })),
];

const plaza = model([
  span([-frontWidth, -0.2, -sideDepth], [rightWidth + END_WALL, 0.02, LEFT], PAVING),
  ...[-4.4, -1.6, 1.2, 4, 6.8].map((x) => span([x, 0, -sideDepth], [x + 0.1, 0.035, LEFT], COLORS.white)),
  ...[2.6, 5.4].map((z) => span([-frontWidth, 0, z], [rightWidth + END_WALL, 0.035, z + 0.1], COLORS.white)),
  ...lamp(-3.4, 2.4),
  ...lamp(4.6, -2.2),
  ...bench(-2, 1),
  ...bench(2.8, -3.6),
  ...[-5.4, -4, -2.6, -1.2].flatMap((x) => flowerBush(x, LEFT - 0.5)),
]);

/** Building 57, the Preparatory Year building, with the plaza in front of it. */
export function Building57(props: { position?: [number, number, number] }) {
  return (
    <group {...props}>
      <Model geometry={building} />
      <Model geometry={plaza} castShadow={false} />
      <Sign width={1.7} height={0.8} lines={[{ text: '57', size: 0.85, color: COLORS.white }]} background={COLORS.purple} position={[-0.98, HEIGHT - 0.56, 0.02]} />
    </group>
  );
}
