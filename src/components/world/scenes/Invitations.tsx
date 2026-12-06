import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { ExtrudeGeometry, Group, Shape } from 'three';
import { meta } from '@/lib/data';
import type { Profile } from '@/lib/types';
import { Block, COLORS, paint, Plinth, Sign } from '../kit';

/** The number the station's text gives every graduate, used until we know who is looking. */
const DEFAULT_INVITATIONS = 2;

function triangle(width: number, height: number) {
  const shape = new Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  return new ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
}

/** Station 4: one invitation rises from the envelope for each guest you can bring. */
export function Invitations({ profile }: { profile: Profile | null }) {
  const cards = useRef<Group>(null);
  const flap = useMemo(() => triangle(6.8, 2.6), []);
  const pocket = useMemo(() => triangle(6.8, 2.5), []);
  const count = profile?.graduate?.guest_tickets ?? DEFAULT_INVITATIONS;

  useFrame(({ clock }) => {
    cards.current?.children.forEach((card, i) => {
      card.position.y = 3.9 + Math.sin(clock.elapsedTime * 1.1 + i * 0.9) * 0.22;
    });
  });

  return (
    <group>
      <Plinth radius={8} />
      <group position={[0, 0.45, 0]} rotation-x={-0.1}>
        <Block size={[7, 4.4, 0.25]} color={COLORS.lilac} position={[0, 2.2, -0.5]} />
        <mesh geometry={flap} material={paint(COLORS.lilac)} position={[0, 4.3, -0.65]} castShadow />
        <group ref={cards}>
          {Array.from({ length: count }, (_, i) => {
            const spread = i - (count - 1) / 2;
            return (
              <group key={i} position={[spread * 1.35, 3.9, -0.2 + i * 0.07]} rotation-z={-spread * 0.11}>
                <Block size={[2.3, 3.3, 0.05]} radius={0.02} color={COLORS.gold} />
                <Sign
                  width={2.1}
                  height={3.1}
                  lines={[
                    { text: 'دعوة', size: 0.2, color: COLORS.purple },
                    { text: `حفل الدفعة ${meta.batch}`, size: 0.1 },
                  ]}
                  position={[0, 0, 0.035]}
                />
              </group>
            );
          })}
        </group>
        <Block size={[7, 2.5, 0.2]} color={COLORS.white} position={[0, 1.25, 0.45]} />
        <mesh geometry={pocket} material={paint(COLORS.white)} position={[0, 0.2, 0.55]} castShadow />
        <mesh position={[0, 2.35, 0.75]} rotation-x={Math.PI / 2} material={paint(COLORS.gold)} castShadow>
          <cylinderGeometry args={[0.55, 0.55, 0.2, 32]} />
        </mesh>
      </group>
    </group>
  );
}
