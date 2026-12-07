import { CanvasTexture, SRGBColorSpace } from 'three';
import board from '@/data/board.json';
import type { MetrePoint } from '@/lib/routes';
import { BRAND, COLORS, mix } from './kit';

/** The printed map's colours: the palette's beige as paper, and quiet shades of it, so only your places stand out. */
const INK = {
  paper: mix(BRAND.beige, BRAND.white, 0.35),
  green: mix(COLORS.lawn, BRAND.beige, 0.5),
  road: BRAND.white,
  roadEdge: mix(BRAND.sand, BRAND.beige, 0.45),
  carPark: mix(BRAND.gray, BRAND.white, 0.45),
  building: mix(BRAND.sand, BRAND.beige, 0.55),
  buildingEdge: mix(BRAND.sand, BRAND.beige, 0.1),
  number: BRAND.turquoise,
};
/** Road widths in metres, by class, as in board.json. */
export const ROAD_WIDTHS = [16, 14, 12, 11, 10, 8, 7, 5, 4];
const MISSING_ROAD_WIDTH = 8;
/** The share of the map's width over which its edge fades into the ground around it. */
const EDGE_FADE = 0.11;
/** Reference pixels-per-metre of the full-campus 2048 px texture so local crops match stroke & label scale exactly. */
const FULL_CAMPUS_PER_METRE = 2048 / (2 * board.half);

export const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';

/** Renders a square region of the real OpenStreetMap campus data (`centerM ± halfM`) onto a CanvasTexture. */
function renderMapRegion(size: number, [cx, cz]: MetrePoint, halfM: number, edgeFade = EDGE_FADE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const perMetre = size / (2 * halfM);
  const densityRatio = perMetre / FULL_CAMPUS_PER_METRE;
  const minX = cx - halfM - 60;
  const maxX = cx + halfM + 60;
  const minZ = cz - halfM - 60;
  const maxZ = cz + halfM + 60;

  const inView = (flat: number[]) => {
    for (let i = 0; i < flat.length; i += 2) {
      const x = flat[i];
      const z = flat[i + 1];
      if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) return true;
    }
    return false;
  };
  const at = (x: number, z: number): [number, number] => [(x - cx + halfM) * perMetre, (z - cz + halfM) * perMetre];
  const trace = (flat: number[], close: boolean) => {
    context.beginPath();
    for (let i = 0; i < flat.length; i += 2) context[i ? 'lineTo' : 'moveTo'](...at(flat[i], flat[i + 1]));
    if (close) context.closePath();
  };
  const areas = (shapes: number[][], fill: string, edge?: string) => {
    context.fillStyle = fill;
    context.strokeStyle = edge ?? fill;
    context.lineWidth = 1.5 * densityRatio;
    for (const shape of shapes) {
      if (!inView(shape)) continue;
      trace(shape, true);
      context.fill();
      if (edge) context.stroke();
    }
  };

  context.fillStyle = INK.paper;
  context.fillRect(0, 0, size, size);
  areas(board.greens, INK.green);
  context.lineCap = context.lineJoin = 'round';
  for (const [color, extra] of [[INK.roadEdge, 3 * densityRatio], [INK.road, 0]] as const) {
    context.strokeStyle = color;
    const road = (width: number, line: number[]) => {
      if (!inView(line)) return;
      context.lineWidth = width * perMetre + extra;
      trace(line, false);
      context.stroke();
    };
    for (const [kind, ...line] of board.roads) road(ROAD_WIDTHS[kind], line);
    // Roads the buses use on the official map that the map data lacks.
    for (const line of board.missingRoads) road(MISSING_ROAD_WIDTH, line);
  }
  areas(board.parkings, INK.carPark, INK.roadEdge);
  areas(board.buildings.map(([, ...outline]) => outline), INK.building, INK.buildingEdge);

  context.fillStyle = INK.number;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `700 ${Math.round(19 * densityRatio)}px ${fontFamily()}`;
  for (const [number, ...outline] of board.buildings) {
    if (!number || !inView(outline)) continue;
    let [x, z] = [0, 0];
    for (let i = 0; i < outline.length; i += 2) [x, z] = [x + outline[i], z + outline[i + 1]];
    context.fillText(String(number), ...at((x * 2) / outline.length, (z * 2) / outline.length));
  }

  // Each side fades out, so the map lies on the lawn without a hard edge.
  if (edgeFade > 0) {
    context.globalCompositeOperation = 'destination-out';
    const fade = size * edgeFade;
    for (const [x, y] of [[fade, 0], [size - fade, 0], [0, fade], [0, size - fade]]) {
      const gradient = context.createLinearGradient(x, y, x && (x === fade ? 0 : size), y && (y === fade ? 0 : size));
      gradient.addColorStop(0, 'rgb(0 0 0 / 0)');
      gradient.addColorStop(0.5, 'rgb(0 0 0 / 0.5)');
      gradient.addColorStop(1, 'rgb(0 0 0 / 1)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The full campus drawn flat, like a printed map: lawns, roads, buildings with their numbers. North is up. */
export function drawCampusMap(size: number) {
  return renderMapRegion(size, [0, 0], board.half, EDGE_FADE);
}

/** A sharper local render of the stadium + Building 54 area in identical paper/ink tones for the station 7 -> 8 rise. */
export function drawPrecinctMap(size: number, centerBoardM: MetrePoint, halfM: number) {
  return renderMapRegion(size, centerBoardM, halfM, 0.08);
}
