import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, MathUtils } from 'three';
import { meta } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import type { Profile } from '@/lib/types';
import { Building57 } from '../buildings/Building57';
import { GraduateAvatar } from '../GraduateAvatar';
import { Block, COLORS, Plinth, Sign, Tree } from '../kit';

const ROWS = 5;
const YOUR_ROW = 2;

interface Props {
  profile: Profile | null;
  motion: JourneyMotion;
  reducedMotion: boolean;
}

/** Station 1: building 57, the list that ticks your name, and you on the plaza beside it. */
export function Registry({ profile, motion, reducedMotion }: Props) {
  const tick = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!tick.current) return;
    tick.current.scale.setScalar(MathUtils.damp(tick.current.scale.x, profile ? 1 : 0.001, 5, delta));
  });

  return (
    <group>
      <Plinth radius={13} />
      <Building57 position={[0.8, 0.32, -4.2]} />

      <group position={[8.2, 0.3, -0.4]} rotation-y={0.55}>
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

      {profile && (
        <GraduateAvatar key={profile.graduate?.student_id} motion={motion} profile={profile} reducedMotion={reducedMotion} position={[6, 0.34, 2.2]} rotation={0.36} />
      )}
      <Tree position={[-8.2, 0.3, 6.4]} scale={1.05} />
      <Tree position={[12, 0.3, -6.6]} scale={1.25} rotation-y={1} />
    </group>
  );
}
