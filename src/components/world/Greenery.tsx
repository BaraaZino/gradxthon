import { useLayoutEffect, useRef } from 'react';
import { IcosahedronGeometry, InstancedMesh, Object3D, type BufferGeometry } from 'three';
import { COLORS, model, treeGeometry, vertexPaint } from './kit';
import { LINE, PLACES, STADIUM } from './layout';

const bush = model([
  { shape: new IcosahedronGeometry(0.7, 1), color: COLORS.leafMid, position: [0, 0.35, 0], scale: [1, 0.75, 1] },
  { shape: new IcosahedronGeometry(0.5, 1), color: COLORS.leafLight, position: [0.55, 0.28, 0.2], scale: [1, 0.75, 1] },
]);

/** Between 0 and 1, and the same on every visit. */
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

/** Keeps trees off the scenes, the stadium precinct (roads and parking lots) and the line. */
const clear = (x: number, z: number) => {
  const { stadium, ...others } = PLACES;
  const sx = x - stadium[0];
  const sz = z - stadium[1];
  if (Math.hypot(Math.max(0, Math.abs(sx) - STADIUM.straight), sz) < STADIUM.outer + 12) return false;
  // Keep Parking 60, East Gate, Parking 54 and Parking 59 clear of random lawn trees.
  if (sx > -30 && sx < 14 && sz > 35 && sz < 51) return false;
  if (sx > 28 && sx < 62 && sz > 4 && sz < 43) return false;
  if (sx > -62 && sx < -40 && sz > -38 && sz < -10) return false;
  if (Object.values(others).some(([px, pz]) => Math.hypot(x - px, z - pz) < 14)) return false;
  return LINE.every(({ point: [px, pz] }) => Math.hypot(x - px, z - pz) > 9);
};

const scatter = (count: number, seed: number) =>
  Array.from({ length: count }, (_, i) => ({
    x: 45 - random(seed + i) * 250,
    z: -75 + random(seed + i + 0.3) * 175,
    size: 0.8 + random(seed + i + 0.6) * 0.8,
  })).filter(({ x, z }) => clear(x, z));
const trees = scatter(260, 1);
const bushes = scatter(260, 1000);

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

/** Trees and bushes across the lawn. They move out of the way when a place in layout.ts moves. */
export function Greenery() {
  return (
    <>
      <Scatter geometry={treeGeometry} places={trees} castShadow />
      <Scatter geometry={bush} places={bushes} />
    </>
  );
}
