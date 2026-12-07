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
/** Reference pixels-per-metre of the full-campus 2048 px texture so local crops match stroke & label scale exactly. */
const FULL_CAMPUS_PER_METRE = 2048 / (2 * board.half);

export const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';

/** Soft radial stamp onto a low-res alpha mask canvas (works identically across all browsers without ctx.filter). */
function stampSoft(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, core = 0.52) {
  const g = ctx.createRadialGradient(x, y, r * core, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.58)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Builds an organic feathered alpha mask derived from the actual KFUPM campus buildings, lots, and bus routes,
 * so the map blends organically into the green lawn instead of ending in a square box.
 * Using a wider radius for roads lets the paper dissolve first while roads gently fade out along their tips.
 */
function buildOrganicMask(radiusMetres: number, includeAllRoads: boolean, borderFade: number) {
  const maskSize = 256;
  const mask = document.createElement('canvas');
  mask.width = mask.height = maskSize;
  const ctx = mask.getContext('2d')!;
  const perM = maskSize / (2 * board.half);
  const toMask = (x: number, z: number): [number, number] => [(x + board.half) * perM, (z + board.half) * perM];
  const r = radiusMetres * perM;

  // Stamp over all campus buildings so the built-up core (including Stadium, B60, B54) is 100% solid.
  for (const [, ...outline] of board.buildings) {
    let [sx, sz] = [0, 0];
    for (let i = 0; i < outline.length; i += 2) {
      sx += outline[i];
      sz += outline[i + 1];
    }
    const [mx, mz] = toMask((sx * 2) / outline.length, (sz * 2) / outline.length);
    stampSoft(ctx, mx, mz, r * 0.92);
  }

  // Stamp over every graduate parking lot and bus route so P71, P1, and all stops stay crisp and fully opaque.
  for (const gender of ['ذكر', 'أنثى'] as const) {
    for (const lot of board.lots[gender]) {
      const [px, pz] = toMask(lot.pin[0], lot.pin[1]);
      stampSoft(ctx, px, pz, r * 1.12, 0.58);
      for (const poly of lot.outlines) {
        for (let i = 0; i < poly.length; i += 4) {
          const [mx, mz] = toMask(poly[i], poly[i + 1]);
          stampSoft(ctx, mx, mz, r * 0.85, 0.55);
        }
      }
    }
    for (const route of board.routes[gender]) {
      for (let i = 0; i < route.path.length; i += 6) {
        const [mx, mz] = toMask(route.path[i], route.path[i + 1]);
        stampSoft(ctx, mx, mz, r * 0.85, 0.55);
      }
    }
  }

  // Keep the stadium + Building 54 area generously solid so the station 7 -> 8 top-down zoom stays 100% opaque.
  const [stX, stZ] = toMask(440.5, -192);
  stampSoft(ctx, stX, stZ, 340 * perM, 0.65);

  // For the outer road layer, extend soft halos slightly along major roads so roads reach past the paper and fade at their tips.
  if (includeAllRoads) {
    for (const [kind, ...line] of board.roads) {
      if (kind > 5) continue;
      for (let i = 0; i < line.length; i += 4) {
        const [mx, mz] = toMask(line[i], line[i + 1]);
        stampSoft(ctx, mx, mz, r * 0.72, 0.35);
      }
    }
  }

  // Subtle safety fade right along the canvas edge so no geometry seam ever shows.
  ctx.globalCompositeOperation = 'destination-out';
  const fade = maskSize * borderFade;
  for (const [x, y] of [[fade, 0], [maskSize - fade, 0], [0, fade], [0, maskSize - fade]]) {
    const gradient = ctx.createLinearGradient(x, y, x && (x === fade ? 0 : maskSize), y && (y === fade ? 0 : maskSize));
    gradient.addColorStop(0, 'rgb(0 0 0 / 0)');
    gradient.addColorStop(0.55, 'rgb(0 0 0 / 0.55)');
    gradient.addColorStop(1, 'rgb(0 0 0 / 1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, maskSize, maskSize);
  }
  return mask;
}

/** Renders a square region of the real OpenStreetMap campus data (`centerM ± halfM`) onto a CanvasTexture. */
function renderMapRegion(size: number, [cx, cz]: MetrePoint, halfM: number, organic: boolean) {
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
  const trace = (ctx: CanvasRenderingContext2D, flat: number[], close: boolean) => {
    ctx.beginPath();
    for (let i = 0; i < flat.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](...at(flat[i], flat[i + 1]));
    if (close) ctx.closePath();
  };
  const areas = (ctx: CanvasRenderingContext2D, shapes: number[][], fill: string, edge?: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = edge ?? fill;
    ctx.lineWidth = 1.5 * densityRatio;
    for (const shape of shapes) {
      if (!inView(shape)) continue;
      trace(ctx, shape, true);
      ctx.fill();
      if (edge) ctx.stroke();
    }
  };
  const drawRoadsAndBuildings = (ctx: CanvasRenderingContext2D) => {
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [color, extra] of [[INK.roadEdge, 3 * densityRatio], [INK.road, 0]] as const) {
      ctx.strokeStyle = color;
      const road = (width: number, line: number[]) => {
        if (!inView(line)) return;
        ctx.lineWidth = width * perMetre + extra;
        trace(ctx, line, false);
        ctx.stroke();
      };
      for (const [kind, ...line] of board.roads) road(ROAD_WIDTHS[kind], line);
      // Roads the buses use on the official map that the map data lacks.
      for (const line of board.missingRoads) road(MISSING_ROAD_WIDTH, line);
    }
    areas(ctx, board.parkings, INK.carPark, INK.roadEdge);
    areas(ctx, board.buildings.map(([, ...outline]) => outline), INK.building, INK.buildingEdge);

    ctx.fillStyle = INK.number;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(19 * densityRatio)}px ${fontFamily()}`;
    for (const [number, ...outline] of board.buildings) {
      if (!number || !inView(outline)) continue;
      let [x, z] = [0, 0];
      for (let i = 0; i < outline.length; i += 2) [x, z] = [x + outline[i], z + outline[i + 1]];
      ctx.fillText(String(number), ...at((x * 2) / outline.length, (z * 2) / outline.length));
    }
  };

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;

  if (organic) {
    // Layer 1: Warm paper + campus greens masked tightly to the organic campus silhouette (no square border).
    context.fillStyle = INK.paper;
    context.fillRect(0, 0, size, size);
    areas(context, board.greens, INK.green);
    const paperMask = buildOrganicMask(145, false, 0.08);
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(paperMask, 0, 0, size, size);
    context.globalCompositeOperation = 'source-over';

    // Layer 2: Roads, parkings, and buildings masked slightly wider so road tips extend past the paper and fade into grass.
    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = inkCanvas.height = size;
    const inkCtx = inkCanvas.getContext('2d')!;
    drawRoadsAndBuildings(inkCtx);
    const roadMask = buildOrganicMask(195, true, 0.05);
    inkCtx.globalCompositeOperation = 'destination-in';
    inkCtx.drawImage(roadMask, 0, 0, size, size);

    context.drawImage(inkCanvas, 0, 0);
  } else {
    context.fillStyle = INK.paper;
    context.fillRect(0, 0, size, size);
    areas(context, board.greens, INK.green);
    drawRoadsAndBuildings(context);

    context.globalCompositeOperation = 'destination-out';
    const fade = size * 0.08;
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

/** The full campus drawn flat with an organic campus mask so the paper dissolves first and road tips fade into the lawn. */
export function drawCampusMap(size: number) {
  return renderMapRegion(size, [0, 0], board.half, true);
}

/** A sharper local render of the stadium + Building 54 area in identical paper/ink tones for the station 7 -> 8 rise. */
export function drawPrecinctMap(size: number, centerBoardM: MetrePoint, halfM: number) {
  return renderMapRegion(size, centerBoardM, halfM, false);
}
