import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, Color, CylinderGeometry, DoubleSide, Group, Mesh } from 'three';
import { satinOf } from '@/lib/data';
import { gateToSeatMetres, mToWorld } from '@/lib/routes';
import { seatOf, zoneBoxOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { graduateModel } from '../avatar';
import { Chevrons } from '../Chevrons';
import { COLORS, Model, YOUR_ARROWS } from '../kit';
import { STADIUM_SCALE } from '../layout';
import { GroundPath } from '../paths';
import { SeatLabel } from './SeatLabel';

const HEIGHT = 9;
const WALK_SPEED = 5.0;

/** A column of light that fades out towards the top. Added light fades by going black. */
const beam = (() => {
  const geometry = new CylinderGeometry(0.32, 0.32, HEIGHT, 18, 1, true).translate(0, HEIGHT / 2, 0);
  const gold = new Color(COLORS.gold);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) if (position.getY(i) < 1) colors.set([gold.r, gold.g, gold.b], i * 3);
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
})();

const goldBase = new Color(YOUR_ARROWS.base);
const goldLit = new Color(YOUR_ARROWS.lit);
const mixed = new Color();

interface Props {
  profile: Profile;
  /** Show the full golden walk from East Gate (3) down the real aisles to your seat (Station 9). */
  showArrivalRoute: boolean;
  reducedMotion: boolean;
  /** Asked every frame: whether the column of light over the seat is on. */
  lit?: () => boolean;
}

/**
 * Station 9 & 10 seat highlight:
 * - Lit golden carpet under your college zone
 * - Golden light beam and pulsing ring on your exact seat
 * - Animated golden route + walking guide from East Gate (3) along the real aisles to your seat
 */
export function SeatMarker({ profile, showArrivalRoute, reducedMotion, lit }: Props) {
  const light = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  const walker = useRef<Group>(null);
  const walkStarted = useRef<number | null>(null);
  const seat = useMemo(() => seatOf(profile), [profile]);
  const zoneBox = useMemo(() => zoneBoxOf(profile), [profile]);
  const route = useMemo(() => GroundPath.rounded(gateToSeatMetres(profile).map(mToWorld), 0.9, 5), [profile]);

  const area = useMemo(() => {
    if (!zoneBox) return null;
    const pad = 0.65;
    return {
      x: ((zoneBox.x0 + zoneBox.x1) / 2) * STADIUM_SCALE,
      z: ((zoneBox.z0 + zoneBox.z1) / 2) * STADIUM_SCALE,
      width: (zoneBox.x1 - zoneBox.x0 + pad * 2) * STADIUM_SCALE,
      depth: (zoneBox.z1 - zoneBox.z0 + pad * 2) * STADIUM_SCALE,
    };
  }, [zoneBox]);

  useFrame(({ clock }) => {
    if (light.current) light.current.visible = lit?.() ?? true;
    if (ring.current) {
      const pulse = reducedMotion ? 0.35 : (clock.elapsedTime * 0.7) % 1;
      ring.current.scale.setScalar(0.6 + pulse * 1.8);
      (ring.current.material as { opacity?: number }).opacity = 1 - pulse;
    }
    if (walker.current && showArrivalRoute) {
      if (reducedMotion) {
        const end = route.at(route.length);
        walker.current.visible = true;
        walker.current.position.set(end.x, 0.16, end.z);
        walker.current.rotation.y = -Math.PI / 2;
      } else {
        // Walk cleanly once each time you visit station 9, then stay at your seat (no looping or duplicate figure).
        let ancestor = walker.current.parent;
        let shown = true;
        while (ancestor) {
          if (!ancestor.visible) { shown = false; break; }
          ancestor = ancestor.parent;
        }
        if (!shown) {
          walkStarted.current = null;
        } else {
          const now = clock.elapsedTime;
          if (walkStarted.current === null) walkStarted.current = now;
          const walkDuration = route.length / WALK_SPEED;
          const elapsed = now - walkStarted.current;
          const dist = Math.min(route.length, elapsed * WALK_SPEED);
          const { x, z, heading } = route.at(dist);
          const moving = elapsed < walkDuration;
          const bob = moving ? Math.abs(Math.sin(now * 7)) * 0.06 : 0;
          walker.current.visible = true;
          walker.current.position.set(x, 0.16 + bob, z);
          walker.current.rotation.y = moving ? heading : -Math.PI / 2;
        }
      }
    }
  });

  if (!seat || !area) return null;

  const goldArrowColor = (distance: number, time: number) => {
    if (reducedMotion) return goldLit;
    const wave = (((distance - time * 8) % 14) + 14) % 14;
    return mixed.copy(goldBase).lerp(goldLit, Math.max(0, 1 - (14 - wave) / 6));
  };

  return (
    <>
      {/* Highlighted gold floor carpet under your zone */}
      <mesh position={[area.x, 0.148, area.z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[area.width, area.depth]} />
        <meshBasicMaterial color={COLORS.gold} />
      </mesh>

      {/* Route from East Gate (3) → Procession Start → real aisle → your seat */}
      {showArrivalRoute && (
        <>
          <Chevrons path={route} spacing={1.45} size={0.56} height={0.21} colorAt={goldArrowColor} />
          <group ref={walker}>
            <Model geometry={graduateModel(profile.gender, satinOf(profile))} scale={0.72} />
          </group>
        </>
      )}

      {/* Your exact seat marker: beam and pulsing ring */}
      <group position={[seat.x * STADIUM_SCALE, 0.14, seat.z * STADIUM_SCALE]}>
        <mesh ref={light} geometry={beam}>
          <meshBasicMaterial vertexColors transparent blending={AdditiveBlending} side={DoubleSide} depthWrite={false} fog={false} />
        </mesh>
        <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.7}>
          <ringGeometry args={[0.52, 0.68, 32]} />
          <meshBasicMaterial color={COLORS.gold} transparent depthWrite={false} />
        </mesh>
      </group>
      {showArrivalRoute && <SeatLabel profile={profile} seat={seat} lightHeight={HEIGHT} reducedMotion={reducedMotion} onReach={(share) => light.current?.scale.setY(share)} />}
    </>
  );
}
