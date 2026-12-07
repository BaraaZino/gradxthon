import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CylinderGeometry, Group } from 'three';
import { satinOf, stations } from '@/lib/data';
import { fromRiyadh, toRiyadhInput } from '@/lib/time';
import type { Gender, Profile } from '@/lib/types';
import { Building54 } from '../buildings/Building54';
import { Block, box, COLORS, model, Model, Plinth, Sign, Tree, type Part } from '../kit';

const GOWNS = 5;

const SIDES = [-1, 1];

/** Black cloth with the college's satin: sleeves and shoulders on a bisht, the hood on a robe. */
const gownParts: Record<Gender, (satin: string) => Part[]> = {
  ذكر: (satin) => [
    { shape: new CylinderGeometry(0.22, 0.6, 2.2, 12), color: COLORS.gown, position: [0, -1.25, 0], scale: [1, 1, 0.5] },
    { shape: box(0.95, 0.16, 0.34, 0.05), color: satin, position: [0, -0.15, 0] },
    ...SIDES.flatMap((side): Part[] => [
      { shape: box(0.06, 2.1, 0.06, 0.02), color: COLORS.gold, position: [side * 0.11, -1.27, 0.23], rotation: [-0.07, 0, side * 0.05] },
      { shape: box(0.2, 1.5, 0.3, 0.05), color: satin, position: [side * 0.36, -0.95, 0.04], rotation: [0, 0, side * 0.08] },
    ]),
  ],
  أنثى: (satin) => [
    { shape: new CylinderGeometry(0.22, 0.62, 2.2, 12), color: COLORS.gown, position: [0, -1.25, 0], scale: [1, 1, 0.5] },
    { shape: box(0.95, 0.12, 0.3, 0.05), color: satin, position: [0, -0.15, 0] },
    ...SIDES.map((side): Part => ({ shape: box(0.22, 1.1, 0.08, 0.02), color: satin, position: [side * 0.17, -0.85, 0.2], rotation: [-0.07, 0, side * 0.04] })),
  ],
};

const pickup = stations.find((station) => station.id === 'gown-pickup');
const monthFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', timeZone: 'UTC' });

/** Stands in for any pickup building we haven't modelled. */
const PlainBuilding = ({ number = '' }: { number?: string }) => (
  <group position-z={-3.8}>
    <Block size={[12.5, 4.8, 4]} color={COLORS.lilac} position={[0, 2.7, 0]} />
    <Block size={[13.1, 0.5, 4.6]} color={COLORS.white} position={[0, 5.2, 0]} />
    {[-4.7, -2.9, 2.9, 4.7].map((x) => (
      <Block key={x} size={[1.2, 1.9, 0.15]} radius={0.05} color={COLORS.white} position={[x, 3.1, 2]} />
    ))}
    <Block size={[2.6, 3.2, 0.3]} color={COLORS.deep} position={[0, 1.9, 2]} />
    <Block size={[3.4, 0.3, 1.5]} color={COLORS.gold} position={[0, 3.7, 2.5]} />
    <Sign width={1.9} height={1} lines={[{ text: number, size: 0.8, color: COLORS.white }]} background={COLORS.purple} position={[0, 4.4, 2.03]} />
  </group>
);

/** Stations 2 and 3: your pickup day on a calendar, and the gowns at your building. */
export function Gowns({ profile }: { profile: Profile | null }) {
  const rack = useRef<Group>(null);
  useFrame(({ clock }) => {
    rack.current?.children.forEach((gown, i) => {
      gown.rotation.z = Math.sin(clock.elapsedTime * 1.4 + i * 0.7) * 0.05;
    });
  });

  const gender = profile?.gender ?? 'ذكر';
  const satin = satinOf(profile) ?? COLORS.gold;
  const gown = useMemo(() => model(gownParts[gender](satin)), [gender, satin]);
  const location = (gender === 'ذكر' ? pickup?.male : pickup?.female)?.location;
  const building = location?.match(/\d+/)?.[0];
  const day = profile?.graduate?.gown_pickup_date ?? (pickup ? toRiyadhInput(fromRiyadh(pickup.opens_at)).slice(0, 10) : '');
  const month = day && monthFormat.format(new Date(day));

  return (
    <group>
      <Plinth radius={11.5} position-z={-4} />
      {building === '54' ? <Building54 position={[0, 0.3, -6.6]} scale={0.9} /> : <PlainBuilding number={building} />}

      <group position={[6.6, 0.3, 1.5]} rotation={[-0.1, -0.18, 0]}>
        <Block size={[3.7, 3.9, 0.4]} color={COLORS.white} position={[0, 2.15, 0]} />
        <Sign width={3.3} height={2.35} lines={[{ text: String(Number(day.slice(-2))), size: 0.78, color: COLORS.purple }]} position={[0, 1.6, 0.22]} />
        <Sign width={3.7} height={0.95} lines={[{ text: month, size: 0.6, color: COLORS.white }]} background={COLORS.purple} position={[0, 3.45, 0.22]} />
        {[-1, 1].map((x) => (
          <Block key={x} size={[0.22, 0.75, 0.6]} color={COLORS.gold} position={[x, 4.1, 0]} />
        ))}
      </group>

      <group position={[-5, 0.3, 2.6]} rotation-y={0.12}>
        {[-2.6, 2.6].map((x) => (
          <group key={x}>
            <Block size={[0.16, 3.5, 0.16]} radius={0.05} color={COLORS.gold} position={[x, 1.75, 0]} />
            <Block size={[0.2, 0.16, 1.5]} radius={0.05} color={COLORS.gold} position={[x, 0.08, 0]} />
          </group>
        ))}
        <Block size={[5.4, 0.16, 0.16]} radius={0.05} color={COLORS.gold} position={[0, 3.5, 0]} />
        <group ref={rack} position-y={3.45}>
          {Array.from({ length: GOWNS }, (_, i) => (
            <Model key={i} geometry={gown} position={[-2 + i, 0, 0]} rotation-y={0.35} />
          ))}
        </group>
      </group>
      <Tree position={[9.6, 0.3, -2.4]} scale={1.2} />
      <Tree position={[-9.6, 0.3, -2]} rotation-y={2} />
    </group>
  );
}
