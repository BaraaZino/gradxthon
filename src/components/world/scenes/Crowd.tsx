import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, MathUtils, MeshBasicMaterial, MeshLambertMaterial, Object3D, OctahedronGeometry } from 'three';
import { colleges } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { seats, zoneOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { BRAND, paint } from '../kit';
import { STADIUM_SCALE } from '../layout';
import { guestPlaces } from './stands';

const chair = new BoxGeometry(0.17, 0.2, 0.15).translate(0, 0.1, 0);
const body = new CylinderGeometry(0.06, 0.11, 0.32, 5, 1, true).translate(0, 0.3, 0);
const head = new OctahedronGeometry(0.08, 0).translate(0, 0.52, 0);
const guest = new CylinderGeometry(0.1, 0.2, 0.6, 5, 1, true).translate(0, 0.3, 0);

const GUEST_COLORS = ['#ffffff', '#ffffff', '#16181a', '#ffffff', '#ee5a5a'].map((color) => new Color(color));
const DIMMED = new Color(BRAND.turquoise);
const collegeColors = new Map(colleges.map((college) => [college.code, new Color(college.color)]));

const places = guestPlaces();
/** White, so each person's own colour shows. College colours ignore the stage light, so they stay true at night. */
const tinted = new MeshLambertMaterial();
const collegeTint = new MeshBasicMaterial();

const place = new Object3D();
function setPositions(mesh: InstancedMesh | null, points: { x: number; y?: number; z: number }[], scale: number) {
  if (!mesh) return;
  points.forEach(({ x, y = 0, z }, i) => {
    place.position.set(x * scale, y, z * scale);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

interface Props {
  motion: JourneyMotion;
  profile: Profile | null;
  /** The stop by which everyone is in their place. */
  arriveBy: number;
}

/** One chair per graduate, filled on ceremony night. Your college keeps its colour and the rest step back. */
export function Crowd({ motion, profile, arriveBy }: Props) {
  const people = useRef<Group>(null);
  const chairs = useRef<InstancedMesh>(null);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const guests = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    for (const mesh of [chairs.current, bodies.current, heads.current]) setPositions(mesh, seats, STADIUM_SCALE);
    setPositions(guests.current, places, 1);
    places.forEach((_, i) => guests.current?.setColorAt(i, GUEST_COLORS[(i * 7 + (i >> 3)) % GUEST_COLORS.length]));
  }, []);

  useLayoutEffect(() => {
    if (!bodies.current) return;
    const yourZone = profile && zoneOf(profile);
    const color = new Color();
    seats.forEach(({ zone }, i) => {
      color.copy(collegeColors.get(zone.split('-')[0]) ?? DIMMED);
      if (yourZone && zone !== yourZone) color.lerp(DIMMED, zone.startsWith(`${profile.collegeCode}-`) ? 0.15 : 0.35);
      bodies.current?.setColorAt(i, color);
    });
    if (bodies.current.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  }, [profile]);

  useFrame(() => {
    if (!people.current) return;
    const arrived = MathUtils.smoothstep(motion.current, arriveBy - 0.7, arriveBy);
    people.current.visible = arrived > 0;
    people.current.scale.y = Math.max(0.001, arrived);
  });

  return (
    <group>
      <instancedMesh ref={chairs} args={[chair, paint('#ffffff'), seats.length]} position-y={0.12} />
      <group ref={people}>
        <instancedMesh ref={bodies} args={[body, collegeTint, seats.length]} position-y={0.12} />
        <instancedMesh ref={heads} args={[head, paint('#ffffff'), seats.length]} position-y={0.12} />
        <instancedMesh ref={guests} args={[guest, tinted, places.length]} />
      </group>
    </group>
  );
}
