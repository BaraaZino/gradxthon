import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, Mesh } from 'three';
import { satinOf } from '@/lib/data';
import { seatOf, seats, zoneOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { graduateModel } from '../avatar';
import { COLORS, Model } from '../kit';
import { STADIUM_SCALE } from '../layout';

const HEIGHT = 9;

/** A column of light that fades out towards the top. Added light fades by going black. */
const beam = (() => {
  const geometry = new CylinderGeometry(0.34, 0.34, HEIGHT, 20, 1, true).translate(0, HEIGHT / 2, 0);
  const gold = new Color(COLORS.gold);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) if (position.getY(i) < 1) colors.set([gold.r, gold.g, gold.b], i * 3);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
})();

const CARPET_MARGIN = 0.9;

/** The ground under your college's area. */
function zoneArea(profile: Profile) {
  const zone = seats.filter((seat) => seat.zone === zoneOf(profile));
  const [west, east] = [Math.min(...zone.map(({ x }) => x)), Math.max(...zone.map(({ x }) => x))];
  const [north, south] = [Math.min(...zone.map(({ z }) => z)), Math.max(...zone.map(({ z }) => z))];
  const size = (from: number, to: number) => (to - from + CARPET_MARGIN * 2) * STADIUM_SCALE;
  const middle = (from: number, to: number) => ((from + to) / 2) * STADIUM_SCALE;
  return { x: middle(west, east), z: middle(north, south), width: size(west, east), depth: size(north, south) };
}

/** Marks your college's area in gold, and your seat with a light. Without a seat, the light is in the middle of the area. */
export function SeatMarker({ profile }: { profile: Profile }) {
  const ring = useRef<Mesh>(null);
  const seat = useMemo(() => seatOf(profile), [profile]);
  const area = useMemo(() => zoneArea(profile), [profile]);
  useFrame(({ clock }) => {
    const pulse = (clock.elapsedTime * 0.7) % 1;
    ring.current?.scale.setScalar(0.6 + pulse * 1.8);
    if (ring.current) (ring.current.material as { opacity?: number }).opacity = 1 - pulse;
  });
  if (!seat) return null;
  return (
    <>
      <mesh position={[area.x, 0.15, area.z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[area.width, area.depth]} />
        <meshBasicMaterial color={COLORS.gold} />
      </mesh>
      <group position={[seat.x * STADIUM_SCALE, 0.14, seat.z * STADIUM_SCALE]}>
        <mesh geometry={beam}>
          <meshBasicMaterial vertexColors transparent blending={AdditiveBlending} side={DoubleSide} depthWrite={false} fog={false} />
        </mesh>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.7}>
          <ringGeometry args={[0.55, 0.7, 40]} />
          <meshBasicMaterial color={COLORS.gold} transparent depthTest={false} />
        </mesh>
        {profile.graduate && <Model geometry={graduateModel(profile.gender, satinOf(profile))} rotation-y={-Math.PI / 2} scale={0.62} />}
      </group>
    </>
  );
}
