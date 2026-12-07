import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { AdditiveBlending, BufferAttribute, Color, ConeGeometry, DoubleSide, Group } from 'three';
import type { JourneyMotion } from '@/lib/motion';
import { Block, BRAND, COLORS, Sign } from '../kit';
import { STADIUM_SCALE } from '../layout';

const BEAMS = 7;
const BEAM_LENGTH = 34;

/** A cone of light, bright where it leaves the lamp. Added light fades by going black. */
const beams = [BRAND.blue, BRAND.green, BRAND.yellow].map((color) => {
  const geometry = new ConeGeometry(2.1, BEAM_LENGTH, 18, 6, true).rotateX(Math.PI).translate(0, BEAM_LENGTH / 2, 0);
  const light = new Color(color);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const strength = (1 - position.getY(i) / BEAM_LENGTH) ** 2 * 0.5;
    colors.set([light.r * strength, light.g * strength, light.b * strength], i * 3);
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
});

const SCREEN = { background: BRAND.turquoise, backgroundEnd: BRAND.green };

interface Props {
  batch: number;
  motion: JourneyMotion;
  /** The stop from which the lights are on. */
  showFrom: number;
}

/** The stage at the west end, after the class 55 ceremony: three screens, two towers and beams fanning up. */
export function Stage({ batch, motion, showFrom }: Props) {
  const lights = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!lights.current) return;
    lights.current.visible = motion.current > showFrom - 0.3;
    lights.current.children.forEach((light, i) => {
      const spread = i - (BEAMS - 1) / 2;
      light.rotation.x = spread * 0.3 + Math.sin(clock.elapsedTime * 0.5 + i) * 0.1;
    });
  });

  return (
    <group>
      <Block size={[6, 0.9, 14]} color={COLORS.deep} position={[-22, 0.5, 0]} />
      <Block size={[1, 0.45, 6]} color={COLORS.lilac} position={[-18.7, 0.25, 0]} />
      <Block size={[0.5, 5.8, 18.5]} color={COLORS.night} position={[-25, 3.6, 0]} />
      <Sign
        {...SCREEN}
        width={7.6}
        height={4}
        lines={[
          { text: 'حفل تخرج', size: 0.2, color: COLORS.white },
          { text: `الدفعة ${batch}`, size: 0.36, color: COLORS.white },
        ]}
        position={[-24.65, 3.9, 0]}
        rotation-y={Math.PI / 2}
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Sign {...SCREEN} width={3.9} height={3.1} lines={[]} position={[-24.4, 3.6, side * 6.4]} rotation-y={Math.PI / 2 + side * 0.12} />
          <Block size={[1.5, 8.2, 1.5]} color={COLORS.purple} position={[-24.4, 4.2, side * 10]} />
          <Block size={[1.7, 0.5, 1.7]} color={COLORS.gold} position={[-24.4, 8.4, side * 10]} />
        </group>
      ))}
      {Array.from({ length: 15 }, (_, i) => (
        <mesh key={i} position={[-24.6, 6.7, (i - 7) * 1.25]}>
          <sphereGeometry args={[0.16, 8, 6]} />
          <meshBasicMaterial color="#fff6d6" toneMapped={false} />
        </mesh>
      ))}
      {[-1, 1].map((side) =>
        Array.from({ length: 6 }, (_, i) => (
          <Sign
            key={`${side}-${i}`}
            {...SCREEN}
            width={1.6}
            height={1}
            lines={[]}
            position={[(-15 + i * 13.1) * STADIUM_SCALE, 1.1, side * 36 * STADIUM_SCALE]}
            rotation-y={side > 0 ? Math.PI : 0}
          />
        )),
      )}
      <group ref={lights} position={[-24.8, 6.8, 0]}>
        {Array.from({ length: BEAMS }, (_, i) => (
          <mesh key={i} geometry={beams[i % beams.length]} rotation-z={-0.12}>
            <meshBasicMaterial vertexColors transparent blending={AdditiveBlending} side={DoubleSide} depthWrite={false} fog={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
