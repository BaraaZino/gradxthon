import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, MathUtils, Object3D } from 'three';
import { BUILDING_54_M } from '@/lib/campusCoord';
import { satinOf } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { gateArrivalMetres, mToWorld } from '@/lib/routes';
import type { Profile } from '@/lib/types';
import { graduateModel } from '../avatar';
import { Chevrons } from '../Chevrons';
import { vertexPaint, YOUR_ARROWS } from '../kit';
import { inStadium } from '../layout';
import { March } from '../March';
import { GroundPath } from '../paths';

const WALK_SECONDS = 15;
const HOLD_START = 3.0;
const HOLD_END = 2.8;
const CYCLE = HOLD_START + WALK_SECONDS + HOLD_END;
const CAMERA_EASE = 2.0;

/** Opening establishing shot: stands in front of Building 54's glass doors so 54, car park, crossing & East Gate all read at once. */
const OVERVIEW_TARGET = mToWorld([158, 106]);

const arrowBase = new Color(YOUR_ARROWS.base);
const arrowLit = new Color(YOUR_ARROWS.lit);
const mixed = new Color();

const arrivalPath = GroundPath.rounded(gateArrivalMetres().map(mToWorld), 1.4, 5);

/** Graduates organizing inside Building 54's recessed entrance portico before stepping out to walk. */
const doorwayGroup = (() => {
  const [inX, inZ] = mToWorld(BUILDING_54_M.entranceInsideM);
  const [nx, nz] = BUILDING_54_M.frontNormal;
  const [tx, tz] = BUILDING_54_M.frontTangent;
  const spots: [forward: number, side: number, yawOffset: number][] = [
    [-0.2, -1.2, 0.25],
    [-0.1, -0.3, 0.05],
    [0.0, 0.6, -0.2],
    [0.1, 1.4, -0.3],
    [0.9, -1.4, 0.3],
    [1.0, -0.5, 0.1],
    [0.9, 0.5, -0.1],
    [1.1, 1.3, -0.25],
    [1.9, -0.9, 0.15],
    [2.0, 0.2, -0.05],
    [1.8, 1.0, -0.2],
  ];
  return spots.map(([fwd, side, yaw]) => ({
    x: inX + nx * fwd + tx * side,
    z: inZ + nz * fwd + tz * side,
    ry: BUILDING_54_M.rotationY + yaw,
  }));
})();

interface Props {
  motion: JourneyMotion;
  stop: number;
  profile: Profile | null;
  reducedMotion: boolean;
}

/**
 * Station 8: Graduates gather inside Building 54, stream out its front doors through the car park,
 * cross Schools Rd at the zebra crossing, and enter East Gate (3).
 * The camera follows the walk from 54 toward the stadium and loops gently; dragging to turn still works.
 */
export function GateWalk({ motion, stop, profile, reducedMotion }: Props) {
  const time = useRef(0);
  const view = useRef<{ x: number; y: number; z: number; azimuth: number; elevation: number; radius: number } | null>(null);
  const waiting = useRef<InstancedMesh>(null);
  const gender = profile?.gender ?? 'ذكر';
  const satin = satinOf(profile);
  const geometry = useMemo(() => graduateModel(gender, satin, false), [gender, satin]);

  useLayoutEffect(() => {
    if (!waiting.current) return;
    const dummy = new Object3D();
    doorwayGroup.forEach(({ x, z, ry }, i) => {
      dummy.position.set(x, 0.11, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(0.92);
      dummy.updateMatrix();
      waiting.current?.setMatrixAt(i, dummy.matrix);
    });
    waiting.current.instanceMatrix.needsUpdate = true;
    waiting.current.computeBoundingSphere();
  }, [geometry]);

  useEffect(() => {
    time.current = 0;
    view.current = null;
    return () => motion.followView(null);
  }, [motion, profile]);

  useFrame((_, frameTime) => {
    if (Math.abs(motion.current - stop) > 0.6) {
      if (!view.current) return;
      view.current = null;
      motion.followView(null);
      time.current = 0;
      return;
    }
    if (reducedMotion) {
      if (view.current) {
        view.current = null;
        motion.followView(null);
      }
      return;
    }

    const delta = Math.min(frameTime, 0.1);
    const settled = motion.flyingTo === null && Math.abs(motion.current - stop) < 0.01;
    if (settled) time.current = (time.current + delta) % CYCLE;

    // Hold briefly on the unobstructed establishing shot (B54 front doors -> car park -> crossing -> East Gate),
    // then zoom smoothly in to walk alongside the graduates from inside Building 54's entrance into East Gate (3).
    const walkShare = MathUtils.clamp((time.current - HOLD_START) / WALK_SECONDS, 0, 1);
    const followBlend = MathUtils.smoothstep(walkShare, 0, 0.22);
    const dist = MathUtils.lerp(arrivalPath.length * 0.08, arrivalPath.length * 0.85, walkShare);
    const pt = arrivalPath.at(dist);
    const ahead = arrivalPath.at(Math.min(arrivalPath.length, dist + 8.5));
    const walkX = MathUtils.lerp(pt.x, ahead.x, 0.5);
    const walkZ = MathUtils.lerp(pt.z, ahead.z, 0.5);

    const goal = {
      x: MathUtils.lerp(OVERVIEW_TARGET[0], walkX, followBlend),
      y: 1.5,
      z: MathUtils.lerp(OVERVIEW_TARGET[1], walkZ, followBlend),
      azimuth: MathUtils.lerp(112, 60, MathUtils.smoothstep(walkShare, 0.08, 0.9)),
      elevation: MathUtils.lerp(28, 20, walkShare),
      radius: MathUtils.lerp(23, 10.5, MathUtils.smoothstep(walkShare, 0, 0.75)),
    };

    // Snap immediately when starting or looping cleanly if far, else damp smoothly.
    if (!view.current || (walkShare === 0 && time.current < 0.15)) {
      view.current ??= { ...goal };
    }
    for (const key of ['x', 'y', 'z', 'azimuth', 'elevation', 'radius'] as const) {
      view.current[key] = MathUtils.damp(view.current[key], goal[key], CAMERA_EASE, delta);
    }
    const { x, y, z, ...angles } = view.current;
    const [worldX, worldZ] = inStadium([x, z]);
    motion.followView({ stop, target: [worldX, y, worldZ], ...angles });
  });

  const runningGold = (distance: number, elapsed: number) => {
    if (reducedMotion) return arrowLit;
    const wave = (((distance - elapsed * 9) % 18) + 18) % 18;
    return mixed.copy(arrowBase).lerp(arrowLit, Math.max(0, 1 - (18 - wave) / 7));
  };

  return (
    <group>
      <Chevrons path={arrivalPath} spacing={1.95} size={0.82} height={0.18} colorAt={runningGold} />
      <instancedMesh ref={waiting} args={[geometry, vertexPaint, doorwayGroup.length]} castShadow />
      {!reducedMotion && (
        <March path={arrivalPath} gender={gender} satin={satin} count={32} abreast={2} spacing={2.5} speed={2.6} size={0.92} />
      )}
    </group>
  );
}
