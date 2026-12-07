import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, MeshBasicMaterial, Object3D, Shape, ShapeGeometry } from 'three';
import type { GroundPath } from './paths';

/** The same arrow as the top bar, lying on the ground and pointing along +z. */
const chevron = (() => {
  const shape = new Shape();
  shape.moveTo(0, 0.75).lineTo(0.85, 0).lineTo(0.85, -0.62).lineTo(0, 0.13).lineTo(-0.85, -0.62).lineTo(-0.85, 0).closePath();
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2).rotateY(Math.PI);
})();

interface Props {
  path: GroundPath;
  spacing: number;
  size: number;
  height: number;
  /** How far to the right of the path the arrows lie. Keeps the way there and the way back apart where they share an aisle. */
  lane?: number;
  /** The colour of one chevron, by how far along the path it is. Called every frame with the running time. */
  colorAt: (distance: number, time: number) => Color;
}

/** Arrows laid along a path: the journey's line, the procession route and the way out. */
export function Chevrons({ path, spacing, size, height, lane = 0, colorAt }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => new MeshBasicMaterial({ toneMapped: false, fog: true }), []);
  const count = Math.floor(path.length / spacing);

  useLayoutEffect(() => {
    const place = new Object3D();
    for (let i = 0; i < count; i++) {
      const { x, z, heading } = path.at((i + 0.5) * spacing);
      place.position.set(x - Math.cos(heading) * lane, height, z + Math.sin(heading) * lane);
      place.rotation.y = heading;
      place.scale.setScalar(size);
      place.updateMatrix();
      mesh.current?.setMatrixAt(i, place.matrix);
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current?.computeBoundingSphere();
  }, [count, height, lane, path, size, spacing]);

  useFrame(({ clock }) => {
    if (!mesh.current) return;
    for (let i = 0; i < count; i++) mesh.current.setColorAt(i, colorAt((i + 0.5) * spacing, clock.elapsedTime));
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[chevron, material, count]} />;
}
