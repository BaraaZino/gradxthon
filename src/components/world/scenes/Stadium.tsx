import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import { Color, Group, Shape, ShapeGeometry } from 'three';
import { meta, satinOf, stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import type { Gender, Profile } from '@/lib/types';
import { Chevrons } from '../Chevrons';
import { Block, BRAND, COLORS, paint, Sign } from '../kit';
import { EAST_GATE, EXITS, PROCESSION, STADIUM, STADIUM_SCALE, type Point } from '../layout';
import { March } from '../March';
import { GroundPath, processionPath } from '../paths';
import { Crowd } from './Crowd';
import { Procession } from './Procession';
import { SeatMarker } from './SeatMarker';
import { Stage } from './Stage';
import { buildStands, ovalPoint } from './stands';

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
const ground = { apron: flat(oval(STADIUM.outer + 1.5)), track: flat(oval(19.5)), route: flat(routeShape), grass: flat(aroundSeats(-1.3)) };
const stands = buildStands();

/** Shows its children only while the camera is near the given stops. */
function Near({ motion, from, to, children }: { motion: JourneyMotion; from: number; to: number; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = motion.current > from - 0.6 && motion.current < to + 0.6;
  });
  return <group ref={group}>{children}</group>;
}

/** A frame around an opening in the stands, with its name on top. */
function Gateway({ at: [x, z], label, color }: { at: Point; label: string; color: string }) {
  const side = Math.sign(x) * STADIUM.straight;
  return (
    <group position={[x, 0, z]} rotation-y={Math.atan2(x - side, z)}>
      {[-2.5, 2.5].map((post) => (
        <Block key={post} size={[0.7, 5.6, 0.9]} color={color} position={[post, 2.8, 0.2]} />
      ))}
      <Block size={[6.6, 1.7, 1]} color={color} position={[0, 6, 0.2]} />
      <Sign width={6} height={1.25} lines={[{ text: label, size: 0.58, color: COLORS.night }]} background={COLORS.gold} position={[0, 6, 0.74]} />
    </group>
  );
}

const routeBase = new Color(BRAND.blue);
const routeLit = new Color(COLORS.gold);
const mixed = new Color();
/** Light runs along the arrows in the direction to walk. */
const runningLight = (distance: number, time: number) => {
  const wave = (((distance - time * 7) % 22) + 22) % 22;
  return mixed.copy(routeBase).lerp(routeLit, Math.max(0, 1 - (22 - wave) / 9));
};

const [gx, gz] = EAST_GATE.outside;
const arrivalPath = GroundPath.smooth([[gx + 12, gz + 3], EAST_GATE.outside, EAST_GATE.outer, EAST_GATE.inner, [PROCESSION.east, PROCESSION.south - 4]]);
const exitPaths = {
  ذكر: GroundPath.smooth([EXITS.ذكر.inner, EXITS.ذكر.outer, EXITS.ذكر.outside]),
  أنثى: GroundPath.smooth([EXITS.أنثى.inner, EXITS.أنثى.outer, EXITS.أنثى.outside]),
};

/** Stations 5 and 8 to 11: nearly empty for the rehearsal, full and lit on ceremony night. */
export function Stadium({ motion, profile }: { motion: JourneyMotion; profile: Profile | null }) {
  const gender = profile?.gender ?? 'ذكر';
  const genders: Gender[] = profile ? [profile.gender] : ['ذكر', 'أنثى'];
  const exitLabel = (group: Gender) => (group === 'ذكر' ? exitStation?.male : exitStation?.female)?.exit ?? '';

  return (
    <group>
      <mesh geometry={ground.apron} material={paint(COLORS.lawn)} position-y={0.04} receiveShadow />
      <mesh geometry={ground.track} material={paint(COLORS.track)} position-y={0.08} receiveShadow />
      <mesh geometry={ground.route} material={paint(COLORS.route)} position-y={0.12} receiveShadow />
      <mesh geometry={ground.grass} material={paint(COLORS.pitch)} position-y={0.12} receiveShadow />
      <mesh geometry={stands} material={paint(COLORS.stands)} castShadow receiveShadow />
      <Chevrons path={processionPath} spacing={2.4} size={0.62} height={0.16} colorAt={runningLight} />

      <group position={[16 * STADIUM_SCALE, 0, PROCESSION.north]}>
        {[-1.6, 1.6].map((z) => (
          <Block key={z} size={[2.4, 2.8, 0.35]} color={COLORS.gold} position={[0, 1.4, z]} />
        ))}
        <Block size={[2.4, 0.45, 3.6]} color={COLORS.gold} position={[0, 2.9, 0]} />
      </group>

      <Gateway at={EAST_GATE.outer} label={(gender === 'ذكر' ? gateStation?.male : gateStation?.female)?.stadium_gate ?? ''} color={COLORS.purple} />
      {(['ذكر', 'أنثى'] as const).map((group) => (
        <Gateway key={group} at={EXITS[group].outer} label={exitLabel(group)} color={COLORS.deep} />
      ))}

      <Stage batch={meta.batch} motion={motion} showFrom={stopOf('gate')} />
      <Crowd motion={motion} profile={profile} arriveBy={stopOf('gate')} />

      <Near motion={motion} from={stopOf('rehearsal')} to={stopOf('rehearsal')}>
        <March path={processionPath} gender={gender} satin={satinOf(profile)} count={36} abreast={2} spacing={0.95} speed={2.4} size={0.62} />
      </Near>
      <Near motion={motion} from={stopOf('gate')} to={stopOf('gate')}>
        <March path={arrivalPath} gender={gender} satin={satinOf(profile)} count={26} abreast={2} spacing={2.3} speed={1.7} size={1.05} />
      </Near>
      <Near motion={motion} from={stopOf('seating')} to={stopOf('certificate')}>
        {profile && <SeatMarker profile={profile} />}
      </Near>
      <Near motion={motion} from={stopOf('certificate')} to={stopOf('certificate')}>
        <Procession motion={motion} stop={stopOf('certificate')} profile={profile} />
      </Near>
      <Near motion={motion} from={stopOf('after')} to={stopOf('after')}>
        {genders.map((group) => (
          <group key={group}>
            <Chevrons path={exitPaths[group]} spacing={2.1} size={1.1} height={0.22} colorAt={runningLight} />
            <March path={exitPaths[group]} gender={group} satin={satinOf(profile)} count={24} abreast={2} spacing={2.4} speed={2} size={0.95} />
          </group>
        ))}
      </Near>
    </group>
  );
}
