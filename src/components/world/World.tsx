'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useState, type ReactNode } from 'react';
import { Color, Group, type Object3D } from 'three';
import { stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import type { Piece, Profile } from '@/lib/types';
import { Atmosphere } from './Atmosphere';
import { FIELD_OF_VIEW } from './camera';
import { CameraRig } from './CameraRig';
import { Celebration } from './Celebration';
import { Chevrons } from './Chevrons';
import { Greenery } from './Greenery';
import { BRAND, cloud, Model } from './kit';
import { landingCloudScale, landingLineVisible, landingRise } from './landingTransition';
import { LINE, PLACES, type Point, type StadiumViewMode } from './layout';
import { GroundPath } from './paths';
import { CampusBoard } from './scenes/CampusBoard';
import { Gowns } from './scenes/Gowns';
import { Invitations } from './scenes/Invitations';
import { Registry } from './scenes/Registry';
import { Stadium } from './scenes/Stadium';

const SAMPLES_PER_POINT = 24;
const linePath = GroundPath.smooth(LINE.map(({ point }) => point), SAMPLES_PER_POINT);
/** How far along the line each stop is. Stations past the end of the line stay at its end. */
const stopDistances = [0, ...stations.map(({ id }) => {
  const index = LINE.findIndex((part) => part.station === id);
  return index === -1 ? linePath.length : linePath.distanceAtSample(index * SAMPLES_PER_POINT);
})];

const PASSED = new Color(BRAND.turquoise);
const AHEAD = new Color('#ffffff');
const lineColor = new Color();

const CLOUDS: [x: number, y: number, z: number, size: number][] = [
  [92, 15, -24, 1.5], [66, 19, -34, 2], [40, 14, -36, 1.4], [14, 17, -30, 1.8], [-12, 22, -50, 1.2],
  [-30, 21, -70, 2.2], [-58, 17, -62, 1.8], [-84, 24, -40, 1.6],
];

/** Phones that struggle get fewer pixels and no shadows. */
const SLOW_FRAME = 1 / 32;
function SlowDeviceGuard({ onSlow }: { onSlow: () => void }) {
  const average = useRef(1 / 60);
  const frames = useRef(0);
  useFrame((_, delta) => {
    if (delta > 0.25) return;
    average.current += (delta - average.current) * 0.02;
    if (++frames.current > 150 && average.current > SLOW_FRAME) onSlow();
  });
  return null;
}

/**
 * Uploads Station 1's meshes, trees, clouds, arrows and shadow map onto the GPU once on initial mount (while hidden
 * behind the welcome room) so crossing the cut triggers zero shader compiles or buffer uploads.
 */
function ReadySignal({ onReady }: { onReady?: () => void }) {
  const fired = useRef(false);

  useFrame(({ gl, scene, camera }) => {
    if (fired.current) return;
    const restored: { obj: Object3D; visible: boolean; scaleY: number }[] = [];
    scene.traverse((obj) => {
      if (obj.userData.landingWarmup) {
        restored.push({ obj, visible: obj.visible, scaleY: obj.scale.y });
        obj.visible = true;
        obj.scale.y = 1;
      }
    });
    gl.compile(scene, camera);
    if (restored.length) {
      // One occluded render uploads Building 57, trees, signs, clouds, arrows and builds the initial shadow map.
      gl.render(scene, camera);
      for (const { obj, visible, scaleY } of restored) {
        obj.visible = visible;
        obj.scale.y = scaleY;
      }
    }
    fired.current = true;
    if (onReady) requestAnimationFrame(onReady);
  });
  return null;
}

function Line({ motion, reducedMotion }: { motion: JourneyMotion; reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = motion.current < 5.8 && landingLineVisible(motion, reducedMotion);
  });
  return (
    <group ref={group} userData={{ landingWarmup: true }}>
      <Chevrons
        path={linePath}
        spacing={1.7}
        size={0.72}
        height={0.02}
        colorAt={(distance) => {
          const stop = Math.min(Math.floor(motion.current), stopDistances.length - 1);
          const next = stopDistances[Math.min(stop + 1, stopDistances.length - 1)];
          const reached = stopDistances[stop] + (next - stopDistances[stop]) * (motion.current - stop);
          return lineColor.copy(AHEAD).lerp(PASSED, Math.min(1, Math.max(0, (reached - distance) / 3)));
        }}
      />
    </group>
  );
}

/** Hides the stylized pre-ceremony plinths once the journey enters the campus map and real stadium precinct. */
function PreCeremonyScenes({ motion, children }: { motion: JourneyMotion; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = motion.current < 5.8;
  });
  return <group ref={group} userData={{ landingWarmup: true }}>{children}</group>;
}

/** Rises neighbouring pre-ceremony scenes alongside Building 57 so nothing tall stands over the flat map at the cut. */
function LandingRiser({ motion, reducedMotion, children }: { motion: JourneyMotion; reducedMotion: boolean; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const scaleY = landingRise(motion, reducedMotion);
    group.current.scale.y = scaleY;
    group.current.visible = scaleY > 0.005;
  });
  return <group ref={group} userData={{ landingWarmup: true }}>{children}</group>;
}

function Clouds({ motion, reducedMotion }: { motion: JourneyMotion; reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const scale = landingCloudScale(motion, reducedMotion);
    group.current.visible = scale > 0.005;
    if (!group.current.visible) return;
    group.current.children.forEach((child, i) => {
      child.position.x = CLOUDS[i][0] + Math.sin(clock.elapsedTime * 0.08 + i * 2) * 2.5;
      child.scale.setScalar(CLOUDS[i][3] * scale);
    });
  });
  return (
    <group ref={group} userData={{ landingWarmup: true }}>
      {CLOUDS.map(([x, y, z, size]) => (
        <Model key={x} geometry={cloud} position={[x, y, z]} scale={size} castShadow={false} receiveShadow={false} />
      ))}
    </group>
  );
}

const ground = ([x, z]: Point): [number, number, number] => [x, 0, z];

interface Props {
  motion: JourneyMotion;
  profile: Profile | null;
  stadiumView: StadiumViewMode;
  reducedMotion: boolean;
  onZoneInspect?: () => void;
  /** Drawn once and then held still, as when it waits, already built, behind the welcome room. */
  paused?: boolean;
  /** Mounts later stations (Gowns, Invitations, CampusBoard, Stadium) once the landing entrance is done. */
  loadAllScenes?: boolean;
  /** Called once the first cut frame has been rendered to the GPU. */
  onReady?: () => void;
  /** The gown room at station 3: whether the graduate is in it, and the piece in their locker the camera has come up to. */
  gownRoom: { inside: boolean; focus: Piece | null };
  onFocus: (piece: Piece | null) => void;
}

/** The whole 3D journey: one world the camera travels through. */
export default function World({
  motion,
  profile,
  stadiumView,
  reducedMotion,
  onZoneInspect,
  paused = false,
  loadAllScenes = true,
  onReady,
  gownRoom,
  onFocus,
}: Props) {
  const [slow, setSlow] = useState(false);
  return (
    <Canvas
      flat
      shadows
      dpr={slow ? 1 : [1, 1.5]}
      frameloop={reducedMotion || paused ? 'demand' : 'always'}
      camera={{ fov: FIELD_OF_VIEW, near: 1, far: 700 }}
    >
      <CameraRig motion={motion} profile={profile} stadiumView={stadiumView} reducedMotion={reducedMotion} />
      <Atmosphere motion={motion} shadows={!slow} />
      <Line motion={motion} reducedMotion={reducedMotion} />
      <Clouds motion={motion} reducedMotion={reducedMotion} />
      <Greenery motion={motion} reducedMotion={reducedMotion} />
      <PreCeremonyScenes motion={motion}>
        <group position={ground(PLACES.registry)}><Registry profile={profile} motion={motion} reducedMotion={reducedMotion} /></group>
        {loadAllScenes && (
          <LandingRiser motion={motion} reducedMotion={reducedMotion}>
            <group position={ground(PLACES.gowns)}>
              <Gowns profile={profile} motion={motion} reducedMotion={reducedMotion} room={gownRoom} onFocus={onFocus} />
            </group>
            <group position={ground(PLACES.invitations)}><Invitations profile={profile} motion={motion} reducedMotion={reducedMotion} /></group>
          </LandingRiser>
        )}
      </PreCeremonyScenes>
      {loadAllScenes && <CampusBoard motion={motion} gender={profile?.gender ?? 'ذكر'} reducedMotion={reducedMotion} />}
      {loadAllScenes && (
        <group position={ground(PLACES.stadium)}>
          <Stadium motion={motion} profile={profile} reducedMotion={reducedMotion} onZoneInspect={onZoneInspect} />
        </group>
      )}
      {!reducedMotion && <Celebration motion={motion} />}
      {!slow && !reducedMotion && !paused && <SlowDeviceGuard onSlow={() => setSlow(true)} />}
      {/* Mounted last so its useFrame runs after rising groups hide themselves and before R3F's final render. */}
      <ReadySignal onReady={onReady} />
    </Canvas>
  );
}
