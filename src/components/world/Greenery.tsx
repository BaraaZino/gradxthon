import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Group, IcosahedronGeometry, InstancedMesh, Object3D, type BufferGeometry } from 'three';
import { BUILDING_54_M, CAR_PARK_54_POLY_M, NEIGHBOR_BUILDINGS_M, REAL_ROADS_M, UNIVERSITY_GATE_M } from '@/lib/campusCoord';
import type { JourneyMotion } from '@/lib/motion';
import { gateArrivalMetres, mToWorld, ROADS_M, SIDEWALK_M, type MetrePoint } from '@/lib/routes';
import { precinctRise } from './gateTransition';
import { landingRise } from './landingTransition';
import { COLORS, model, treeGeometry, vertexPaint } from './kit';
import { BOARD, inStadium, LINE, PLACES, STADIUM, type Point } from './layout';
import { GroundPath } from './paths';

const bush = model([
  { shape: new IcosahedronGeometry(0.7, 1), color: COLORS.leafMid, position: [0, 0.35, 0], scale: [1, 0.75, 1] },
  { shape: new IcosahedronGeometry(0.5, 1), color: COLORS.leafLight, position: [0.55, 0.28, 0.2], scale: [1, 0.75, 1] },
]);

/** Between 0 and 1, and the same on every visit. */
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

/** The roads, perimeter sidewalk and the graduates' way in, as lines on the ground. */
const roads = [
  ROADS_M.schools,
  SIDEWALK_M.main,
  ...SIDEWALK_M.branches,
  ...REAL_ROADS_M.extra.map(({ points }) => points),
  gateArrivalMetres(),
].map((points) => GroundPath.rounded(points.map((point) => inStadium(mToWorld(point)))));
const ROADSIDE = 4;
const uniGateWorld = inStadium(mToWorld(UNIVERSITY_GATE_M.center));

/** Axis-aligned footprints (with margin) for real Building 54, closed Building 60, neighbours, and the car park. */
const footprintBoxes = [BUILDING_54_M.corners, CAR_PARK_54_POLY_M, ...NEIGHBOR_BUILDINGS_M.map(({ outline }) => outline)].map(
  (poly: MetrePoint[]) => {
    const pts: Point[] = poly.map((p) => inStadium(mToWorld(p)));
    const pad = 2.6;
    return {
      minX: Math.min(...pts.map(([x]) => x)) - pad,
      maxX: Math.max(...pts.map(([x]) => x)) + pad,
      minZ: Math.min(...pts.map(([, z]) => z)) - pad,
      maxZ: Math.max(...pts.map(([, z]) => z)) + pad,
    };
  },
);

/** Keeps trees off the scenes, the campus map, the stadium, real precinct buildings, car park, roads and the line. */
const clear = (x: number, z: number) => {
  const { stadium, board, ...others } = PLACES;
  if (Math.hypot(Math.max(0, Math.abs(x - stadium[0]) - STADIUM.straight), z - stadium[1]) < STADIUM.outer + 12) return false;
  if (Math.max(Math.abs(x - board[0]), Math.abs(z - board[1])) < BOARD.size / 2 + 3) return false;
  if (footprintBoxes.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ)) return false;
  if (Math.hypot(x - uniGateWorld[0], z - uniGateWorld[1]) < 8.5) return false;
  if (roads.some((road) => road.closestTo([x, z]).gap < ROADSIDE)) return false;
  if (Object.values(others).some(([px, pz]) => Math.hypot(x - px, z - pz) < 14)) return false;
  return LINE.every(({ point: [px, pz] }) => Math.hypot(x - px, z - pz) > 9);
};

const scatter = (count: number, seed: number) =>
  Array.from({ length: count }, (_, i) => ({
    x: 125 - random(seed + i) * 330,
    z: -75 + random(seed + i + 0.3) * 175,
    size: 0.8 + random(seed + i + 0.6) * 0.8,
  })).filter(({ x, z }) => clear(x, z));
// Spread over the wider world, with the same density as before.
const trees = scatter(250, 1);
const bushes = scatter(250, 1000);

function Scatter({ geometry, places, castShadow = false }: { geometry: BufferGeometry; places: typeof trees; castShadow?: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const place = new Object3D();
    places.forEach(({ x, z, size }, i) => {
      place.position.set(x, -0.1, z);
      place.rotation.y = i;
      place.scale.setScalar(size);
      place.updateMatrix();
      mesh.current?.setMatrixAt(i, place.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current?.computeBoundingSphere();
  }, [places]);
  return <instancedMesh ref={mesh} args={[geometry, vertexPaint, places.length]} castShadow={castShadow} receiveShadow />;
}

/** Trees and bushes across the lawn. They move out of the way when a place in layout.ts moves, and rise cleanly on 0 -> 1 and 7 -> 8. */
export function Greenery({ motion, reducedMotion }: { motion: JourneyMotion; reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const scaleY = Math.min(precinctRise(motion, reducedMotion), landingRise(motion, reducedMotion));
    group.current.scale.y = scaleY;
    group.current.visible = scaleY > 0.005;
  });
  return (
    <group ref={group} userData={{ landingWarmup: true }}>
      <Scatter geometry={treeGeometry} places={trees} castShadow />
      <Scatter geometry={bush} places={bushes} />
    </group>
  );
}
