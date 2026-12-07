import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Color, DoubleSide, Group, InstancedMesh, Object3D } from 'three';
import { stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { BRAND } from './kit';
import { seededRandom } from './paths';

const PIECES = 190;
/** Near enough to fall in front of the stage, even in its close-up. */
const DEPTH = 13;
const BURST_SECONDS = 5;
/** The steady fall has smaller pieces, so they don't hide the exit sign. */
const STEADY = 0.6;
const COLORS = [BRAND.yellow, BRAND.green, BRAND.white, BRAND.blue, BRAND.beige].map((color) => new Color(color));
const lastStop = stations.length;

const random = seededRandom(11);
const pieces = Array.from({ length: PIECES }, () => ({ x: random() - 0.5, y: random(), z: random(), spin: 1 + random() * 3, speed: 0.1 + random() * 0.12 }));
const piece = new Object3D();

/** Confetti in front of the camera: a burst when we find your name and when you receive your certificate, and a steady fall after the ceremony. */
export function Celebration({ motion }: { motion: JourneyMotion }) {
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh>(null);
  const burst = useRef({ seen: 0, until: 0, amount: 0 });

  useLayoutEffect(() => {
    pieces.forEach((_, i) => mesh.current?.setColorAt(i, COLORS[i % COLORS.length]));
  }, []);

  useFrame(({ camera, clock, size }, delta) => {
    if (!group.current || !mesh.current) return;
    const time = clock.elapsedTime;
    if (motion.celebrations !== burst.current.seen) burst.current = { ...burst.current, seen: motion.celebrations, until: time + BURST_SECONDS };
    const wanted = time < burst.current.until ? 1 : motion.current > lastStop - 0.4 ? STEADY : 0;
    burst.current.amount += (wanted - burst.current.amount) * Math.min(1, delta * 2.5);
    group.current.visible = burst.current.amount > 0.02;
    if (!group.current.visible) return;

    group.current.position.copy(camera.position);
    group.current.quaternion.copy(camera.quaternion);
    // Shrunk towards the camera when it is close to what it looks at, so the confetti falls in front of it and looks the same.
    group.current.scale.setScalar(Math.min(1, (motion.focus.distance * 0.7) / DEPTH));
    const height = DEPTH * 0.85;
    const width = (height * size.width) / size.height;
    pieces.forEach(({ x, y, z, spin, speed }, i) => {
      const fall = (y + 1 - ((time * speed) % 1)) % 1;
      piece.position.set(x * width + Math.sin(time * spin + i) * 0.3, (fall - 0.5) * height, -DEPTH + z * 5);
      piece.rotation.set(time * spin, time * spin * 0.7, i);
      piece.scale.setScalar(burst.current.amount);
      piece.updateMatrix();
      mesh.current?.setMatrixAt(i, piece.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={mesh} args={[undefined, undefined, PIECES]} frustumCulled={false}>
        <planeGeometry args={[0.13, 0.21]} />
        <meshBasicMaterial side={DoubleSide} fog={false} />
      </instancedMesh>
    </group>
  );
}
