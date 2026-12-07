import { useMemo } from 'react';
import { mToWorld, SCALE, STADIUM_GATES, SURROUNDINGS_M, type MetrePoint } from '@/lib/routes';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';
import { STADIUM } from '../layout';
import { STADIUM_STAND_TOP } from './stands';

const ROAD = COLORS.asphalt;
const LINE = '#eef4f0';
const LOT = '#5c6b77';

/** Builds flat road segments following a polyline, in stadium world units. */
function roadParts(points: MetrePoint[], width: number, y: number): Part[] {
  const parts: Part[] = [];
  const pts = points.map(mToWorld);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    parts.push({ shape: box(width, 0.08, len + width * 0.55, 0), color: ROAD, position: [mx, y, mz], rotation: [0, angle, 0] });
    // Dashed center stripe
    const dashes = Math.max(1, Math.floor(len / 2.6));
    for (let d = 0; d < dashes; d++) {
      const t = (d + 0.5) / dashes;
      parts.push({
        shape: box(0.14, 0.03, 1.1, 0),
        color: LINE,
        position: [ax + dx * t, y + 0.045, az + dz * t],
        rotation: [0, angle, 0],
      });
    }
  }
  return parts;
}

/** Builds a parking lot slab with painted stall dividers, in stadium world units. */
function parkingLotParts(spec: { x: number; z: number; width: number; depth: number; rotationY: number }, bays: number): Part[] {
  const [x, z] = mToWorld([spec.x, spec.z]);
  const w = spec.width * SCALE;
  const d = spec.depth * SCALE;
  const c = Math.cos(spec.rotationY);
  const s = Math.sin(spec.rotationY);
  const parts: Part[] = [
    { shape: box(w, 0.08, d, 0.04), color: LOT, position: [x, 0.03, z], rotation: [0, spec.rotationY, 0] },
    { shape: box(w + 0.35, 0.05, d + 0.35, 0.04), color: '#d7cab2', position: [x, 0.01, z], rotation: [0, spec.rotationY, 0] },
  ];
  // Painted parking stripes
  for (let i = 1; i < bays; i++) {
    const localX = -w / 2 + (i / bays) * w;
    parts.push({
      shape: box(0.12, 0.03, d * 0.72, 0),
      color: LINE,
      position: [x + localX * c, 0.08, z - localX * s],
      rotation: [0, spec.rotationY, 0],
    });
  }
  return parts;
}

/**
 * Real-life immediate surroundings of KFUPM Stadium (Building 36), mapped from Google Maps satellite
 * imagery and the official gates map, kept strictly in stadium-local coordinates so the whole precinct
 * moves cleanly with the stadium:
 * - Schools Rd (south & east) and Stadium Access Rd (west/north loop)
 * - Parking 54 to the east
 * - Parking 60 directly south across Schools Rd facing South Gate (4)
 * - Parking 59 to the north-west facing West Gate (1)
 */
const surroundingsGeometry = (() => {
  const parts: Part[] = [];

  // Perimeter roads
  parts.push(...roadParts(SURROUNDINGS_M.schoolsRoad, 3.2, 0.03));
  parts.push(...roadParts(SURROUNDINGS_M.westRoad, 2.6, 0.03));

  // Paving on both sides of Schools Rd, and the crosswalk between them, in line with East Gate (3)
  const eastGate = STADIUM_GATES[2];
  const [gateX, gateZ] = mToWorld(eastGate.at);
  const inFrontOfGate = (distance: number, y: number): Part['position'] => [
    gateX + Math.sin(eastGate.facing) * distance,
    y,
    gateZ + Math.cos(eastGate.facing) * distance,
  ];
  const facing: Part['rotation'] = [0, eastGate.facing, 0];
  for (const distance of [2.1, 7.2]) parts.push({ shape: box(5, 0.09, 2.2, 0.04), color: '#e9dec7', position: inFrontOfGate(distance, 0.04), rotation: facing });
  for (const distance of [3.6, 4.35, 5.1, 5.85]) {
    parts.push({ shape: box(4.2, 0.03, 0.42, 0), color: COLORS.white, position: inFrontOfGate(distance, 0.1), rotation: facing });
  }

  // Parking lots 60, 54, and 59
  parts.push(...parkingLotParts(SURROUNDINGS_M.parking60, 10));
  parts.push(...parkingLotParts(SURROUNDINGS_M.parking54, 5));
  parts.push(...parkingLotParts(SURROUNDINGS_M.parking59, 6));

  return model(parts);
})();

/** Small numbered perimeter signs for guest gates 1, 2 and 4 so they stay clear and never crowd the scene. */
const GUEST_GATES = STADIUM_GATES.filter((g) => !g.isGraduates);

export function Surroundings() {
  const lotSigns = useMemo(
    () => [
      { ...SURROUNDINGS_M.parking60, y: 0.14, width: 7.5, height: 1.8 },
      { ...SURROUNDINGS_M.parking54, y: 0.14, width: 5.4, height: 1.4 },
      { ...SURROUNDINGS_M.parking59, y: 0.14, width: 6.0, height: 1.5 },
    ],
    [],
  );

  return (
    <group>
      <Model geometry={surroundingsGeometry} />

      {/* Iconic "KFUPM" painted lettering on the southern concrete stands (visible in Google Maps) */}
      <Sign
        width={18}
        height={3.6}
        lines={[{ text: 'K F U P M', size: 0.62, color: '#e6f5f7' }]}
        background="#1a8e9f"
        position={[0, STADIUM_STAND_TOP * 0.56 + 0.54, (STADIUM.inner + 2.5 + STADIUM.outer) / 2 - 0.1]}
        rotation={[-Math.PI / 2 + 0.58, Math.PI, 0]}
      />

      {/* Names painted on the nearby parking lots */}
      {lotSigns.map((item) => {
        const [x, z] = mToWorld([item.x, item.z]);
        return (
          <Sign
            key={item.label}
            width={item.width}
            height={item.height}
            lines={[{ text: item.label, size: 0.58, color: COLORS.white }]}
            background={COLORS.deep}
            position={[x, item.y, z]}
            rotation={[-Math.PI / 2, 0, item.rotationY]}
          />
        );
      })}

      {/* Compact numbered markers for guest gates 1 (West), 2 (North), and 4 (South) */}
      {GUEST_GATES.map((gate) => {
        const [x, z] = mToWorld(gate.at);
        return (
          <group key={gate.id} position={[x, 0, z]} rotation-y={gate.facing}>
            <Sign
              width={4.6}
              height={1.15}
              lines={[
                { text: `${gate.name} (${gate.id})`, size: 0.42, color: COLORS.white },
                { text: gate.role, size: 0.3, color: COLORS.gold },
              ]}
              background={COLORS.deep}
              position={[0, 3.2, 0.9]}
            />
            <Sign
              width={4.6}
              height={1.15}
              lines={[
                { text: `${gate.name} (${gate.id})`, size: 0.42, color: COLORS.white },
                { text: gate.role, size: 0.3, color: COLORS.gold },
              ]}
              background={COLORS.deep}
              position={[0, 3.2, 0.85]}
              rotation-y={Math.PI}
            />
          </group>
        );
      })}
    </group>
  );
}
