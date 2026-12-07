import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { InstancedMesh, Object3D } from 'three';
import type { Gender } from '@/lib/types';
import { graduateModel } from './avatar';
import { vertexPaint } from './kit';
import type { GroundPath } from './paths';

interface Props {
  path: GroundPath;
  gender: Gender;
  satin?: string;
  /** Whether they already have their diplomas. */
  diploma?: boolean;
  count: number;
  /** Units between one row of walkers and the next. */
  spacing: number;
  speed: number;
  size: number;
  abreast?: number;
}

const walker = new Object3D();

/** Graduates walking a path in rows, starting again when they reach its end. */
export function March({ path, gender, satin, diploma, count, spacing, speed, size, abreast = 1 }: Props) {
  const mesh = useRef<InstancedMesh>(null);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const time = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / abreast);
      const distance = (((time * speed - row * spacing) % path.length) + path.length) % path.length;
      const { x, z, heading } = path.at(distance);
      const side = ((i % abreast) - (abreast - 1) / 2) * size * 0.95;
      // Walkers shrink at both ends of the path, so nobody appears or vanishes suddenly.
      const edge = Math.min(1, distance / (size * 2), (path.length - distance) / (size * 2));
      walker.position.set(x + Math.cos(heading) * side, Math.abs(Math.sin(time * 5 + i)) * size * 0.07, z - Math.sin(heading) * side);
      walker.rotation.set(0, heading, Math.sin(time * 5 + i) * 0.05);
      walker.scale.setScalar(Math.max(0.001, size * edge));
      walker.updateMatrix();
      mesh.current.setMatrixAt(i, walker.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[graduateModel(gender, satin, diploma), vertexPaint, count]} frustumCulled={false} castShadow />;
}
