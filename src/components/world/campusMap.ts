import { CanvasTexture, SRGBColorSpace } from 'three';
import board from '@/data/board.json';
import type { MetrePoint } from '@/lib/routes';
import { BRAND, COLORS, mix } from './kit';

/** The printed map's colours: the palette's beige as paper, and quiet shades of it, so only your places stand out. */
export const INK = {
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
/** Reference pixels-per-metre of the full-campus 2048 px texture so local crops match stroke & label scale exactly. */
const FULL_CAMPUS_PER_METRE = 2048 / (2 * board.half);

export const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';

interface MapBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

interface Building57Override {
  outline: number[];
  label: MetrePoint;
}

interface RenderOptions {
  widthPx: number;
  heightPx: number;
  bounds: MapBounds;
  mode: 'slab' | 'precinct' | 'paper';
  fadeShare?: number;
  replaceBuilding57?: Building57Override;
}

/** Renders a rectangular region of the real OpenStreetMap campus data onto an HTMLCanvasElement. */
function renderMapCanvas({ widthPx, heightPx, bounds, mode, fadeShare = 0.08, replaceBuilding57 }: RenderOptions) {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const context = canvas.getContext('2d')!;
  const { x0, z0, x1, z1 } = bounds;
  const perMetreX = widthPx / (x1 - x0);
  const perMetreZ = heightPx / (z1 - z0);
  const perMetre = (perMetreX + perMetreZ) / 2;
  const densityRatio = perMetre / FULL_CAMPUS_PER_METRE;
  const minX = x0 - 60;
  const maxX = x1 + 60;
  const minZ = z0 - 60;
  const maxZ = z1 + 60;

  const inView = (flat: number[]) => {
    for (let i = 0; i < flat.length; i += 2) {
      const x = flat[i];
      const z = flat[i + 1];
      if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) return true;
    }
    return false;
  };
  const at = (x: number, z: number): [number, number] => [(x - x0) * perMetreX, (z - z0) * perMetreZ];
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

  // For the floating 3D map slab, clip cleanly to rounded corners matching the tabletop bezel — 100% crisp, zero smudges.
  const inset = mode === 'slab' ? Math.round(widthPx * 0.012) : 0;
  const cornerR = mode === 'slab' ? Math.round(widthPx * 0.048) : 0;
  if (mode === 'slab') {
    context.save();
    context.beginPath();
    context.roundRect(inset, inset, widthPx - inset * 2, heightPx - inset * 2, cornerR);
    context.clip();
  }

  context.fillStyle = INK.paper;
  context.fillRect(0, 0, widthPx, heightPx);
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

  const buildingShapes: number[][] = [];
  for (const [number, ...outline] of board.buildings) {
    if (replaceBuilding57 && number === 57) continue;
    buildingShapes.push(outline);
  }
  areas(buildingShapes, INK.building, INK.buildingEdge);
  // Give Building 57's replacement footprint a softer sandstone tint closer to the 3D model's roof so its emergence feels seamless.
  if (replaceBuilding57) {
    areas([replaceBuilding57.outline], mix(INK.building, '#fdeee3', 0.45), INK.buildingEdge);
  }

  context.fillStyle = INK.number;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `700 ${Math.round(19 * densityRatio)}px ${fontFamily()}`;
  for (const [number, ...outline] of board.buildings) {
    if (!number || (replaceBuilding57 && number === 57) || !inView(outline)) continue;
    let [x, z] = [0, 0];
    for (let i = 0; i < outline.length; i += 2) [x, z] = [x + outline[i], z + outline[i + 1]];
    context.fillText(String(number), ...at((x * 2) / outline.length, (z * 2) / outline.length));
  }
  if (replaceBuilding57 && inView(replaceBuilding57.outline)) {
    context.fillText('57', ...at(replaceBuilding57.label[0], replaceBuilding57.label[1]));
  }

  if (mode === 'slab') {
    context.restore();
    // Crisp hairline border framing the printed map cleanly inside the cream tabletop bezel.
    context.strokeStyle = mix(BRAND.sand, BRAND.turquoise, 0.35);
    context.lineWidth = Math.max(2, widthPx * 0.0022);
    context.beginPath();
    context.roundRect(inset, inset, widthPx - inset * 2, heightPx - inset * 2, cornerR);
    context.stroke();
  } else if (mode === 'precinct') {
    // Soft outer fade on local transition overlays so far edges blend invisibly into the paper or grass.
    context.globalCompositeOperation = 'destination-out';
    const fadeX = widthPx * fadeShare;
    const fadeY = heightPx * fadeShare;
    const edges: [number, number, number, number][] = [
      [fadeX, 0, 0, 0],
      [widthPx - fadeX, 0, widthPx, 0],
      [0, fadeY, 0, 0],
      [0, heightPx - fadeY, 0, heightPx],
    ];
    for (const [gx0, gy0, gx1, gy1] of edges) {
      const gradient = context.createLinearGradient(gx0, gy0, gx1, gy1);
      gradient.addColorStop(0, 'rgb(0 0 0 / 0)');
      gradient.addColorStop(0.5, 'rgb(0 0 0 / 0.5)');
      gradient.addColorStop(1, 'rgb(0 0 0 / 1)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, widthPx, heightPx);
    }
  }

  return canvas;
}

function toTexture(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Renders a square region of the real OpenStreetMap campus data (`centerM ± halfM`) onto a CanvasTexture. */
function renderMapRegion(size: number, [cx, cz]: MetrePoint, halfM: number, mode: 'slab' | 'precinct') {
  return toTexture(
    renderMapCanvas({
      widthPx: size,
      heightPx: size,
      bounds: { x0: cx - halfM, z0: cz - halfM, x1: cx + halfM, z1: cz + halfM },
      mode,
    }),
  );
}

/** The full campus drawn crisp and solid for the floating 3D architectural map slab. */
export function drawCampusMap(size: number) {
  return renderMapRegion(size, [0, 0], board.half, 'slab');
}

/** A sharper local render of the stadium + Building 54 area in identical paper/ink tones for the station 7 -> 8 rise. */
export function drawPrecinctMap(size: number, centerBoardM: MetrePoint, halfM: number) {
  return renderMapRegion(size, centerBoardM, halfM, 'precinct');
}

/** Campus map printed onto the welcome room's tabletop parchment, replacing Building 57 with the 3D model's footprint. */
export function drawLandingPaperMap(
  widthPx: number,
  heightPx: number,
  bounds: MapBounds,
  replaceBuilding57: Building57Override,
) {
  return toTexture(renderMapCanvas({ widthPx, heightPx, bounds, mode: 'paper', replaceBuilding57 }));
}

const landingSharpCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * High-resolution square render around Building 57 shared between the welcome room and the 3D world at the cut.
 * Caching the 2D canvas guarantees both WebGL contexts sample identical pixels and avoids drawing it twice.
 */
export function drawLandingSharpMap(
  size: number,
  [cx, cz]: MetrePoint,
  halfM: number,
  replaceBuilding57: Building57Override,
) {
  const key = `${size}:${cx}:${cz}:${halfM}`;
  let canvas = landingSharpCanvasCache.get(key);
  if (!canvas) {
    canvas = renderMapCanvas({
      widthPx: size,
      heightPx: size,
      bounds: { x0: cx - halfM, z0: cz - halfM, x1: cx + halfM, z1: cz + halfM },
      mode: 'precinct',
      fadeShare: 0.055,
      replaceBuilding57,
    });
    landingSharpCanvasCache.set(key, canvas);
  }
  return toTexture(canvas);
}
