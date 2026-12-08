import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { CylinderGeometry, ExtrudeGeometry, Group, Shape } from 'three';
import {
  BUILDING_54_M,
  CAR_PARK_54_POLY_M,
  CROSSING_M,
  NEIGHBOR_BUILDINGS_M,
  REAL_ROADS_M,
  UNIVERSITY_GATE_M,
} from '@/lib/campusCoord';
import { transport } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { mToWorld, ROADS_M, SCALE, SIDEWALK_M, STADIUM_GATES, type GateSpec, type MetrePoint } from '@/lib/routes';
import { Building54 } from '../buildings/Building54';
import { buildBuilding60Parts } from '../buildings/Building60';
import { Block, box, BRAND, COLORS, mix, model, Model, Sign, type Part } from '../kit';
import { STADIUM } from '../layout';
import { GroundPath } from '../paths';
import { STADIUM_STAND_TOP } from './stands';

const CAR_COLORS = [
  BRAND.white,
  mix(BRAND.gray, BRAND.white, 0.35),
  mix(BRAND.beige, BRAND.sand, 0.3),
  mix(BRAND.turquoise, BRAND.white, 0.15),
  mix(BRAND.blue, BRAND.gray, 0.3),
  mix(COLORS.asphalt, BRAND.black, 0.25),
];

const ROAD = COLORS.asphalt;
const LINE = COLORS.white;
const LOT = mix(COLORS.asphalt, BRAND.gray, 0.25);
const CURB = mix(BRAND.beige, BRAND.sand, 0.22);
const NEIGHBOR_WALL = mix(BRAND.beige, BRAND.sand, 0.28);
const NEIGHBOR_ROOF = mix(BRAND.beige, BRAND.white, 0.45);

/** Real materials matching Building54.tsx for its rear depth extension. */
const B54_PANEL = '#ddb985';
const B54_STONE = '#f6e3bf';
const B54_ROOF = '#fff8ea';

/** Builds flat road segments following a polyline, in stadium world units. */
function roadParts(points: MetrePoint[], width: number, y: number, dashed = true): Part[] {
  const parts: Part[] = [];
  const pts = points.map(mToWorld);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const angle = Math.atan2(dx, dz);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    parts.push({ shape: box(width, 0.08, len + width * 0.45, 0), color: ROAD, position: [mx, y, mz], rotation: [0, angle, 0] });
    if (dashed && len > 2.2) {
      const dashes = Math.max(1, Math.floor(len / 2.6));
      for (let d = 0; d < dashes; d++) {
        const t = (d + 0.5) / dashes;
        parts.push({
          shape: box(0.13, 0.03, 1.05, 0),
          color: LINE,
          position: [ax + dx * t, y + 0.045, az + dz * t],
          rotation: [0, angle, 0],
        });
      }
    }
  }
  return parts;
}

/** Raised pale sidewalk with rounded corners and no lane markings, in stadium world units. */
function sidewalkParts(points: MetrePoint[], width: number, y: number, height: number): Part[] {
  const parts: Part[] = [];
  const worldPts = points.map(mToWorld);
  const rounded = worldPts.length > 2 ? GroundPath.rounded(worldPts, 2.2, 4).points.map(({ x, z }): [number, number] => [x, z]) : worldPts;
  for (let i = 0; i < rounded.length - 1; i++) {
    const [ax, az] = rounded[i];
    const [bx, bz] = rounded[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    parts.push({
      shape: box(width, height, len, 0),
      color: CURB,
      position: [(ax + bx) / 2, y + height / 2, (az + bz) / 2],
      rotation: [0, Math.atan2(dx, dz), 0],
    });
    if (i > 0) {
      parts.push({
        shape: new CylinderGeometry(width / 2, width / 2, height, 8),
        color: CURB,
        position: [ax, y + height / 2, az],
      });
    }
  }
  return parts;
}

/** Builds the KFUPM Main University Gate (بوابة الجامعة) canopy and guard booths across both Schools Rd lanes. */
function universityGateParts(): Part[] {
  const [gx, gz] = mToWorld(UNIVERSITY_GATE_M.center);
  const ry = UNIVERSITY_GATE_M.rotationY;
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  const place = (lx: number, ly: number, lz: number): [number, number, number] => [
    gx + lx * cos + lz * sin,
    ly,
    gz - lx * sin + lz * cos,
  ];
  const glass = mix(BRAND.turquoise, BRAND.black, 0.55);
  const stone = mix(BRAND.beige, BRAND.sand, 0.16);
  const stoneDark = mix(BRAND.beige, BRAND.sand, 0.48);
  const parts: Part[] = [];

  // Raised concrete median and outer guard islands spanning both Schools Rd carriageways
  for (const ix of [-4.4, 0, 4.4]) {
    const w = ix === 0 ? 1.5 : 1.25;
    parts.push({ shape: box(w, 0.16, 4.6, 0), color: CURB, position: place(ix, 0.08, 0), rotation: [0, ry, 0] });
    // Guard booth body + dark glass cabin + sandstone pier up to canopy
    parts.push({ shape: box(w * 0.86, 1.35, 2.6, 0), color: stone, position: place(ix, 0.84, 0), rotation: [0, ry, 0] });
    parts.push({ shape: box(w * 0.9, 0.85, 1.6, 0), color: glass, position: place(ix, 1.82, 0), rotation: [0, ry, 0] });
    parts.push({ shape: box(w * 0.78, 0.8, 2.2, 0), color: stoneDark, position: place(ix, 2.55, 0), rotation: [0, ry, 0] });
  }
  // Security barrier arms over each carriageway (lifted cleanly for traffic)
  for (const bx of [-2.2, 2.2]) {
    parts.push({ shape: box(2.8, 0.1, 0.1, 0), color: COLORS.gold, position: place(bx, 1.05, 0.6), rotation: [0, ry, 0] });
  }
  // Cantilevered architectural gate canopy spanning both carriageways
  parts.push({ shape: box(10.8, 0.36, 3.2, 0), color: stoneDark, position: place(0, 3.05, 0), rotation: [0, ry, 0] });
  parts.push({ shape: box(11.3, 0.72, 3.55, 0), color: stone, position: place(0, 3.55, 0), rotation: [0, ry, 0] });
  parts.push({ shape: box(11.5, 0.24, 3.68, 0), color: COLORS.deep, position: place(0, 4.02, 0), rotation: [0, ry, 0] });
  parts.push({ shape: box(11.4, 0.1, 3.62, 0), color: COLORS.gold, position: place(0, 3.22, 0), rotation: [0, ry, 0] });

  return parts;
}

/** Extrudes a 2D stadium-metre polygon into a flat-topped 3D block standing on y. */
function polygonBlock(outline: MetrePoint[], height: number, color: string, y = 0): Part {
  const shape = new Shape();
  outline.forEach(([x, z], i) => {
    const wx = x * SCALE;
    const wy = -z * SCALE;
    if (i === 0) shape.moveTo(wx, wy);
    else shape.lineTo(wx, wy);
  });
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
  return { shape: geo, color, position: [0, y, 0] };
}

/** One compact parked car in stadium world units (2 boxes, merged into the static surroundings mesh). */
function parkedCar(x: number, z: number, ry: number, color: string): Part[] {
  return [
    { shape: box(0.76, 0.36, 1.62, 0), color, position: [x, 0.24, z], rotation: [0, ry, 0] },
    { shape: box(0.64, 0.28, 0.86, 0), color: mix(color, BRAND.white, 0.25), position: [x, 0.52, z], rotation: [0, ry, 0] },
  ];
}

const B54_SCALE_XZ = (BUILDING_54_M.widthM * SCALE) / 17.25;
const B54_SCALE_Y = 1.25;
const B54_HALL_DEPTH_U = 10.5 * B54_SCALE_XZ;
const B54_FULL_DEPTH_U = BUILDING_54_M.depthM * SCALE;
const B54_EXTRA_DEPTH_U = Math.max(0.5, B54_FULL_DEPTH_U - B54_HALL_DEPTH_U);
const B54_HALL_HEIGHT_U = 5.65 * B54_SCALE_Y;

/**
 * Real OpenStreetMap surroundings around KFUPM Stadium (Building 36) and Building 54,
 * merged into ONE draw call for smooth mobile performance:
 * - Real Schools Rd (both directions), Stadium Access Rd, University Blvd & car park lanes
 * - Building 54 car park apron, parking bays, sidewalks & a few parked cars
 * - Zebra crossing across Schools Rd leading directly to East Gate (3)
 * - Closed Building 60 complex and nearby neighbouring blocks in quiet stone
 * - Rear depth fill behind Building 54 so its footprint matches its real 78 × 67 m outline
 */
const surroundingsGeometry = (() => {
  const parts: Part[] = [];

  // 1. Real OpenStreetMap roads (Schools Rd, SW connector, University Blvd, car park lanes) & perimeter sidewalk
  parts.push(...roadParts(ROADS_M.schools, 3.3, 0.03, true));
  for (const road of REAL_ROADS_M.extra) {
    parts.push(...roadParts(road.points, road.widthM * SCALE, 0.025, Boolean(road.dashed)));
  }
  const sidewalkWidth = 3.5 * SCALE;
  parts.push(...sidewalkParts(SIDEWALK_M.main, sidewalkWidth, 0.04, 0.09));
  for (const branch of SIDEWALK_M.branches) {
    parts.push(...sidewalkParts(branch, sidewalkWidth * 0.9, 0.04, 0.09));
  }
  parts.push(...universityGateParts());

  // 2. Building 54 car park surface & curb
  parts.push(polygonBlock(CAR_PARK_54_POLY_M, 0.05, LOT, 0.005));

  // Paved terrace along the front of Building 54 so graduates step cleanly from the doors to the car park
  const [fmx, fmz] = mToWorld(BUILDING_54_M.frontMid);
  const [fnx, fnz] = BUILDING_54_M.frontNormal;
  parts.push({
    shape: box(BUILDING_54_M.widthM * SCALE + 1.2, 0.09, 3.6, 0),
    color: CURB,
    position: [fmx + fnx * 1.4, 0.045, fmz + fnz * 1.4],
    rotation: [0, BUILDING_54_M.rotationY, 0],
  });

  // Painted parking stall lines and parked cars in the north-east bays (well clear of the walking lane)
  const bayAngle = Math.atan2(180 - 218, 45 - 118);
  const [bax, baz] = mToWorld([212, 102]);
  const [bbx, bbz] = mToWorld([183, 52]);
  const bdx = bbx - bax;
  const bdz = bbz - baz;
  const blen = Math.hypot(bdx, bdz);
  const bnx = -bdz / blen;
  const bnz = bdx / blen;
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const sx = bax + bdx * t;
    const sz = baz + bdz * t;
    parts.push({ shape: box(2.1, 0.02, 0.09, 0), color: LINE, position: [sx + bnx * 2.1, 0.065, sz + bnz * 2.1], rotation: [0, bayAngle, 0] });
    if (i === 1 || i === 3 || i === 4 || i === 7 || i === 9) {
      const carColor = CAR_COLORS[i % CAR_COLORS.length];
      parts.push(...parkedCar(sx + bnx * 2.2, sz + bnz * 2.2, bayAngle + Math.PI / 2, carColor));
    }
  }
  // A couple of cars along the far east edge of the car park
  for (const [idx, pt] of ([
    [0, [227, 101]],
    [2, [219, 86]],
    [5, [206, 65]],
  ] as [number, MetrePoint][])) {
    const [cx, cz] = mToWorld(pt);
    parts.push(...parkedCar(cx, cz, bayAngle + Math.PI / 2, CAR_COLORS[idx]));
  }

  // 3. Pedestrian sidewalk aprons & zebra crossing stripes across Schools Rd at CROSSING_M
  const [c1x, c1z] = mToWorld(CROSSING_M.from);
  const [c2x, c2z] = mToWorld(CROSSING_M.to);
  const cdx = c2x - c1x;
  const cdz = c2z - c1z;
  const clen = Math.hypot(cdx, cdz);
  const crossAngle = Math.atan2(cdx, cdz);
  const ux = cdx / clen;
  const uz = cdz / clen;
  // Sidewalk pads on both ends of the crossing + paved approach to East Gate (3)
  parts.push({ shape: box(3.4, 0.09, 2.0, 0), color: CURB, position: [c1x - ux * 0.7, 0.045, c1z - uz * 0.7], rotation: [0, crossAngle, 0] });
  parts.push({ shape: box(3.6, 0.09, 2.2, 0), color: CURB, position: [c2x + ux * 0.9, 0.045, c2z + uz * 0.9], rotation: [0, crossAngle, 0] });
  // Crisp zebra stripes across the road surface
  for (let s = 0; s < 7; s++) {
    const t = 0.14 + (s / 6) * 0.72;
    parts.push({
      shape: box(2.8, 0.03, 0.34, 0),
      color: LINE,
      position: [c1x + cdx * t, 0.092, c1z + cdz * t],
      rotation: [0, crossAngle, 0],
    });
  }
  // Paved apron directly in front of East Gate (3)
  const eastGate = STADIUM_GATES[2];
  const [gx, gz] = mToWorld(eastGate.at);
  parts.push({
    shape: box(4.8, 0.08, 4.2, 0),
    color: CURB,
    position: [gx + Math.sin(eastGate.facing) * 2.4, 0.04, gz + Math.cos(eastGate.facing) * 2.4],
    rotation: [0, eastGate.facing, 0],
  });

  // 4. Real surrounding buildings from board.json: detailed closed Building 60 complex + nearby blocks in quiet stone
  parts.push(...buildBuilding60Parts());
  for (const bldg of NEIGHBOR_BUILDINGS_M) {
    if (bldg.isClosedB60) continue;
    const h = bldg.heightM * SCALE;
    parts.push(polygonBlock(bldg.outline, h, NEIGHBOR_WALL, 0));
    parts.push(polygonBlock(bldg.outline, 0.22, NEIGHBOR_ROOF, h));
  }

  // 5. Rear depth extension behind Building 54 so the model fills its real 78 × 67 m footprint cleanly
  const backOffsetU = B54_HALL_DEPTH_U + B54_EXTRA_DEPTH_U / 2 - 0.15;
  const backX = fmx - fnx * backOffsetU;
  const backZ = fmz - fnz * backOffsetU;
  const fullW = BUILDING_54_M.widthM * SCALE;
  parts.push({
    shape: box(fullW, B54_HALL_HEIGHT_U, B54_EXTRA_DEPTH_U + 0.3, 0),
    color: B54_PANEL,
    position: [backX, B54_HALL_HEIGHT_U / 2, backZ],
    rotation: [0, BUILDING_54_M.rotationY, 0],
  });
  parts.push({
    shape: box(fullW + 0.4, 0.34, B54_EXTRA_DEPTH_U + 0.5, 0),
    color: B54_STONE,
    position: [backX, B54_HALL_HEIGHT_U, backZ],
    rotation: [0, BUILDING_54_M.rotationY, 0],
  });
  parts.push({
    shape: box(fullW - 0.8, 0.14, B54_EXTRA_DEPTH_U - 0.3, 0),
    color: B54_ROOF,
    position: [backX, B54_HALL_HEIGHT_U + 0.2, backZ],
    rotation: [0, BUILDING_54_M.rotationY, 0],
  });

  return model(parts);
})();

const GUEST_GATES = STADIUM_GATES.filter((g) => !g.isGraduates);
const [b54X, b54Z] = mToWorld(BUILDING_54_M.hallOriginM);
const [doorX, doorZ] = mToWorld(BUILDING_54_M.entranceOutsideM);
const [uniGateX, uniGateZ] = mToWorld(UNIVERSITY_GATE_M.center);

/** Real architectural frame for guest gates 1, 2 and 4: dark doorway, quieter than East Gate, tall enough to clear the stands (y > 6.2). */
function GuestGateway({ gate }: { gate: GateSpec }) {
  const [x, z] = mToWorld(gate.at);
  return (
    <group position={[x, 0, z]} rotation-y={gate.facing}>
      {/* Paved threshold */}
      <Block size={[5.2, 0.12, 2.2]} color={CURB} position={[0, 0.06, 0.9]} radius={0} />
      {/* Dark recessed portal doorway against the outer stadium wall */}
      <Block size={[3.5, 4.4, 0.36]} color={COLORS.night} position={[0, 2.2, 0.45]} radius={0} />
      {/* Two tall architectural piers rising above the stands (STAND_TOP = 6.16) */}
      {[-2.15, 2.15].map((post) => (
        <Block key={post} size={[0.64, 7.6, 0.88]} color={COLORS.deep} position={[post, 3.8, 0.65]} radius={0.05} />
      ))}
      {/* Header lintel sitting cleanly above the stands with double-sided Arabic signs */}
      <Block size={[5.5, 1.65, 0.96]} color={COLORS.deep} position={[0, 7.75, 0.65]} radius={0.06} />
      <Sign
        width={5.05}
        height={1.32}
        lines={[
          { text: `${gate.name} (${gate.id})`, size: 0.43, color: COLORS.white },
          { text: gate.role, size: 0.3, color: COLORS.gold },
        ]}
        background={COLORS.deep}
        position={[0, 7.75, 1.15]}
      />
      <Sign
        width={5.05}
        height={1.32}
        lines={[
          { text: `${gate.name} (${gate.id})`, size: 0.43, color: COLORS.white },
          { text: gate.role, size: 0.3, color: COLORS.gold },
        ]}
        background={COLORS.deep}
        position={[0, 7.75, 0.15]}
        rotation-y={Math.PI}
      />
    </group>
  );
}

export function Surroundings({ motion, gatherUntil }: { motion: JourneyMotion; gatherUntil: number }) {
  const gatherSign = useRef<Group>(null);
  useFrame(() => {
    if (gatherSign.current) gatherSign.current.visible = motion.current <= gatherUntil + 0.6;
  });

  return (
    <group>
      <Model geometry={surroundingsGeometry} />

      {/* Real Building 54 at its true OSM footprint facing the car park (stations 2 & 3 keep their own copy) */}
      <Building54
        position={[b54X, 0, b54Z]}
        rotation-y={BUILDING_54_M.rotationY}
        scale={[B54_SCALE_XZ, B54_SCALE_Y, B54_SCALE_XZ]}
      />

      {/* High-visibility gathering sign mounted cleanly on Building 54's front parapet; shown only up to station 8 */}
      <group
        ref={gatherSign}
        position={[
          doorX - BUILDING_54_M.frontNormal[0] * 1.15,
          B54_HALL_HEIGHT_U + 1.02,
          doorZ - BUILDING_54_M.frontNormal[1] * 1.15,
        ]}
        rotation-y={BUILDING_54_M.rotationY}
      >
        <Sign
          width={8.4}
          height={1.65}
          lines={[{ text: transport.gather.label, size: 0.52, color: COLORS.night }]}
          background={COLORS.gold}
          position={[0, 0, 0.04]}
        />
        <Sign
          width={8.4}
          height={1.65}
          lines={[{ text: transport.gather.label, size: 0.52, color: COLORS.night }]}
          background={COLORS.gold}
          position={[0, 0, -0.04]}
          rotation-y={Math.PI}
        />
      </group>

      {/* Iconic "KFUPM" painted lettering on the southern concrete stands (visible in Google Maps) */}
      <Sign
        width={18}
        height={3.6}
        lines={[{ text: 'K F U P M', size: 0.62, color: COLORS.white }]}
        background={COLORS.deep}
        position={[0, STADIUM_STAND_TOP * 0.56 + 0.54, (STADIUM.inner + 2.5 + STADIUM.outer) / 2 - 0.1]}
        rotation={[-Math.PI / 2 + 0.58, Math.PI, 0]}
      />

      {/* Double-sided signage on the KFUPM Main University Gate canopy */}
      <group position={[uniGateX, 3.6, uniGateZ]} rotation-y={UNIVERSITY_GATE_M.rotationY}>
        <Sign
          width={5.6}
          height={0.78}
          lines={[{ text: 'بوابة الجامعة', size: 0.56, color: COLORS.white }]}
          background={COLORS.deep}
          position={[0, 0, 1.82]}
        />
        <Sign
          width={5.6}
          height={0.78}
          lines={[{ text: 'بوابة الجامعة', size: 0.56, color: COLORS.white }]}
          background={COLORS.deep}
          position={[0, 0, -1.82]}
          rotation-y={Math.PI}
        />
      </group>

      {/* Architectural frames with dark doorways and elevated double-sided signs for guest gates 1, 2 and 4 */}
      {GUEST_GATES.map((gate) => (
        <GuestGateway key={gate.id} gate={gate} />
      ))}
    </group>
  );
}
