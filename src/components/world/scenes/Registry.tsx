import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, MathUtils } from 'three';
import { meta, satinOf } from '@/lib/data';
import type { Profile } from '@/lib/types';
import { Block, COLORS, graduateModel, Model, Plinth, Sign, Tree } from '../kit';

const ROWS = 5;
const YOUR_ROW = 2;

/** Station 1: the university hall, and the list that ticks your name. */
export function Registry({ profile }: { profile: Profile | null }) {
  const tick = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!tick.current) return;
    tick.current.scale.setScalar(MathUtils.damp(tick.current.scale.x, profile ? 1 : 0.001, 5, delta));
  });

  return (
    <group>
      <Plinth radius={9.5} />
      <Block size={[12, 0.3, 5.4]} color={COLORS.lilac} position={[-1, 0.45, -2.6]} />
      <Block size={[10.6, 3.6, 3.4]} color={COLORS.cream} position={[-1, 2.3, -3.2]} />
      {Array.from({ length: 8 }, (_, i) => (
        <Block key={i} size={[0.4, 3.5, 0.6]} color={COLORS.white} position={[-6 + i * 1.43, 2.3, -1]} />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <Block key={i} size={[0.75, 2.2, 0.1]} radius={0.05} color={COLORS.purple} position={[-5.28 + i * 1.43, 1.8, -1.5]} />
      ))}
      <Block size={[12, 0.55, 4.8]} color={COLORS.white} position={[-1, 4.3, -2.7]} />
      <Block size={[1.7, 9, 1.7]} color={COLORS.cream} position={[-4.6, 5, -4.4]} />
      <Block size={[0.5, 7.6, 0.2]} radius={0.05} color={COLORS.purple} position={[-4.6, 5, -3.5]} />
      <Block size={[2.1, 0.45, 2.1]} color={COLORS.white} position={[-4.6, 9.6, -4.4]} />
      <Block size={[0.9, 1.1, 0.9]} color={COLORS.gold} position={[-4.6, 10.3, -4.4]} />

      <group position={[2.9, 0.3, 3.1]} rotation-y={0.12}>
        <Block size={[0.22, 4, 0.22]} color={COLORS.deep} position={[-1.95, 2, -0.1]} />
        <Block size={[0.22, 4, 0.22]} color={COLORS.deep} position={[1.95, 2, -0.1]} />
        <Block size={[4.3, 3.9, 0.22]} color={COLORS.white} position={[0, 2.7, 0]} />
        <Sign
          width={3.9}
          height={0.7}
          lines={[{ text: `خريجو الدفعة ${meta.batch}`, size: 0.56, color: COLORS.white }]}
          background={COLORS.purple}
          position={[0, 4.12, 0.13]}
        />
        {Array.from({ length: ROWS }, (_, i) => (
          <group key={i} position={[0, 3.42 - i * 0.53, 0.13]}>
            <Block size={[2.5 - (i % 3) * 0.35, 0.2, 0.05]} radius={0.02} color={COLORS.lilac} position={[0.45 + (i % 3) * 0.17, 0, 0]} />
          </group>
        ))}
        <group ref={tick} position={[0, 3.42 - YOUR_ROW * 0.53, 0.26]} scale={0.001}>
          <Block size={[4.7, 0.86, 0.12]} color={COLORS.gold} />
          <Sign
            width={3.3}
            height={0.62}
            lines={[{ text: profile?.graduate?.name ?? 'اسمك هنا', size: 0.66 }]}
            background={COLORS.gold}
            position={[0.45, 0, 0.08]}
          />
          <group position={[-1.8, 0.02, 0.12]}>
            <Block size={[0.13, 0.36, 0.08]} radius={0.03} color={COLORS.purple} position={[-0.13, -0.06, 0]} rotation-z={0.75} />
            <Block size={[0.13, 0.62, 0.08]} radius={0.03} color={COLORS.purple} position={[0.13, 0.04, 0]} rotation-z={-0.62} />
          </group>
        </group>
      </group>

      <Model geometry={graduateModel(profile?.gender ?? 'أنثى', satinOf(profile))} position={[-0.9, 0.3, 3.6]} rotation-y={0.5} scale={1.15} />
      <Tree position={[-6.4, 0.3, 1.6]} scale={1.05} />
      <Tree position={[6.4, 0.3, -2]} scale={1.25} rotation-y={1} />
    </group>
  );
}
