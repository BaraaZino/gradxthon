import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import { Color, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';
import { BOARD_TO_STADIUM } from '@/lib/campusCoord';
import { meta, satinOf, stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import {
  mToWorld,
  PROCESSION_GATE_M,
  PROCESSION_START_M,
  seatToExitMetres,
  STADIUM_EXITS,
  STADIUM_GATES,
  STUDENT_ARCH_M,
} from '@/lib/routes';
import type { Gender, Profile } from '@/lib/types';
import { drawPrecinctMap } from '../campusMap';
import { Chevrons } from '../Chevrons';
import {
  CUT_BOARD_M,
  CUT_STADIUM_LOCAL,
  PRECINCT_MAP_HALF_M,
  precinctMapOpacity,
  precinctRise,
} from '../gateTransition';
import { Block, BRAND, COLORS, mix, Model, paint, Sign, vertexPaint } from '../kit';
import { PROCESSION, STADIUM, STADIUM_SCALE, type Point } from '../layout';
import { March } from '../March';
import { GroundPath, processionPath } from '../paths';
import { Crowd, type Seating } from './Crowd';
import { GateWalk } from './GateWalk';
import { Procession } from './Procession';
import { SeatMarker } from './SeatMarker';
import { Stage } from './Stage';
import { buildPitchMarkings, buildStadiumArchitecture, buildStands, ovalPoint } from './stands';
import { Surroundings } from './Surroundings';
import { ZoneInspector } from './ZoneInspector';

const stopOf = (id: string) => stations.findIndex((station) => station.id === id) + 1;
const gateStation = stations.find(({ id }) => id === 'gate');
const exitStation = stations.find(({ id }) => id === 'after');

/** Lays a shape on the ground. These shapes are the same on their north and south sides, so the flip doesn't show. */
const flat = (shape: Shape) => new ShapeGeometry(shape, 24).rotateX(-Math.PI / 2);

function oval(radius: number) {
  const shape = new Shape();
  for (let i = 0; i < 96; i++) {
    const [x, z] = ovalPoint(i / 96, radius);
    if (i) shape.lineTo(x, z);
    else shape.moveTo(x, z);
  }
  return shape.closePath();
}

/** A rectangle with round corners that follows the procession route, grown or shrunk by a margin. */
function aroundSeats(margin: number) {
  const { west, east, north, south, corner } = PROCESSION;
  const [x0, x1, z0, z1, r] = [west - margin, east + margin, north - margin, south + margin, corner + margin];
  const shape = new Shape();
  shape.moveTo(x0 + r, z0);
  shape.lineTo(x1 - r, z0);
  shape.absarc(x1 - r, z0 + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x1, z1 - r);
  shape.absarc(x1 - r, z1 - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x0 + r, z1);
  shape.absarc(x0 + r, z1 - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, z0 + r);
  shape.absarc(x0 + r, z0 + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

const routeShape = aroundSeats(1.1);
routeShape.holes.push(aroundSeats(-1.1));
const ground = {
  apron: flat(oval(STADIUM.outer + 2.2)),
  concourse: flat(oval(STADIUM.inner + 2.5)),
  track: flat(oval(19.5)),
  route: flat(routeShape),
  grass: flat(aroundSeats(-1.3)),
};
const stands = buildStands();
const stadiumArchitecture = buildStadiumArchitecture();
const pitchMarkings = buildPitchMarkings();

/** Shows its children only while the camera is near the given stops. */
function Near({ motion, from, to, children }: { motion: JourneyMotion; from: number; to: number; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = motion.current > from - 0.6 && motion.current < to + 0.6;
  });
  return <group ref={group}>{children}</group>;
}

/** The south-east opening. Graduates come in here, and the women later leave here, so it only ever carries one of its two signs. */
function EastOpening({ motion, exitStop, entrance, exit }: { motion: JourneyMotion; exitStop: number; entrance: ReactNode; exit: ReactNode }) {
  const signs = useRef<Group>(null);
  useFrame(() => {
    const leaving = motion.current > exitStop - 0.6;
    signs.current?.children.forEach((sign, i) => (sign.visible = leaving === (i === 1)));
  });
  return (
    <group ref={signs}>
      {entrance}
      {exit}
    </group>
  );
}

/** A ceremonial frame around a gate or exit opening, with a double-sided Arabic banner on top. */
function Gateway({ at: [x, z], label, color }: { at: Point; label: string; color: string }) {
  const side = Math.sign(x) * STADIUM.straight;
  return (
    <group position={[x, 0, z]} rotation-y={Math.atan2(x - side, z)}>
      {[-2.5, 2.5].map((post) => (
        <Block key={post} size={[0.7, 5.4, 0.9]} color={color} position={[post, 2.7, 0.2]} />
      ))}
      <Block size={[6.6, 1.65, 1]} color={color} position={[0, 5.8, 0.2]} />
      <Sign width={6} height={1.2} lines={[{ text: label, size: 0.56, color: COLORS.night }]} background={COLORS.gold} position={[0, 5.8, 0.74]} />
      <Sign
        width={6}
        height={1.2}
        lines={[{ text: label, size: 0.56, color: COLORS.night }]}
        background={COLORS.gold}
        position={[0, 5.8, -0.34]}
        rotation-y={Math.PI}
      />
    </group>
  );
}

const routeBase = new Color(BRAND.blue);
const routeLit = new Color(COLORS.gold);
const mixed = new Color();
const eastGatePos = mToWorld(STADIUM_GATES[2].at);
const maleExitPos = mToWorld(STADIUM_EXITS.ذكر.outer);
const marchGatePos = mToWorld(PROCESSION_GATE_M);
const studentArchPos = mToWorld(STUDENT_ARCH_M);
const marchStartPos = mToWorld(PROCESSION_START_M);

const PRECINCT_MAP_SIZE_U = 2 * PRECINCT_MAP_HALF_M * STADIUM_SCALE;
const PRECINCT_MAP_RY = (-BOARD_TO_STADIUM.angleDeg * Math.PI) / 180;

/**
 * High-resolution flat campus map laid over the stadium precinct only during the station 7 <-> 8 transition,
 * kept out of fog so it matches the flat board seamlessly at the cut and fades completely away at rest.
 */
function PrecinctMapOverlay({ motion, reducedMotion }: { motion: JourneyMotion; reducedMotion: boolean }) {
  const texture = useMemo(() => (reducedMotion ? null : drawPrecinctMap(1536, CUT_BOARD_M, PRECINCT_MAP_HALF_M)), [reducedMotion]);
  const mesh = useRef<Mesh>(null);
  const material = useRef<MeshBasicMaterial>(null);

  useFrame(() => {
    const opacity = precinctMapOpacity(motion, reducedMotion);
    if (mesh.current) mesh.current.visible = opacity > 0.005;
    if (material.current) material.current.opacity = opacity;
  });

  if (!texture) return null;
  return (
    <group position={[CUT_STADIUM_LOCAL[0], 0.22, CUT_STADIUM_LOCAL[1]]} rotation-y={PRECINCT_MAP_RY}>
      <mesh ref={mesh} rotation-x={-Math.PI / 2} visible={false} renderOrder={10}>
        <planeGeometry args={[PRECINCT_MAP_SIZE_U, PRECINCT_MAP_SIZE_U]} />
        <meshBasicMaterial ref={material} map={texture} toneMapped={false} transparent depthWrite={false} fog={false} />
      </mesh>
    </group>
  );
}

/** Stations 5 and 8 to 11: real-life KFUPM Stadium (Building 36), surroundings, CAD seating, and routes. */
export function Stadium({
  motion,
  profile,
  reducedMotion,
  onZoneInspect,
}: {
  motion: JourneyMotion;
  profile: Profile | null;
  reducedMotion: boolean;
  onZoneInspect?: () => void;
}) {
  const seating = useRef<Seating>(null);
  const rising = useRef<Group>(null);
  const gender = profile?.gender ?? 'ذكر';
  const genders: Gender[] = profile ? [profile.gender] : ['ذكر', 'أنثى'];
  const exitLabel = (group: Gender) => (group === 'ذكر' ? exitStation?.male : exitStation?.female)?.exit ?? STADIUM_EXITS[group].name;
  const gateLabel = (gender === 'ذكر' ? gateStation?.male : gateStation?.female)?.stadium_gate ?? `${STADIUM_GATES[2].name} (3)`;

  const exitPaths = useMemo(
    () => ({
      ذكر: GroundPath.rounded(seatToExitMetres('ذكر', profile).map(mToWorld), 1.0, 5),
      أنثى: GroundPath.rounded(seatToExitMetres('أنثى', profile).map(mToWorld), 1.0, 5),
    }),
    [profile],
  );

  useFrame(() => {
    if (!rising.current) return;
    const scaleY = precinctRise(motion, reducedMotion);
    rising.current.scale.y = scaleY;
    rising.current.visible = scaleY > 0.005;
  });

  /** Light runs along the arrows in the direction to walk (static under reduced motion). */
  const runningLight = (distance: number, time: number) => {
    if (reducedMotion) return routeLit;
    const wave = (((distance - time * 7) % 22) + 22) % 22;
    return mixed.copy(routeBase).lerp(routeLit, Math.max(0, 1 - (22 - wave) / 9));
  };

  return (
    <group>
      <PrecinctMapOverlay motion={motion} reducedMotion={reducedMotion} />
      <group ref={rising}>
      {/* Surrounding roads (Schools Rd, Stadium Access Rd), KFUPM stand sign & Guest Gates */}
      <Surroundings motion={motion} gatherUntil={stopOf('gate')} />

      {/* Stadium ground layers: outer apron, concrete inner concourse, terracotta track, procession lane, pitch & white lines */}
      <mesh geometry={ground.apron} material={paint(COLORS.cream)} position-y={0.04} receiveShadow />
      <mesh geometry={ground.concourse} material={paint(mix(BRAND.beige, BRAND.sand, 0.3))} position-y={0.06} receiveShadow />
      <mesh geometry={ground.track} material={paint(COLORS.track)} position-y={0.08} receiveShadow />
      <mesh geometry={ground.route} material={paint(COLORS.route)} position-y={0.11} receiveShadow />
      <mesh geometry={ground.grass} material={paint(COLORS.pitch)} position-y={0.115} receiveShadow />
      <Model geometry={pitchMarkings} position-y={0.132} castShadow={false} />

      {/* Vertex-coloured stepped bowl + North Main Grandstand + B36 west complex + 4 floodlight towers */}
      <mesh geometry={stands} material={vertexPaint} castShadow receiveShadow />
      <Model geometry={stadiumArchitecture} />

      {/* Everyone's route. From station 9 on you have a route of your own, and two sets of arrows would cross. */}
      <Near motion={motion} from={stopOf('rehearsal')} to={stopOf(profile ? 'gate' : 'certificate')}>
        <Chevrons path={processionPath} spacing={2.4} size={0.6} height={0.16} colorAt={runningLight} />
      </Near>

      {/* Iconic 4-pier Procession Gate (بوابة المسيرة) on the north straightaway */}
      <group position={[marchGatePos[0], 0, marchGatePos[1]]}>
        {[-1.55, -0.52, 0.52, 1.55].map((dx) => (
          <group key={dx}>
            <Block size={[0.32, 3.0, 0.34]} color={COLORS.gold} position={[dx, 1.5, -1.5]} radius={0.04} />
            <Block size={[0.32, 3.0, 0.34]} color={COLORS.gold} position={[dx, 1.5, 1.5]} radius={0.04} />
          </group>
        ))}
        <Block size={[3.6, 0.55, 3.45]} color={COLORS.deep} position={[0, 3.15, 0]} radius={0.06} />
        <Sign
          width={3.1}
          height={0.75}
          lines={[{ text: 'بوابة المسيرة', size: 0.58, color: COLORS.night }]}
          background={COLORS.gold}
          position={[0, 3.18, 1.76]}
        />
        <Sign
          width={3.1}
          height={0.75}
          lines={[{ text: 'بوابة المسيرة', size: 0.58, color: COLORS.night }]}
          background={COLORS.gold}
          position={[0, 3.18, -1.76]}
          rotation-y={Math.PI}
        />
      </group>

      {/* East track Student Entrance arch (from seating chart V5) */}
      <group position={[studentArchPos[0], 0, studentArchPos[1]]}>
        {[-1.4, 1.4].map((dx) => (
          <Block key={dx} size={[0.28, 2.4, 0.28]} color={COLORS.green} position={[dx, 1.2, 0]} radius={0.03} />
        ))}
        <Block size={[3.2, 0.42, 0.38]} color={COLORS.green} position={[0, 2.55, 0]} radius={0.04} />
      </group>

      {/* Procession start ground marker (نقطة بداية المسيرة) shown on arrival & seating */}
      <Near motion={motion} from={stopOf('gate')} to={stopOf('seating')}>
        <Sign
          width={3.8}
          height={0.85}
          lines={[{ text: 'بداية المسيرة', size: 0.54, color: COLORS.white }]}
          background={COLORS.green}
          position={[marchStartPos[0] + 1.8, 0.19, marchStartPos[1]]}
          rotation={[-Math.PI / 2, 0, Math.PI / 2]}
        />
      </Near>

      <EastOpening
        motion={motion}
        exitStop={stopOf('after')}
        entrance={<Gateway at={eastGatePos} label={gateLabel} color={COLORS.purple} />}
        exit={<Gateway at={eastGatePos} label={exitLabel('أنثى')} color={COLORS.deep} />}
      />
      <Gateway at={maleExitPos} label={exitLabel('ذكر')} color={COLORS.deep} />

      <Stage batch={meta.batch} motion={motion} showFrom={stopOf('gate')} reducedMotion={reducedMotion} />
      <Crowd ref={seating} motion={motion} profile={profile} arriveBy={stopOf('gate')} />
      <ZoneInspector motion={motion} from={stopOf('seating')} to={stopOf('certificate')} onInspect={onZoneInspect} />

      {/* Station 5: Rehearsal — small group practising the procession */}
      <Near motion={motion} from={stopOf('rehearsal')} to={stopOf('rehearsal')}>
        {!reducedMotion && (
          <March path={processionPath} gender={gender} satin={satinOf(profile)} count={36} abreast={2} spacing={0.95} speed={2.4} size={0.62} />
        )}
      </Near>

      {/* Station 8: Gathering inside Building 54 and walking through its car park & Schools Rd crossing to East Gate (3) */}
      <Near motion={motion} from={stopOf('gate')} to={stopOf('gate')}>
        <GateWalk motion={motion} stop={stopOf('gate')} profile={profile} reducedMotion={reducedMotion} />
      </Near>

      {/* Station 9: Gate → Seat golden walk & seat beacon */}
      <Near motion={motion} from={stopOf('seating')} to={stopOf('seating')}>
        {profile && <SeatMarker profile={profile} showArrivalRoute reducedMotion={reducedMotion} />}
      </Near>

      {/* Station 10: Your college walks to the stage and back, with your seat lit as the place to return to */}
      <Near motion={motion} from={stopOf('certificate')} to={stopOf('certificate')}>
        <Procession motion={motion} stop={stopOf('certificate')} profile={profile} seating={seating} reducedMotion={reducedMotion} />
      </Near>

      {/* Station 11: Accurate seat-to-exit route (Men via 4 m cross-aisle → SW exit; Women via east lane → SE exit) */}
      <Near motion={motion} from={stopOf('after')} to={stopOf('after')}>
        {genders.map((group) => (
          <group key={group}>
            <Chevrons path={exitPaths[group]} spacing={1.65} size={0.68} height={0.22} colorAt={runningLight} />
            {!reducedMotion && (
              <March path={exitPaths[group]} gender={group} satin={satinOf(profile)} count={24} abreast={2} spacing={2.2} speed={2.2} size={0.85} />
            )}
          </group>
        ))}
      </Near>
      </group>
    </group>
  );
}
