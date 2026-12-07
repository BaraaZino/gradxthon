import { useFrame } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { BoxGeometry, Color, CylinderGeometry, Group, InstancedMesh, MathUtils, MeshBasicMaterial, MeshLambertMaterial, Object3D, OctahedronGeometry } from 'three';
import { colleges } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { bandLabels, facultySeats, seats, vipSeats, zoneOf, type SpecialSeat } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { COLORS, paint, Sign } from '../kit';
import { STADIUM_SCALE } from '../layout';
import { guestPlaces } from './stands';

const chair = new BoxGeometry(0.17, 0.2, 0.15).translate(0, 0.1, 0);
const vipChair = new BoxGeometry(0.28, 0.26, 0.28).translate(0, 0.13, 0);
const facultyChair = new BoxGeometry(0.2, 0.2, 0.18).translate(0, 0.1, 0);
const body = new CylinderGeometry(0.06, 0.11, 0.32, 5, 1, true).translate(0, 0.3, 0);
const head = new OctahedronGeometry(0.08, 0).translate(0, 0.52, 0);
const guest = new CylinderGeometry(0.1, 0.2, 0.6, 5, 1, true).translate(0, 0.3, 0);

const GUEST_COLORS = ['#ffffff', '#ffffff', '#16181a', '#ffffff', '#ee5a5a'].map((color) => new Color(color));
const DIMMED = new Color('#1c6a66');
const collegeColors = new Map(colleges.map((college) => [college.code, new Color(college.color)]));

const places = guestPlaces();
const specialSeats: SpecialSeat[] = [...vipSeats, ...facultySeats];

/** White, so each person's own colour shows. College colours ignore the stage light, so they stay true at night. */
const tinted = new MeshLambertMaterial();
const collegeTint = new MeshBasicMaterial();

const place = new Object3D();
function setPositions(mesh: InstancedMesh | null, points: { x: number; y?: number; z: number; rotationY?: number }[], scale: number) {
  if (!mesh) return;
  points.forEach(({ x, y = 0, z, rotationY = 0 }, i) => {
    place.position.set(x * scale, y, z * scale);
    place.rotation.set(0, rotationY, 0);
    place.scale.setScalar(1);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** Lets the procession empty and fill the seats of the colleges that are walking. */
export interface Seating {
  /** 0 is an empty seat and 1 is someone sitting in it. */
  setPresence(seat: number, presence: number): void;
  /** Everyone sits down again. */
  fill(): void;
}

interface Props {
  ref: Ref<Seating>;
  motion: JourneyMotion;
  profile: Profile | null;
  /** The stop by which everyone is in their place. */
  arriveBy: number;
}

/**
 * Every field seat from seating chart V5:
 * - 2,986 graduate seats coloured by college (your college stands out; others step back gently)
 * - 75 VIP armchairs (كبار الشخصيات) and 300 diagonal Faculty chairs (هيئة التدريس) in front of the stage
 * - Ground-mounted Arabic college band labels so colour is never the only cue
 * - Spectators filling both the main bowl and the elevated North Main Grandstand
 */
export function Crowd({ ref, motion, profile, arriveBy }: Props) {
  const people = useRef<Group>(null);
  const chairs = useRef<InstancedMesh>(null);
  const vipMesh = useRef<InstancedMesh>(null);
  const facultyMesh = useRef<InstancedMesh>(null);
  const specialBodies = useRef<InstancedMesh>(null);
  const specialHeads = useRef<InstancedMesh>(null);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const guests = useRef<InstancedMesh>(null);
  const presences = useRef(new Float32Array(seats.length).fill(1));

  useImperativeHandle(ref, () => {
    const setPresence = (seat: number, presence: number) => {
      if (presences.current[seat] === presence) return;
      presences.current[seat] = presence;
      place.position.set(seats[seat].x * STADIUM_SCALE, 0, seats[seat].z * STADIUM_SCALE);
      place.rotation.set(0, 0, 0);
      place.scale.setScalar(Math.max(0.001, presence));
      place.updateMatrix();
      for (const mesh of [bodies.current, heads.current]) {
        if (!mesh) continue;
        mesh.setMatrixAt(seat, place.matrix);
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    return { setPresence, fill: () => seats.forEach((_, i) => setPresence(i, 1)) };
  }, []);

  useLayoutEffect(() => {
    for (const mesh of [chairs.current, bodies.current, heads.current]) setPositions(mesh, seats, STADIUM_SCALE);
    setPositions(vipMesh.current, vipSeats, STADIUM_SCALE);
    setPositions(facultyMesh.current, facultySeats, STADIUM_SCALE);
    setPositions(specialBodies.current, specialSeats, STADIUM_SCALE);
    setPositions(specialHeads.current, specialSeats, STADIUM_SCALE);
    setPositions(guests.current, places, 1);
    places.forEach((_, i) => guests.current?.setColorAt(i, GUEST_COLORS[(i * 7 + (i >> 3)) % GUEST_COLORS.length]));
    if (guests.current?.instanceColor) guests.current.instanceColor.needsUpdate = true;
  }, []);

  useLayoutEffect(() => {
    if (!bodies.current) return;
    const yourZone = profile && zoneOf(profile);
    const color = new Color();
    seats.forEach(({ zone }, i) => {
      color.copy(collegeColors.get(zone.split('-')[0]) ?? DIMMED);
      if (yourZone && zone !== yourZone) color.lerp(DIMMED, zone.startsWith(`${profile.collegeCode}-`) ? 0.15 : 0.38);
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
      {/* Graduate, VIP (75) and diagonal Faculty (300) chairs — present even during rehearsal */}
      <instancedMesh ref={chairs} args={[chair, paint('#ffffff'), seats.length]} position-y={0.12} />
      <instancedMesh ref={vipMesh} args={[vipChair, paint(COLORS.gold), vipSeats.length]} position-y={0.12} />
      <instancedMesh ref={facultyMesh} args={[facultyChair, paint(COLORS.cream), facultySeats.length]} position-y={0.12} />

      {/* Ground-mounted Arabic labels for VIP, Faculty, and every college/women band */}
      <Sign
        width={4.0}
        height={0.78}
        lines={[{ text: 'كبار الشخصيات (75)', size: 0.56, color: COLORS.night }]}
        background={COLORS.gold}
        position={[-39.5 * STADIUM_SCALE, 0.15, -19.2 * STADIUM_SCALE]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
      />
      <Sign
        width={4.2}
        height={0.78}
        lines={[{ text: 'هيئة التدريس (300)', size: 0.54, color: COLORS.white }]}
        background={COLORS.deep}
        position={[-33.2 * STADIUM_SCALE, 0.15, 33.4 * STADIUM_SCALE]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
      />
      {bandLabels.map((band) => {
        const isYours =
          profile &&
          (band.isWomen
            ? profile.gender === 'أنثى' && ((band.category === 'FB' && profile.degree === 'بكالوريوس') || (band.category === 'FG' && profile.degree !== 'بكالوريوس'))
            : profile.gender === 'ذكر' && band.collegeCode === profile.collegeCode);
        return (
          <Sign
            key={band.id}
            width={band.width * STADIUM_SCALE * 1.15}
            height={0.74}
            lines={[{ text: band.text, size: 0.54, color: isYours ? COLORS.night : COLORS.white }]}
            background={isYours ? COLORS.gold : band.isWomen ? COLORS.purple : band.color}
            position={[band.x * STADIUM_SCALE, 0.155, band.z * STADIUM_SCALE]}
            rotation={[-Math.PI / 2, 0, Math.PI / 2]}
          />
        );
      })}

      {/* Seated people appear once graduates and guests arrive on ceremony night */}
      <group ref={people}>
        <instancedMesh ref={bodies} args={[body, collegeTint, seats.length]} position-y={0.12} />
        <instancedMesh ref={heads} args={[head, paint('#ffffff'), seats.length]} position-y={0.12} />
        <instancedMesh ref={specialBodies} args={[body, paint(COLORS.night), specialSeats.length]} position-y={0.12} />
        <instancedMesh ref={specialHeads} args={[head, paint('#ffffff'), specialSeats.length]} position-y={0.12} />
        <instancedMesh ref={guests} args={[guest, tinted, places.length]} />
      </group>
    </group>
  );
}
