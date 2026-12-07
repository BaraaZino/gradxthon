import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { CylinderGeometry, MathUtils, Mesh } from 'three';
import { satinOf, stations } from '@/lib/data';
import type { Profile } from '@/lib/types';
import { graduateModel } from '../avatar';
import { Block, box, COLORS, model, Model, Plinth, Sign, Tree } from '../kit';

const LOOP_SECONDS = 10;
const wheel = new CylinderGeometry(0.46, 0.46, 0.3, 16).rotateX(Math.PI / 2);

/** Drives towards -x, the direction of the journey. */
const bus = model([
  { shape: box(7.4, 2.3, 2.1, 0.3), color: COLORS.bus, position: [0, 1.75, 0] },
  { shape: box(7.45, 0.24, 2.14, 0.08), color: COLORS.gold, position: [0, 1.15, 0] },
  { shape: box(7, 0.22, 1.8, 0.08), color: COLORS.white, position: [0, 2.95, 0] },
  ...Array.from({ length: 5 }, (_, i) => ({
    shape: box(1.05, 0.95, 2.16, 0.1),
    color: '#d9ecff',
    position: [2.75 - i * 1.22, 2.1, 0] as [number, number, number],
  })),
  { shape: box(0.2, 1.2, 1.7, 0.08), color: '#d9ecff', position: [-3.66, 2, 0] },
  ...[[-2.3, -1], [2.3, -1], [-2.3, 1], [2.3, 1]].map(([x, z]) => ({ shape: wheel, color: COLORS.night, position: [x, 0.46, z] as [number, number, number] })),
]);

const station = stations.find(({ id }) => id === 'buses');

/** Station 7: the bus stops for you, then carries on to the stadium. */
export function Buses({ profile }: { profile: Profile | null }) {
  const moving = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!moving.current) return;
    const t = clock.elapsedTime % LOOP_SECONDS;
    const arrive = MathUtils.smootherstep(t, 0, 2.8);
    const leave = MathUtils.smootherstep(t, 7, LOOP_SECONDS);
    moving.current.position.x = MathUtils.lerp(17, 0.4, 1 - (1 - arrive) ** 1.6) - leave ** 1.6 * 18;
    moving.current.position.y = 0.32 + Math.sin(clock.elapsedTime * 14) * 0.012;
    moving.current.scale.setScalar(Math.max(0.001, Math.min(1, t * 2, (LOOP_SECONDS - t) * 2)));
  });

  const pickup = profile && (profile.gender === 'ذكر' ? station?.male : station?.female)?.pickup;

  return (
    <group>
      <Plinth radius={9} />
      <Block size={[17, 0.08, 3.4]} radius={0.02} color={COLORS.asphalt} position={[0, 0.3, 2]} castShadow={false} />
      <group position={[0.6, 0.3, -2.4]}>
        <Block size={[6.4, 0.16, 2.4]} radius={0.05} color={COLORS.lilac} position-y={0.08} />
        {[-2.9, 2.9].map((x) => (
          <Block key={x} size={[0.18, 3.7, 0.18]} radius={0.05} color={COLORS.deep} position={[x, 1.9, -0.9]} />
        ))}
        <Block size={[5.8, 2.1, 0.08]} radius={0.03} color="#d9ecff" position={[0, 1.9, -0.95]} />
        <Block size={[6.8, 0.26, 2.7]} color={COLORS.gold} position={[0, 3.8, -0.1]} />
        <Block size={[4.2, 0.2, 0.7]} radius={0.06} color={COLORS.white} position={[0, 0.85, -0.5]} />
        {pickup && (
          <Sign width={5.4} height={0.95} lines={[{ text: pickup, size: 0.62, color: COLORS.white }]} background={COLORS.purple} position={[0, 4.4, 1.1]} />
        )}
      </group>
      <Model geometry={graduateModel(profile?.gender ?? 'ذكر', satinOf(profile))} position={[-1.1, 0.45, -1.5]} rotation-y={0.4} />
      <Model geometry={graduateModel(profile?.gender ?? 'أنثى', satinOf(profile))} position={[0.2, 0.45, -1.3]} rotation-y={-0.3} scale={0.95} />
      <Model ref={moving} geometry={bus} position-z={2} />
      <Tree position={[-6.3, 0.3, -2.6]} scale={1.15} />
      <Tree position={[6.3, 0.3, -3]} rotation-y={1.4} />
    </group>
  );
}
