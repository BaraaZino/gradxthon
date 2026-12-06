import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { CylinderGeometry, MathUtils, Mesh } from 'three';
import { stations } from '@/lib/data';
import type { Profile } from '@/lib/types';
import { Block, box, COLORS, model, Model, Palm, Sign } from '../kit';

const SPACES = 5;
const SPACE_WIDTH = 2.5;
const YOUR_SPACE = 2;
const LOOP_SECONDS = 9;

const wheel = new CylinderGeometry(0.3, 0.3, 0.22, 14).rotateZ(Math.PI / 2);
const car = (color: string) =>
  model([
    { shape: box(1.5, 0.6, 3.1, 0.22), color, position: [0, 0.6, 0] },
    { shape: box(1.3, 0.58, 1.6, 0.22), color: '#2e2350', position: [0, 1.08, -0.15] },
    { shape: box(1.22, 0.1, 1.35, 0.04), color, position: [0, 1.36, -0.15] },
    ...[-0.5, 0.5].map((x) => ({ shape: box(0.3, 0.16, 0.06, 0.02), color: '#fff3c4', position: [x, 0.66, 1.54] as [number, number, number] })),
    ...[[-0.7, -1], [0.7, -1], [-0.7, 1], [0.7, 1]].map(([x, z]) => ({ shape: wheel, color: COLORS.night, position: [x, 0.3, z] as [number, number, number] })),
  ]);

const yourCar = car(COLORS.gold);
const otherCars = [COLORS.white, COLORS.lilac, '#8c66f2', '#e9dcc9'].map(car);
const spaceX = (space: number) => (space - (SPACES - 1) / 2) * SPACE_WIDTH;
const station = stations.find(({ id }) => id === 'parking');

/** Station 6: your car pulls into the lot for your group. */
export function Parking({ profile }: { profile: Profile | null }) {
  const moving = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!moving.current) return;
    const t = clock.elapsedTime % LOOP_SECONDS;
    const drive = MathUtils.smootherstep(t, 0, 2.2);
    const turn = MathUtils.smootherstep(t, 1.8, 3);
    const park = MathUtils.smootherstep(t, 2.4, 4);
    const leave = MathUtils.smootherstep(t, LOOP_SECONDS - 0.5, LOOP_SECONDS);
    const target = spaceX(YOUR_SPACE);
    moving.current.position.set(MathUtils.lerp(target + 10, target, drive), 0.32, MathUtils.lerp(1.8, -2.5, park));
    moving.current.rotation.y = MathUtils.lerp(-Math.PI / 2, -Math.PI, turn);
    moving.current.scale.setScalar(Math.max(0.001, MathUtils.smoothstep(t, 0, 0.5) * (1 - leave)));
  });

  const lot = profile && (profile.gender === 'ذكر' ? station?.male : station?.female)?.parking?.split(' ')[0];

  return (
    <group>
      <Block size={[17, 0.4, 13]} radius={0.15} color={COLORS.asphalt} position-y={0.1} castShadow={false} />
      {[-1, 1].map((row) =>
        Array.from({ length: SPACES + 1 }, (_, i) => (
          <Block key={`${row}-${i}`} size={[0.12, 0.03, 3.8]} radius={0} color={COLORS.white} position={[spaceX(i - 0.5), 0.32, row * 3.7 - 0.2]} castShadow={false} />
        )),
      )}
      {[0, 1, 3, 4].map((space, i) => (
        <Model key={space} geometry={otherCars[i]} position={[spaceX(space), 0.3, -2.9 - (i % 2) * 0.3]} rotation-y={Math.PI} />
      ))}
      {[0, 2, 3].map((space, i) => (
        <Model key={space} geometry={otherCars[(i + 2) % 4]} position={[spaceX(space), 0.3, 4.1]} />
      ))}
      <mesh position={[spaceX(YOUR_SPACE), 0.33, -3.2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.2, 3.6]} />
        <meshBasicMaterial color={COLORS.purple} />
      </mesh>
      <Model ref={moving} geometry={yourCar} />
      <group position={[spaceX(YOUR_SPACE), 0.3, -5.6]}>
        <Block size={[0.2, 4.4, 0.2]} radius={0.05} color={COLORS.white} position-y={2.2} />
        <Block size={[2.7, 1.9, 0.2]} color={COLORS.white} position-y={4.6} />
        <Sign width={2.4} height={1.6} lines={[{ text: lot ?? 'P', size: 0.62, color: COLORS.white }]} background={COLORS.purple} position={[0, 4.6, 0.12]} />
      </group>
      <Palm position={[-7.4, 0.3, -5]} scale={0.95} />
      <Palm position={[7.4, 0.3, -5]} scale={1.1} rotation-y={1} />
    </group>
  );
}
