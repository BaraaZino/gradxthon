import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CanvasTexture, MathUtils, PlaneGeometry, SRGBColorSpace, Vector3, type Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { collegeByCode, shortCollegeName } from '@/lib/data';
import { isWide } from '@/lib/freeArea';
import { seatingPlan, seatZones, zoneOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { COLORS } from '../kit';
import { STADIUM_SCALE } from '../layout';

const WIDTH = 2.1;
const HEIGHT = 1.14;
/** The boards lean back to face the station 9 camera. */
const LEAN = MathUtils.degToRad(37);
/** The ground one board hides from that camera, in metres. */
const HIDDEN = HEIGHT / Math.sin(LEAN) / STADIUM_SCALE;

/** From lower down, such as from your seat, the boards would stand in front of the stage. */
const LOOKING_DOWN = -Math.sin(MathUtils.degToRad(22));
const direction = new Vector3();

interface Board {
  name: string;
  color: string;
  /** The seat zones it names. */
  zones: string[];
  /** Its foot, in metres. */
  x: number;
  z: number;
}

/** One board at the near end of every block: each women's college and degree, and each men's college. It stands clear of the seats if there's room. */
const boards: Board[] = (() => {
  const blocks = new Map<string, typeof seatZones>();
  for (const zone of seatZones) {
    const key = zone.category[0] === 'M' ? zone.collegeCode : zone.zone;
    blocks.set(key, [...(blocks.get(key) ?? []), zone]);
  }
  const graduates = [...blocks.values()].map((zones): Board => {
    const [{ collegeCode, category, z0 }] = zones;
    const college = collegeByCode(collegeCode);
    const end = Math.max(...zones.map(({ x1 }) => x1));
    const lane = (category[0] === 'M' ? seatingPlan.eastLaneMenX : seatingPlan.eastLaneWomenX) - 0.9;
    const next = Math.min(lane, ...seatZones.filter((other) => other.category === category && other.x0 > end).map(({ x0 }) => x0));
    // Women's blocks stand in rows, and a small block's board lines up with the rest of its row.
    const z1 = Math.max(...seatZones.filter((other) => other.category === category && other.z0 === z0).map((other) => other.z1));
    return {
      name: college ? shortCollegeName(college.name) : collegeCode,
      color: college?.color ?? COLORS.white,
      zones: zones.map(({ zone }) => zone),
      x: Math.min(end + 0.3 + HIDDEN, next - 0.3),
      z: (z0 + z1) / 2,
    };
  });
  // The women's rows are close together and close to the first men's row. There is grass to the north, so their boards move that way.
  for (const board of graduates) board.z -= { FB: 1.7, FG: 0.6 }[board.zones[0].split('-')[1]] ?? 0;
  const [northernMen] = graduates.filter(({ zones }) => zones.length > 1).sort((a, b) => a.z - b.z);
  northernMen.z += 1.6;
  return [
    ...graduates,
    { name: 'كبار الشخصيات', color: COLORS.white, zones: [], x: -30.6, z: 0 },
    { name: 'هيئة التدريس', color: COLORS.white, zones: [], x: -36.5, z: 30.8 },
  ];
})();

const COLUMNS = 4;
const ROWS = Math.ceil(boards.length / COLUMNS);
const CELL = { width: 384, height: Math.round((384 * HEIGHT) / WIDTH) };

/** All boards in one mesh. Each shows its own part of one shared picture. */
export const boardsGeometry = mergeGeometries(
  boards.map(({ x, z }, i) => {
    const board = new PlaneGeometry(WIDTH, HEIGHT).translate(0, HEIGHT / 2, 0).rotateX(-LEAN).rotateY(Math.PI / 2);
    const { uv } = board.attributes;
    for (let corner = 0; corner < uv.count; corner++) {
      uv.setXY(corner, ((i % COLUMNS) + uv.getX(corner)) / COLUMNS, 1 - (Math.floor(i / COLUMNS) + 1 - uv.getY(corner)) / ROWS);
    }
    return board.translate(x * STADIUM_SCALE, 0.2, z * STADIUM_SCALE);
  }),
);

/** The place in `boardsGeometry` of the board that names a seat zone. Each board has four corners there. */
export const boardOf = (zone: string) => boards.findIndex(({ zones }) => zones.includes(zone));

/** Splits a name into two lines of about the same length. */
function twoLines(name: string) {
  const words = name.split(' ');
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return splits.sort((a, b) => Math.max(...a.map((line) => line.length)) - Math.max(...b.map((line) => line.length)))[0] ?? [name];
}

function drawBoards(yourZone: string | null) {
  const canvas = document.createElement('canvas');
  canvas.width = CELL.width * COLUMNS;
  canvas.height = CELL.height * ROWS;
  const context = canvas.getContext('2d');
  if (context) {
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.direction = 'rtl';
    context.font = `600 ${CELL.height * 0.4}px ${getComputedStyle(document.body).fontFamily}`;
    context.strokeStyle = COLORS.night;
    context.lineWidth = 5;
    boards.forEach(({ name, color, zones }, i) => {
      const yours = yourZone !== null && zones.includes(yourZone);
      const left = (i % COLUMNS) * CELL.width;
      const top = Math.floor(i / COLUMNS) * CELL.height;
      context.fillStyle = yours ? COLORS.gold : COLORS.deep;
      context.fillRect(left, top, CELL.width, CELL.height);
      context.fillStyle = color;
      context.fillRect(left, top + CELL.height * 0.9, CELL.width, CELL.height * 0.1);
      context.fillStyle = yours ? COLORS.night : COLORS.white;
      twoLines(name).forEach((line, row) => {
        const text = [line, left + CELL.width / 2, top + CELL.height * (0.25 + row * 0.4), CELL.width * 0.92] as const;
        context.fillText(...text);
        // From far away, dark letters on gold look thinner than white ones on petrol.
        if (yours) context.strokeText(...text);
      });
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The name of every block of seats, so colour is never the only way to tell them apart. They are too small to read on a phone, which shows only yours: see `SeatLabel`. */
export function BlockNames({ profile }: { profile: Profile | null }) {
  const mesh = useRef<Mesh>(null);
  const yourZone = profile && zoneOf(profile);
  const texture = useMemo(() => drawBoards(yourZone), [yourZone]);

  useFrame(({ camera, size }) => {
    if (mesh.current) mesh.current.visible = isWide(size.width) && camera.getWorldDirection(direction).y < LOOKING_DOWN;
  });

  return (
    <mesh ref={mesh} name="block-names" geometry={boardsGeometry}>
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}
