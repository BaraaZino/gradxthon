import { ExtrudeGeometry, Shape } from 'three';
import { BUILDING_60_FRAME, BUILDING_60_PARTS_M } from '@/lib/campusCoord';
import { SCALE, type MetrePoint } from '@/lib/routes';
import { box, type Part } from '../kit';

/**
 * Real exterior materials of KFUPM Building 60 (King Fahd Conference Center — مركز الملك فهد للمؤتمرات),
 * matched from campus photos and satellite imagery: pale warm precast limestone, grooved upper concrete
 * friezes, shaded dark-tinted curtain glazing behind tall square piers, and sunken flat concrete roofs.
 * Kept slightly cooler and quieter than Building 54 so Building 54 stays the clear gathering landmark.
 */
const STONE = '#ebe0cb';
const PANEL = '#d8c5a5';
const RECESS = '#bda785';
const ROOF_DECK = '#ded5c4';
const PAVING = '#e6decb';
const GLASS = '#19323a';
const HVAC = '#e5e3dc';
const HVAC_TOP = '#c9c8c2';

const [OX, OZ] = BUILDING_60_FRAME.origin;
const [SX, SZ] = BUILDING_60_FRAME.spine;
const [TX, TZ] = BUILDING_60_FRAME.cross;
// In Three.js, rotating a box around Y by `RY` maps local +z -> `spine` and local +x -> `-cross`.
const RY = BUILDING_60_FRAME.rotationY;

/** Places a rectilinear architectural part in Building 60's local grid (metres along cross T, up y, along spine S). */
function localBox(
  color: string,
  sizeM: [widthT: number, heightY: number, lengthS: number],
  sM: number,
  tM: number,
  bottomM: number,
): Part {
  const [wT, hY, lS] = sizeM;
  const xm = OX + SX * sM + TX * tM;
  const zm = OZ + SZ * sM + TZ * tM;
  return {
    shape: box(wT * SCALE, hY * SCALE, lS * SCALE, 0),
    color,
    position: [xm * SCALE, (bottomM + hY / 2) * SCALE, zm * SCALE],
    rotation: [0, RY, 0],
  };
}

/** Extrudes an exact OSM sub-polygon of Building 60 between `bottomM` and `bottomM + heightM`. */
function extrudeTier(outline: MetrePoint[], bottomM: number, heightM: number, color: string): Part {
  const shape = new Shape();
  outline.forEach(([x, z], i) => {
    const wx = x * SCALE;
    const wy = -z * SCALE;
    if (i === 0) shape.moveTo(wx, wy);
    else shape.lineTo(wx, wy);
  });
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: heightM * SCALE, bevelEnabled: false }).rotateX(-Math.PI / 2);
  return { shape: geo, color, position: [0, bottomM * SCALE, 0] };
}

/** Shrinks a polygon gently around its centroid so sunken roof decks sit cleanly inside stone parapet rims. */
function insetOutline(outline: MetrePoint[], factor: number): MetrePoint[] {
  const cx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length;
  const cz = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length;
  return outline.map(([x, z]) => [cx + (x - cx) * factor, cz + (z - cz) * factor]);
}

/**
 * Lightweight, true-to-life 3D model of KFUPM Building 60 (King Fahd Conference Center),
 * built onto its exact 6 OSM sub-footprints and returned as `Part[]` to merge into Surroundings
 * at zero extra draw calls. No event signage is added since Building 60 is closed for the ceremony.
 */
export function buildBuilding60Parts(): Part[] {
  const parts: Part[] = [];

  // 1. Exact OSM tiered volumes with stepped heights matching satellite imagery
  for (const part of BUILDING_60_PARTS_M) {
    if (part.role === 'sawtoothNW' || part.role === 'sawtoothSE') {
      // Cascading 1-story sawtooth side wings facing Schools Rd and Building 54
      parts.push(extrudeTier(part.outline, 0, 4.7, PANEL));
      parts.push(extrudeTier(part.outline, 4.7, 0.75, STONE));
      parts.push(extrudeTier(insetOutline(part.outline, 0.87), 5.32, 0.18, ROOF_DECK));
    } else if (part.role === 'neWing') {
      // North-east wing facing the car park & Building 54
      parts.push(extrudeTier(part.outline, 0, 7.6, PANEL));
      parts.push(extrudeTier(part.outline, 7.6, 1.35, STONE));
      parts.push(extrudeTier(insetOutline(part.outline, 0.88), 8.75, 0.24, ROOF_DECK));
    } else if (part.role === 'swColonnade') {
      // South-west mechanical terrace & front lobby wing (stepped down from the central auditorium)
      parts.push(extrudeTier(part.outline, 0, 7.2, PANEL));
      parts.push(extrudeTier(part.outline, 7.2, 1.15, STONE));
      parts.push(extrudeTier(insetOutline(part.outline, 0.88), 8.2, 0.22, ROOF_DECK));
    } else if (part.role === 'auditorium') {
      // Central auditorium base plinth matching the exact footprint
      parts.push(extrudeTier(part.outline, 0, 9.4, PANEL));
      parts.push(extrudeTier(part.outline, 9.4, 0.8, STONE));
      parts.push(extrudeTier(insetOutline(part.outline, 0.9), 10.05, 0.2, ROOF_DECK));
    } else if (part.role === 'canopy') {
      // North-east porte-cochère entrance canopy: open-sided overhanging flat slab on tall square piers
      parts.push(extrudeTier(part.outline, 0, 0.28, PAVING));
      parts.push(extrudeTier(part.outline, 5.2, 1.85, STONE));
      parts.push(extrudeTier(insetOutline(part.outline, 0.84), 6.9, 0.2, ROOF_DECK));
    }
  }

  // 2. Towering central auditorium box (iconic upper level rising ~5.5 m above the surrounding wings)
  const audS = 2.0;
  const audLen = 35.0;
  const audWid = 30.8;
  parts.push(localBox(PANEL, [audWid, 4.4, audLen], audS, 0, 9.8));
  // Crisp projecting horizontal mid-cornice & upper stone parapet framing the sunken flat roof
  parts.push(localBox(STONE, [audWid + 1.0, 0.65, audLen + 1.0], audS, 0, 10.0));
  parts.push(localBox(STONE, [audWid + 0.9, 1.15, audLen + 0.9], audS, 0, 14.1));
  parts.push(localBox(ROOF_DECK, [audWid - 2.0, 0.22, audLen - 2.0], audS, 0, 15.08));
  // Subtle precast vertical relief ribs along all four upper auditorium walls (signature KFUPM concrete detailing)
  for (let i = -5; i <= 5; i++) {
    const sPos = audS + i * 3.0;
    parts.push(localBox(RECESS, [0.45, 3.1, 0.55], sPos, audWid / 2 + 0.1, 10.75));
    parts.push(localBox(RECESS, [0.45, 3.1, 0.55], sPos, -audWid / 2 - 0.1, 10.75));
  }
  for (let i = -4; i <= 4; i++) {
    const tPos = i * 3.2;
    parts.push(localBox(RECESS, [0.55, 3.1, 0.45], audS + audLen / 2 + 0.1, tPos, 10.75));
    parts.push(localBox(RECESS, [0.55, 3.1, 0.45], audS - audLen / 2 - 0.1, tPos, 10.75));
  }

  // 3. North-east porte-cochère piers & deeply recessed dark-tinted lobby glazing facing the car park
  // Canopy spans S: [+32.3, +50.8], T: [-6.6, +4.6]
  for (const sPier of [39.5, 44.8, 49.4]) {
    for (const tPier of [-5.8, 3.8]) {
      parts.push(localBox(STONE, [1.1, 5.2, 1.1], sPier, tPier, 0.25));
    }
  }
  // Recessed dark-glass entrance wall & slim stone mullions under the NE canopy (facing the car park walk)
  parts.push(localBox(GLASS, [11.2, 4.9, 0.45], 34.4, -1.0, 0.25));
  for (const tMul of [-4.6, -2.2, 0.2, 2.6]) {
    parts.push(localBox(STONE, [0.35, 4.9, 0.6], 34.6, tMul, 0.25));
  }
  // Vertical relief ribs along the NE wing fascia & shaded ground-floor dark glass bays on both flanking lobes
  for (const [sFace, tSide] of [
    [38.0, -17.2],
    [37.4, 16.4],
  ] as const) {
    parts.push(localBox(GLASS, [9.2, 3.6, 0.45], sFace, tSide, 0.5));
    for (const dt of [-3.4, 0, 3.4]) {
      parts.push(localBox(STONE, [0.65, 4.2, 0.75], sFace + 0.25, tSide + dt, 0.2));
    }
    for (let i = -2; i <= 2; i++) {
      parts.push(localBox(RECESS, [0.45, 2.0, 0.45], sFace + 0.35, tSide + i * 2.1, 5.1));
    }
  }

  // 4. Stepped-down mechanical terrace immediately SW of the auditorium with two neat rows of HVAC units
  // (Clearly visible in satellite imagery between the auditorium and the SW colonnade)
  parts.push(localBox(STONE, [24.0, 1.35, 13.5], -22.5, 0, 8.2));
  parts.push(localBox(ROOF_DECK, [22.2, 0.2, 11.7], -22.5, 0, 9.4));
  for (const sRow of [-25.6, -19.6]) {
    for (let i = -2; i <= 2; i++) {
      const tUnit = i * 4.0;
      parts.push(localBox(HVAC, [2.4, 1.35, 2.8], sRow, tUnit, 9.55));
      parts.push(localBox(HVAC_TOP, [1.8, 0.2, 2.1], sRow, tUnit, 10.9));
    }
  }

  // 5. South-west front colonnade facade (from campus photos: tall square limestone piers + deep shaded dark glazing)
  parts.push(localBox(GLASS, [31.0, 4.6, 0.5], -42.0, 0.8, 0.3));
  for (let i = -3; i <= 3; i++) {
    parts.push(localBox(STONE, [1.15, 5.4, 1.15], -47.6, 0.8 + i * 5.0, 0.2));
    parts.push(localBox(RECESS, [0.45, 1.8, 0.4], -48.9, 0.8 + i * 4.8, 5.4));
  }

  // 6. Small rooftop mechanical boxes on the Schools Rd sawtooth terrace (from satellite imagery)
  for (const [sBox, tBox] of [
    [-20, 26],
    [-34, 29],
    [-46, 28],
  ] as const) {
    parts.push(localBox(HVAC, [2.1, 1.0, 2.6], sBox, tBox, 5.45));
  }

  return parts;
}
