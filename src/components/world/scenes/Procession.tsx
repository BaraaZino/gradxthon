import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, CylinderGeometry, Group, InstancedMesh, MathUtils, Object3D } from 'three';
import { satinOf } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { mToWorld, processionToStageAndBackMetres } from '@/lib/routes';
import { seats, STAGE_METRES } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import { graduateModel } from '../avatar';
import { Chevrons } from '../Chevrons';
import { box, COLORS, model, Model, vertexPaint, YOUR_ARROWS } from '../kit';
import { inStadium } from '../layout';
import { GroundPath } from '../paths';
import { buildCeremony, LEAD_IN, stageRise } from './ceremony';
import type { Seating } from './Crowd';
import { SeatMarker } from './SeatMarker';
import { DECK_TOP } from './Stage';

const YOUR_SIZE = 0.86;
/** Everyone else is about two thirds of your size, so you stand out. */
const WALKER_SIZE = 0.57;
const SEATED_SIZE = 0.62;
const GROUND = 0.14;
/** How fast the camera catches up with you, per second. It aims this far ahead, so that it doesn't trail behind. */
const CAMERA_EASE = 1.8;
/** Your seat lights up this many seconds before you reach it. Any earlier and the light would cross in front of you. */
const SEAT_LIGHT = 5;

const certificate = model([
  { shape: new CylinderGeometry(0.075, 0.075, 0.62, 10), color: COLORS.cream, rotation: [0, 0, Math.PI / 2] },
  { shape: new CylinderGeometry(0.085, 0.085, 0.1, 10), color: COLORS.gold, rotation: [0, 0, Math.PI / 2] },
]);
const flagModel = (color: string, isGrad: boolean) =>
  model([
    { shape: box(0.08, 2.7, 0.08, 0), color: COLORS.gold, position: [0, 1.35, 0.16] },
    { shape: box(0.05, 0.82, 1.25, 0), color, position: [0, 2.25, -0.48] },
    ...(isGrad ? [{ shape: box(0.07, 0.16, 1.26, 0), color: COLORS.gold, position: [0, 1.92, -0.48] as [number, number, number] }] : []),
  ]);

const walker = new Object3D();
const goldBase = new Color(YOUR_ARROWS.base);
const goldLit = new Color(YOUR_ARROWS.lit);
const mixed = new Color();

const share = (value: number) => MathUtils.clamp(value, 0, 1);
const [stageX, stageZ] = mToWorld(STAGE_METRES.certificatePoint);

interface Props {
  motion: JourneyMotion;
  stop: number;
  profile: Profile | null;
  seating: RefObject<Seating | null>;
  reducedMotion: boolean;
}

/**
 * Station 10, played again and again: your college comes past with you in it, you step up and receive your certificate
 * while everyone cheers, then you all walk back and sit down. The camera follows you.
 * With reduced motion it is one still picture: you on the stage, your college in front of it, and the whole route.
 */
export function Procession({ motion, stop, profile, seating, reducedMotion }: Props) {
  const time = useRef(0);
  const view = useRef<{ x: number; y: number; z: number; azimuth: number; elevation: number; radius: number } | null>(null);
  /** One set of walkers per college, each in its own satin. */
  const groups = useRef<(InstancedMesh | null)[]>([]);
  const flagsGroup = useRef<Group>(null);
  const you = useRef<Group>(null);
  const yourCertificate = useRef<Group>(null);
  const show = useMemo(() => buildCeremony(profile), [profile]);
  const flagModels = useMemo(() => show.flags.map(({ color, isGrad }) => flagModel(color, isGrad)), [show]);
  const route = useMemo(() => GroundPath.rounded(processionToStageAndBackMetres(profile).points.map(mToWorld), 1.1, 5), [profile]);
  const gender = profile?.gender ?? 'ذكر';
  const { satins, places } = useMemo(() => {
    const satins = [...new Set(show.walkers.map(({ satin }) => satin))];
    const counts = satins.map(() => 0);
    const places = show.walkers.map(({ satin }) => {
      const group = satins.indexOf(satin);
      return { group, index: counts[group]++ };
    });
    // Someone in the middle of each college says when all of it has its diplomas.
    const inCollege = (satin: string) => show.walkers.filter((person) => person.satin === satin);
    return { satins: satins.map((satin, i) => ({ satin, count: counts[i], middle: inCollege(satin)[counts[i] >> 1] })), places };
  }, [show]);
  const yourSeatIndex = show.yourSeat ? seats.indexOf(show.yourSeat) : -1;

  // Another graduate's show starts from the beginning, with everyone in their seats.
  useEffect(() => {
    time.current = -LEAD_IN / 2;
    view.current = null;
    seating.current?.fill();
    return () => motion.followView(null);
  }, [motion, seating, show]);

  /** What the camera should look at, in stadium coordinates. */
  const viewAt = (now: number) => {
    const { atSteps, backInLine, atSeat } = show.times;
    if (now > atSteps - 1.5 && now < backInLine) return { x: stageX, y: 1.7, z: stageZ, azimuth: 80, elevation: 14, radius: 5 };
    const { x, z } = show.youAt(Math.max(0, now + 1 / CAMERA_EASE));
    if (now < atSteps) return { x: MathUtils.lerp(x, stageX, 0.3), y: 1, z: MathUtils.lerp(z, stageZ, 0.3), azimuth: 70, elevation: 24, radius: 8.5 };
    return { x, y: 0.8, z, azimuth: 70, elevation: 30, radius: now < atSeat ? 8 : 6.5 };
  };

  useFrame((_, frameTime) => {
    const { onStage, offStage, atSteps, backInLine, atSeat, end } = show.times;
    if (Math.abs(motion.current - stop) > 0.6) {
      if (!view.current) return;
      view.current = null;
      motion.followView(null);
      time.current = -LEAD_IN / 2;
      seating.current?.fill();
      return;
    }

    const delta = Math.min(frameTime, 0.1);
    const settled = motion.flyingTo === null && Math.abs(motion.current - stop) < 0.01;
    if (reducedMotion) time.current = onStage + 0.01;
    else if (settled) {
      const before = time.current;
      time.current = before + delta > end ? -LEAD_IN : before + delta;
      if (before < onStage && time.current >= onStage) motion.celebrate();
    }
    const now = time.current;

    // The camera. A still picture keeps the station's own view.
    const goal = viewAt(now);
    view.current ??= goal;
    for (const key of ['x', 'y', 'z', 'azimuth', 'elevation', 'radius'] as const) {
      view.current[key] = MathUtils.damp(view.current[key], goal[key], CAMERA_EASE, delta);
    }
    if (!reducedMotion) {
      const { x, y, z, ...angles } = view.current;
      const [worldX, worldZ] = inStadium([x, z]);
      motion.followView({ stop, target: [worldX, y, worldZ], ...angles });
    }

    // Between two showings the college leaves its seats and forms up again at the start.
    const formedUp = now < 0 ? share((now + LEAD_IN) / 0.6) : 1;
    const cheering = now > onStage && now < offStage && !reducedMotion;
    const hop = (i: number, height: number, pace: number) => (reducedMotion ? 0 : Math.abs(Math.sin(now * pace + i)) * height);

    show.walkers.forEach((person, i) => {
      const isYou = person === show.yourWalker && profile !== null;
      const { x, z, heading, past, left } = show.placeOf(person, now);
      // Three abreast on the route, then one behind the other in the aisles.
      const side = person.side * Math.max(0.1, 0.5 - Math.max(0, past) * 0.15);
      walker.position.set(x + Math.cos(heading) * side, GROUND + (cheering && person.yourCollege ? hop(i, 0.3, 8) : hop(i, 0.05, 5)), z - Math.sin(heading) * side);
      walker.rotation.y = heading;
      walker.scale.setScalar(isYou ? 0.001 : Math.max(0.001, WALKER_SIZE * formedUp * share(left / 0.5)));
      walker.updateMatrix();
      groups.current[places[i].group]?.setMatrixAt(places[i].index, walker.matrix);

      const back = isYou ? share((now - atSeat) / 0.4) : share(-left / 1.5);
      for (const seat of person.seats) seating.current?.setPresence(seat, seat === yourSeatIndex ? 0 : Math.max(1 - formedUp, back));
    });
    satins.forEach(({ satin, middle }, i) => {
      const mesh = groups.current[i];
      if (!mesh) return;
      mesh.geometry = graduateModel(gender, satin, show.hasDiploma(middle, now));
      mesh.instanceMatrix.needsUpdate = true;
    });

    flagsGroup.current?.children.forEach((flag, i) => {
      if (!show.flags[i]) return;
      const { x, z, heading, left } = show.placeOf(show.flags[i], now);
      flag.position.set(x, GROUND, z);
      flag.rotation.y = heading;
      flag.scale.setScalar(Math.max(0.001, formedUp * share(left / 0.8)));
    });

    if (!you.current) return;
    const seated = now >= atSeat || now < -LEAD_IN / 2;
    const { x, z, heading } = show.youAt(seated ? atSeat : now);
    const rise = now > atSteps && now < backInLine ? stageRise(x) * DECK_TOP : 0;
    you.current.position.set(x, Math.max(GROUND, rise) + (seated ? 0 : cheering ? hop(0, 0.28, 7) : hop(0, 0.06, 6)), z);
    // On the stage you face the audience, and in your seat you face the stage.
    const facing = now > onStage - 0.4 && now < offStage ? Math.PI / 2 : seated ? -Math.PI / 2 : heading;
    const turn = Math.atan2(Math.sin(facing - you.current.rotation.y), Math.cos(facing - you.current.rotation.y));
    you.current.rotation.y += turn * (reducedMotion ? 1 : 1 - Math.exp(-9 * delta));
    const size = MathUtils.lerp(YOUR_SIZE, SEATED_SIZE, seated ? share(now < 0 ? 1 : (now - atSeat) / 0.4) : 0);
    you.current.scale.setScalar(Math.max(0.001, size * (now < 0 ? Math.min(1, Math.abs(now + LEAD_IN / 2) * 4) : 1)));
    if (yourCertificate.current) yourCertificate.current.visible = now >= onStage || seated;
  });

  const goldArrowColor = (distance: number, clock: number) => {
    if (reducedMotion) return goldLit;
    const wave = (((distance - clock * 9) % 16) + 16) % 16;
    return mixed.copy(goldBase).lerp(goldLit, Math.max(0, 1 - (16 - wave) / 7));
  };

  return (
    <group>
      {/* The whole walk: seat, stage, and back. */}
      {profile && (
        <>
          <Chevrons path={route} spacing={1.3} size={0.42} height={0.21} lane={0.4} colorAt={goldArrowColor} />
          <SeatMarker profile={profile} showArrivalRoute={false} reducedMotion={reducedMotion} lit={() => reducedMotion || time.current > show.times.atSeat - SEAT_LIGHT} />
        </>
      )}

      {satins.map(({ satin, count }, i) => (
        <instancedMesh
          key={`${gender}-${satin}-${count}`}
          ref={(mesh) => {
            groups.current[i] = mesh;
          }}
          args={[graduateModel(gender, satin), vertexPaint, count]}
          frustumCulled={false}
          castShadow
        />
      ))}

      <group ref={flagsGroup}>
        {show.flags.map((flag, i) => (
          <group key={flag.id}>
            <Model geometry={flagModels[i]} />
            <Model geometry={graduateModel(gender, flag.satin)} scale={WALKER_SIZE} />
          </group>
        ))}
      </group>

      {profile && (
        <group ref={you} name="you">
          <Model geometry={graduateModel(profile.gender, satinOf(profile))} />
          <group ref={yourCertificate} position={[0, 0.98, 0.42]}>
            <Model geometry={certificate} />
          </group>
          <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
            <ringGeometry args={[0.52, 0.74, 28]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
          <mesh position-y={2.5} rotation-x={Math.PI}>
            <coneGeometry args={[0.3, 0.58, 4]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
        </group>
      )}
    </group>
  );
}
