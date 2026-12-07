import type { ThreeElements } from '@react-three/fiber';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';

const CONCRETE = '#f7e7c6';
const CONCRETE_SHADE = '#e2c9a0';
const GLASS = '#173f4c';
const FRAME = '#0f323d';
const PAVING = '#f3ead6';

/**
 * The real building is a large wedge of beige precast concrete, four floors over a basement.
 * Its look comes from plain stair towers with slit windows, stepping up beside long wings of deep ribbon windows.
 * Here one tall tower holds the entrance, with a lower tower and a wing on each side. The entrance is a guess: no photo shows it.
 */
const FLOOR = 1.15;
const FLOORS = 5;
const WING_TOP = FLOORS * FLOOR;
const WINDOW = { bottom: 0.35, height: 0.6 };
/** How far the ribbon windows sit behind the fins and the bands between floors. */
const RECESS = 0.45;
const FIN = 0.22;
const BAY = 1.5;
const WING = 4 * BAY;
const SIDE_TOWER = { width: 1.6, height: 6.8, slot: 0.45 };
const MAIN_TOWER = { width: 3.6, height: 7.8 };
const ENTRANCE = { width: 2.2, height: 2.5, depth: 1.6 };

const WIDTH = 2 * WING + SIDE_TOWER.width + MAIN_TOWER.width;
const BACK = -5;
const TOWER_FRONT = 5;
const WING_FRONT = 4.3;

/** Left to right along the front: a wing, the lower tower, the tower with the entrance, then the other wing. */
const wingLeft = -WIDTH / 2;
const sideTowerLeft = wingLeft + WING;
const mainTowerLeft = sideTowerLeft + SIDE_TOWER.width;
const wingRight = mainTowerLeft + MAIN_TOWER.width;
const entranceX = mainTowerLeft + MAIN_TOWER.width / 2;

/** A block from one corner to the opposite one. */
const span = ([x0, y0, z0]: number[], [x1, y1, z1]: number[], color: string): Part => ({
  shape: box(x1 - x0, y1 - y0, z1 - z0, 0),
  color,
  position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
});

/** Narrow dark windows in a column, one per floor, on a face at z. */
const slits = (x: number, z: number, from: number, to: number): Part[] =>
  Array.from({ length: Math.floor((to - from) / FLOOR) }, (_, i) => span([x - 0.1, from + i * FLOOR, z], [x + 0.1, from + i * FLOOR + 0.75, z + 0.03], GLASS));

/** A wing of ribbon windows: a dark band on each floor, set back behind concrete bands and fins. */
const wing = (x0: number): Part[] => {
  const x1 = x0 + WING;
  const glass = WING_FRONT - RECESS;
  const parts = [
    span([x0, 0, BACK], [x1, WING_TOP, glass], CONCRETE_SHADE),
    span([x0 - 0.05, WING_TOP, BACK - 0.05], [x1 + 0.05, WING_TOP + 0.3, WING_FRONT + 0.05], CONCRETE),
    span([x0, 0, glass], [x1, WINDOW.bottom, WING_FRONT], CONCRETE),
  ];
  for (let floor = 0; floor < FLOORS; floor++) {
    const bottom = floor * FLOOR + WINDOW.bottom;
    const top = bottom + WINDOW.height;
    parts.push(span([x0, bottom, glass], [x1, top, glass + 0.04], GLASS));
    parts.push(span([x0, top, glass], [x1, Math.min(top + FLOOR - WINDOW.height, WING_TOP), WING_FRONT], CONCRETE));
  }
  for (let bay = 0; bay <= WING / BAY; bay++) {
    const x = Math.min(Math.max(x0 + bay * BAY, x0 + FIN / 2), x1 - FIN / 2);
    parts.push(span([x - FIN / 2, 0, glass], [x + FIN / 2, WING_TOP, WING_FRONT], CONCRETE));
  }
  return parts;
};

/** The lower tower, split down the middle by a tall glazed slot. */
const sideTower = (x0: number): Part[] => {
  const { width, height, slot } = SIDE_TOWER;
  const middle = x0 + width / 2;
  return [
    span([x0, 0, BACK], [x0 + width, height, TOWER_FRONT - 0.4], CONCRETE),
    span([x0, 0, TOWER_FRONT - 0.4], [middle - slot / 2, height, TOWER_FRONT], CONCRETE),
    span([middle + slot / 2, 0, TOWER_FRONT - 0.4], [x0 + width, height, TOWER_FRONT], CONCRETE),
    span([middle - slot / 2, 0.3, TOWER_FRONT - 0.4], [middle + slot / 2, height - 0.5, TOWER_FRONT - 0.36], GLASS),
    span([x0 - 0.05, height, BACK - 0.05], [x0 + width + 0.05, height + 0.2, TOWER_FRONT + 0.05], CONCRETE_SHADE),
  ];
};

/** The tallest tower, with a real opening at its foot: you walk in under the tower, up to the glass doors. */
const mainTower = (x0: number): Part[] => {
  const { width, height } = MAIN_TOWER;
  const x1 = x0 + width;
  const inside = TOWER_FRONT - ENTRANCE.depth;
  const [doorLeft, doorRight] = [entranceX - ENTRANCE.width / 2, entranceX + ENTRANCE.width / 2];
  return [
    span([x0, 0, BACK], [x1, height, inside], CONCRETE),
    span([x0, ENTRANCE.height, inside], [x1, height, TOWER_FRONT], CONCRETE),
    span([x0, 0, inside], [doorLeft, ENTRANCE.height, TOWER_FRONT], CONCRETE),
    span([doorRight, 0, inside], [x1, ENTRANCE.height, TOWER_FRONT], CONCRETE),
    span([doorLeft, 0, inside], [doorRight, ENTRANCE.height - 0.2, inside + 0.06], GLASS),
    ...[1, 2, 3].map((i) => span([doorLeft + (i * ENTRANCE.width) / 4 - 0.03, 0, inside], [doorLeft + (i * ENTRANCE.width) / 4 + 0.03, ENTRANCE.height - 0.2, inside + 0.1], FRAME)),
    span([doorLeft, 0, inside], [doorRight, 0.06, TOWER_FRONT], PAVING),
    span([x0 - 0.05, height, BACK - 0.05], [x1 + 0.05, height + 0.2, TOWER_FRONT + 0.05], CONCRETE_SHADE),
    ...[x0 + 0.55, x1 - 0.55].flatMap((x) => slits(x, TOWER_FRONT, ENTRANCE.height + 1.2, height - 0.4)),
  ];
};

/** Plant on the flat roofs, as the satellite view shows. */
const roof: Part[] = [
  span([wingLeft + 1, WING_TOP + 0.3, BACK + 1], [wingLeft + 3.2, WING_TOP + 0.75, BACK + 2.6], COLORS.white),
  span([wingRight + 2.4, WING_TOP + 0.3, BACK + 1.5], [wingRight + 4.6, WING_TOP + 0.75, BACK + 3.1], COLORS.white),
];

const building = model([
  ...wing(wingLeft),
  ...sideTower(sideTowerLeft),
  ...mainTower(mainTowerLeft),
  ...wing(wingRight),
  ...roof,
  span([-WIDTH / 2, 0, TOWER_FRONT], [WIDTH / 2, 0.06, TOWER_FRONT + 1.2], PAVING),
]);

/** Building 68, the deanships building (مبنى العمادات), where women collect their gowns. Centred on its own origin, with the front facing +z. */
export function Building68(props: ThreeElements['group']) {
  return (
    <group {...props}>
      <Model geometry={building} />
      <Sign
        width={3.3}
        height={0.62}
        lines={[{ text: 'مبنى العمادات 68', size: 0.66, color: COLORS.white }]}
        background={COLORS.deep}
        position={[entranceX, ENTRANCE.height + 0.5, TOWER_FRONT + 0.03]}
      />
    </group>
  );
}
