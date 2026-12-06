import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { CylinderGeometry, Group } from 'three';
import { stations } from '@/lib/data';
import { fromRiyadh, toRiyadhInput } from '@/lib/time';
import type { Gender, Profile } from '@/lib/types';
import { Block, box, COLORS, model, Model, Palm, Plinth, Sign } from '../kit';

const GOWNS = 5;

const gowns: Record<Gender, ReturnType<typeof model>> = {
  ذكر: model([
    { shape: new CylinderGeometry(0.22, 0.6, 2.2, 12), color: '#5a3f68', position: [0, -1.25, 0], scale: [1, 1, 0.5] },
    { shape: box(0.06, 2.1, 0.06, 0.02), color: COLORS.gold, position: [0.11, -1.27, 0.23], rotation: [-0.07, 0, 0.05] },
    { shape: box(0.06, 2.1, 0.06, 0.02), color: COLORS.gold, position: [-0.11, -1.27, 0.23], rotation: [-0.07, 0, -0.05] },
    { shape: box(0.95, 0.12, 0.3, 0.05), color: COLORS.gold, position: [0, -0.15, 0] },
  ]),
  أنثى: model([
    { shape: new CylinderGeometry(0.22, 0.62, 2.2, 12), color: '#6846c7', position: [0, -1.25, 0], scale: [1, 1, 0.5] },
    { shape: box(0.16, 1.3, 0.06, 0.02), color: COLORS.gold, position: [0.17, -0.85, 0.2], rotation: [-0.07, 0, 0.04] },
    { shape: box(0.16, 1.3, 0.06, 0.02), color: COLORS.gold, position: [-0.17, -0.85, 0.2], rotation: [-0.07, 0, -0.04] },
    { shape: box(0.95, 0.12, 0.3, 0.05), color: '#6846c7', position: [0, -0.15, 0] },
  ]),
};

const pickup = stations.find((station) => station.id === 'gown-pickup');
const monthFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', timeZone: 'UTC' });

/** Stations 2 and 3: your pickup day on a calendar, and the gowns at your building. */
export function Gowns({ profile }: { profile: Profile | null }) {
  const rack = useRef<Group>(null);
  useFrame(({ clock }) => {
    rack.current?.children.forEach((gown, i) => {
      gown.rotation.z = Math.sin(clock.elapsedTime * 1.4 + i * 0.7) * 0.05;
    });
  });

  const gender = profile?.gender ?? 'ذكر';
  const location = profile && (profile.gender === 'ذكر' ? pickup?.male : pickup?.female)?.location;
  const building = location?.match(/\d+/)?.[0];
  const day = profile?.graduate?.gown_pickup_date ?? (pickup ? toRiyadhInput(fromRiyadh(pickup.opens_at)).slice(0, 10) : '');
  const month = day && monthFormat.format(new Date(day));

  return (
    <group>
      <Plinth radius={9.5} />
      <Block size={[12.5, 4.8, 4]} color={COLORS.lilac} position={[0, 2.7, -3.8]} />
      <Block size={[13.1, 0.5, 4.6]} color={COLORS.white} position={[0, 5.2, -3.8]} />
      {[-4.7, -2.9, 2.9, 4.7].map((x) => (
        <Block key={x} size={[1.2, 1.9, 0.15]} radius={0.05} color={COLORS.white} position={[x, 3.1, -1.8]} />
      ))}
      <Block size={[2.6, 3.2, 0.3]} color={COLORS.deep} position={[0, 1.9, -1.8]} />
      <Block size={[3.4, 0.3, 1.5]} color={COLORS.gold} position={[0, 3.7, -1.3]} />
      {building && (
        <Sign width={1.9} height={1} lines={[{ text: building, size: 0.8, color: COLORS.white }]} background={COLORS.purple} position={[0, 4.4, -1.77]} />
      )}

      <group position={[3.8, 0.3, 2.4]} rotation={[-0.1, -0.18, 0]}>
        <Block size={[3.7, 3.9, 0.4]} color={COLORS.white} position={[0, 2.15, 0]} />
        <Sign width={3.3} height={2.35} lines={[{ text: String(Number(day.slice(-2))), size: 0.78, color: COLORS.purple }]} position={[0, 1.6, 0.22]} />
        <Sign width={3.7} height={0.95} lines={[{ text: month, size: 0.6, color: COLORS.white }]} background={COLORS.purple} position={[0, 3.45, 0.22]} />
        {[-1, 1].map((x) => (
          <Block key={x} size={[0.22, 0.75, 0.6]} color={COLORS.gold} position={[x, 4.1, 0]} />
        ))}
      </group>

      <group position={[-3.7, 0.3, 2.6]} rotation-y={0.12}>
        {[-2.6, 2.6].map((x) => (
          <group key={x}>
            <Block size={[0.16, 3.5, 0.16]} radius={0.05} color={COLORS.gold} position={[x, 1.75, 0]} />
            <Block size={[0.2, 0.16, 1.5]} radius={0.05} color={COLORS.gold} position={[x, 0.08, 0]} />
          </group>
        ))}
        <Block size={[5.4, 0.16, 0.16]} radius={0.05} color={COLORS.gold} position={[0, 3.5, 0]} />
        <group ref={rack} position-y={3.45}>
          {Array.from({ length: GOWNS }, (_, i) => (
            <Model key={i} geometry={gowns[gender]} position={[-2 + i, 0, 0]} rotation-y={0.35} />
          ))}
        </group>
      </group>
      <Palm position={[7.6, 0.3, -1.4]} scale={1.2} />
      <Palm position={[-7.7, 0.3, -0.6]} rotation-y={2} />
    </group>
  );
}
