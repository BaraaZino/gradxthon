import { mToWorld, ROADS_M, STADIUM_GATES, type MetrePoint } from '@/lib/routes';
import { box, COLORS, model, Model, Sign, type Part } from '../kit';
import { STADIUM } from '../layout';
import { STADIUM_STAND_TOP } from './stands';

const ROAD = COLORS.asphalt;
const LINE = COLORS.white;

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

/**
 * The roads around KFUPM Stadium (Building 36), mapped from Google Maps satellite imagery and the official gates map,
 * kept strictly in stadium-local coordinates so they move with the stadium:
 * - Schools Rd (south & east) and Stadium Access Rd (west/north loop)
 * - The crosswalk over Schools Rd to East Gate (3)
 */
const surroundingsGeometry = (() => {
  const parts: Part[] = [];

  // Perimeter roads
  parts.push(...roadParts(ROADS_M.schools, 3.2, 0.03));
  parts.push(...roadParts(ROADS_M.access, 2.6, 0.03));

  // Paving on both sides of Schools Rd, and the crosswalk between them, in line with East Gate (3)
  const eastGate = STADIUM_GATES[2];
  const [gateX, gateZ] = mToWorld(eastGate.at);
  const inFrontOfGate = (distance: number, y: number): Part['position'] => [
    gateX + Math.sin(eastGate.facing) * distance,
    y,
    gateZ + Math.cos(eastGate.facing) * distance,
  ];
  const facing: Part['rotation'] = [0, eastGate.facing, 0];
  for (const distance of [2.1, 7.2]) parts.push({ shape: box(5, 0.09, 2.2, 0.04), color: COLORS.cream, position: inFrontOfGate(distance, 0.04), rotation: facing });
  for (const distance of [3.6, 4.35, 5.1, 5.85]) {
    parts.push({ shape: box(4.2, 0.03, 0.42, 0), color: COLORS.white, position: inFrontOfGate(distance, 0.1), rotation: facing });
  }

  return model(parts);
})();

/** Small numbered perimeter signs for guest gates 1, 2 and 4 so they stay clear and never crowd the scene. */
const GUEST_GATES = STADIUM_GATES.filter((g) => !g.isGraduates);

export function Surroundings() {
  return (
    <group>
      <Model geometry={surroundingsGeometry} />

      {/* Iconic "KFUPM" painted lettering on the southern concrete stands (visible in Google Maps) */}
      <Sign
        width={18}
        height={3.6}
        lines={[{ text: 'K F U P M', size: 0.62, color: COLORS.white }]}
        background={COLORS.deep}
        position={[0, STADIUM_STAND_TOP * 0.56 + 0.54, (STADIUM.inner + 2.5 + STADIUM.outer) / 2 - 0.1]}
        rotation={[-Math.PI / 2 + 0.58, Math.PI, 0]}
      />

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
