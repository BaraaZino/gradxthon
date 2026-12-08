import { MathUtils } from 'three';
import type { JourneyMotion } from '@/lib/motion';
import type { MetrePoint } from '@/lib/routes';
import { poseOf, type Pose } from './camera';
import { PLACES, type Shot } from './layout';

/** Duration of the full stop 0 <-> 1 landing entrance trip, in seconds. */
export const LANDING_TRIP_SECONDS = 3.5;

/** Fraction of the stop 0 <-> 1 trip where the top-down paper cuts seamlessly to the 3D campus world (matches gateTransition.ts, cleanly separate from active=1 at 0.50). */
export const LANDING_CUT = 0.44;

/** Board metres directly under the middle of Building 57's 3D model. */
export const LANDING_CENTER_M: MetrePoint = [240, -955];

/** World units per board metre at station 1 (Building 57). */
export const LANDING_WORLD_SCALE = 0.2;

/** Room units per board metre on the unrolled tabletop map. */
export const LANDING_ROOM_SCALE = 0.00038;

/** Metres fitted inside the screen's free area at the top-down cut. */
export const LANDING_CUT_RADIUS_M = 75;

/** Half-width in board metres of the sharp local flat map laid over Building 57 at the cut. */
export const LANDING_SHARP_HALF_M = 330;

// Tabletop parchment sheet geometry from scripts/build-welcome-room.py.
export const PAPER_X = -0.42;
export const PAPER_Z = 0.18;
export const PAPER_WIDTH = 0.8;
export const PAPER_DEPTH = 0.52;
export const PAPER_BACK = PAPER_Z - PAPER_DEPTH / 2;
export const PAPER_HEIGHT = 0.976;
export const PRINT_WIDTH = PAPER_WIDTH * 0.95;
export const PRINT_DEPTH = PAPER_DEPTH * 0.91;

/** Board-metre rectangle printed onto ScrollPrint (matches PRINT_WIDTH x PRINT_DEPTH at LANDING_ROOM_SCALE). */
export const PAPER_BOUNDS_M = {
  x0: -983,
  x1: -983 + PRINT_WIDTH / LANDING_ROOM_SCALE,
  z0: -1290,
  z1: -1290 + PRINT_DEPTH / LANDING_ROOM_SCALE,
};

/** Middle of Building 57 on the tabletop map, in room units. */
export const ROOM_B57_X = PAPER_X - PRINT_WIDTH / 2 + (LANDING_CENTER_M[0] - PAPER_BOUNDS_M.x0) * LANDING_ROOM_SCALE;
export const ROOM_B57_Z = PAPER_Z - PRINT_DEPTH / 2 + (LANDING_CENTER_M[1] - PAPER_BOUNDS_M.z0) * LANDING_ROOM_SCALE;
/** Height of the flat sharp map plane just above flattened ScrollPrint (0.978) in room units. */
export const SHARP_MAP_ROOM_Y = PAPER_HEIGHT + 0.0026;
export const SHARP_MAP_ROOM_SIZE = 2 * LANDING_SHARP_HALF_M * LANDING_ROOM_SCALE;

/** Middle of Building 57 in world coordinates (Building57 sits at [0.8, 0.32, -4.2] inside Registry at [80, -2], with local z-middle 0.2). */
const BUILDING57_LOCAL_CENTER_Z = 0.2;
export const WORLD_B57_LOCAL_X = 0.8;
export const WORLD_B57_LOCAL_Z = -4.2 + BUILDING57_LOCAL_CENTER_Z;
export const WORLD_B57_X = PLACES.registry[0] + WORLD_B57_LOCAL_X;
export const WORLD_B57_Z = PLACES.registry[1] + WORLD_B57_LOCAL_Z;
/** Height of the flat sharp map plane in the world, cleanly above the plinth (0.30) and plaza paving (0.355). */
export const SHARP_MAP_WORLD_Y = 0.36;
export const SHARP_MAP_WORLD_SIZE = 2 * LANDING_SHARP_HALF_M * LANDING_WORLD_SCALE;

/** L-shaped footprint of buildings/Building57.tsx in its own local XZ units (middle at [0, 0.2]). */
const BUILDING57_MODEL_LOCAL: [number, number][] = [
  [-9.8, -8.2],
  [9.8, -8.2],
  [9.8, -4.8],
  [-0.5, -4.8],
  [-0.5, -0.5],
  [-6.4, -0.5],
  [-6.4, 8.6],
  [-9.8, 8.6],
];

/** Building 57's model footprint converted to board metres so the 3D building rises straight out of its printed shape. */
export const BUILDING57_FOOTPRINT_M: number[] = BUILDING57_MODEL_LOCAL.flatMap(([x, z]) => [
  LANDING_CENTER_M[0] + x / LANDING_WORLD_SCALE,
  LANDING_CENTER_M[1] + (z - BUILDING57_LOCAL_CENTER_Z) / LANDING_WORLD_SCALE,
]);

/** Where the "57" label sits inside the solid corner of the L-shaped footprint, in board metres. */
export const BUILDING57_LABEL_M: MetrePoint = [
  LANDING_CENTER_M[0] - 5.1 / LANDING_WORLD_SCALE,
  LANDING_CENTER_M[1] + (-4.4 - BUILDING57_LOCAL_CENTER_Z) / LANDING_WORLD_SCALE,
];

export const BUILDING57_OVERRIDE = {
  outline: BUILDING57_FOOTPRINT_M,
  label: BUILDING57_LABEL_M,
};

/** Exact top-down camera shot on the room's sharp map at the cut. */
export const CUT_ROOM_SHOT: Shot = {
  target: [ROOM_B57_X, SHARP_MAP_ROOM_Y, ROOM_B57_Z],
  azimuth: 0,
  elevation: 88,
  radius: LANDING_CUT_RADIUS_M * LANDING_ROOM_SCALE,
};

/** Exact top-down camera shot on the world's sharp map at the cut (identical framing and angle to CUT_ROOM_SHOT). */
export const CUT_WORLD_SHOT: Shot = {
  target: [WORLD_B57_X, SHARP_MAP_WORLD_Y, WORLD_B57_Z],
  azimuth: 0,
  elevation: 88,
  radius: LANDING_CUT_RADIUS_M * LANDING_WORLD_SCALE,
};

/**
 * Returns progress `t` in `[0, 1)` during the stop 0 <-> 1 landing transition (or while warming on stop 0).
 * Reads `motion.target` directly on the landing stretch so the room, world and cards stay on the exact same frame;
 * during a returning-graduate flight departing from stop 0 (`flyingTo !== null && current < 1`), reads `motion.current`
 * so Building 57 rises smoothly out of the map as the camera lifts off.
 */
export function landingTransitionProgress(motion: JourneyMotion, reducedMotion: boolean): number | null {
  if (reducedMotion) return null;
  if (motion.flyingTo !== null) {
    return motion.current < 0.999 ? MathUtils.clamp(motion.current, 0, 1) : null;
  }
  // Don't engage while travelling down from station 2 toward station 1, or once settled on station 1.
  if (motion.current > 1.001 || motion.target > 1.001) return null;
  if (motion.target >= 0.999 && motion.current >= 0.999) return null;
  return MathUtils.clamp(motion.target, 0, 1);
}

/** Vertical scale (`0.001..1`) of Building 57, the board, graduate, trees, and nearby scenes during the landing rise. */
export function landingRise(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = landingTransitionProgress(motion, reducedMotion);
  if (t === null) return 1;
  if (t <= LANDING_CUT + 0.02) return 0.001;
  return MathUtils.lerp(0.001, 1, MathUtils.smootherstep(t, LANDING_CUT + 0.02, 0.8));
}

/** Opacity (`0..1`) of the crisp flat map laid on the world ground at Building 57. Drawn at `1` at/before the cut so the pre-rendered cut frame is ready. */
export function landingMapOpacity(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = landingTransitionProgress(motion, reducedMotion);
  if (t === null || t >= 0.8) return 0;
  if (t <= LANDING_CUT + 0.04) return 1;
  return 1 - MathUtils.smoothstep(t, LANDING_CUT + 0.04, 0.8);
}

/** Opacity (`0..1`) of the flat sharp map plane over the tabletop paper inside the welcome room. */
export function roomSharpMapOpacity(t: number): number {
  return MathUtils.smoothstep(t, 0.24, 0.4);
}

/** How flat the tabletop paper relaxes (`0..1`) as the camera closes in and the sharp map fades in. */
export function paperFlatten(t: number): number {
  return MathUtils.smootherstep(t, 0.2, 0.34);
}

/** Smooth scale (`0..1`) for the sky clouds so they stay clear of the top-down map lens and emerge as the camera tilts. */
export function landingCloudScale(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = landingTransitionProgress(motion, reducedMotion);
  if (t === null) return 1;
  if (t < 0.5) return 0;
  return MathUtils.smoothstep(t, 0.5, 0.82);
}

/** Keeps the ground path arrows hidden until the flat map has mostly dissolved into grass. */
export function landingLineVisible(motion: JourneyMotion, reducedMotion: boolean): boolean {
  const t = landingTransitionProgress(motion, reducedMotion);
  return t === null || t > 0.68;
}

/** Geometric interpolation for camera distances across wide zoom ratios, giving constant perceptual zoom speed. */
export function lerpDistance(from: number, to: number, u: number): number {
  return from * (to / from) ** u;
}

/**
 * Cubic Hermite from `(0, slope startSlope)` to `(1, slope 0)`: cruises smoothly out of the cut at a calm, steady
 * speed (no abrupt fast-then-slow jolt) and settles softly to rest at Station 1.
 */
function hermiteFromCut(s: number, startSlope: number): number {
  const x = MathUtils.clamp(s, 0, 1);
  return (startSlope - 2) * x * x * x + (3 - 2 * startSlope) * x * x + startSlope * x;
}

const AFTER_ZOOM_START_SLOPE = 1.25;
/** Calm world log-zoom velocity across the cut (`CUT_WORLD_SHOT.radius = 15` to Station 1 `radius = 3.8`). */
export const CUT_LOG_ZOOM_SPEED = Math.log(15 / 3.8) * (AFTER_ZOOM_START_SLOPE / (1 - LANDING_CUT));

/**
 * Cubic Hermite from `(0, slope 0)` to `(1, slope endSlope)` so the room camera starts gently from rest and crosses
 * `t = LANDING_CUT` at the exact same calm perceptual zoom speed the world camera departs with — zero stop at the map.
 */
export function hermiteToCut(s: number, endSlope: number): number {
  const x = MathUtils.clamp(s, 0, 1);
  return (endSlope - 2) * x * x * x + (3 - endSlope) * x * x;
}

/**
 * Computes the world's camera pose across the landing transition (`0 -> 1`):
 * - `0 -> LANDING_CUT`: holds the exact cut pose (`CUT_WORLD_SHOT`) so the pre-rendered cut frame is ready underneath.
 * - `LANDING_CUT -> 1`: continues zooming smoothly at the matched calm velocity through the cut while gently starting
 *   the turn (38 deg), tilt (88 -> 10 deg) and target glide with S-curves so nothing snaps fast-then-slow.
 */
export function landingWorldPose(t: number, station1Pose: Pose, width: number, height: number): Pose {
  const cutPose = poseOf(CUT_WORLD_SHOT, width, height);
  if (t <= LANDING_CUT) return cutPose;

  const s = (t - LANDING_CUT) / (1 - LANDING_CUT);
  const turn = MathUtils.smootherstep(t, LANDING_CUT, 0.96);
  const tilt = MathUtils.smootherstep(t, LANDING_CUT, 0.97);
  const shift = MathUtils.smootherstep(t, LANDING_CUT, 0.98);
  const zoom = hermiteFromCut(s, AFTER_ZOOM_START_SLOPE);
  return {
    target: cutPose.target.clone().lerp(station1Pose.target, shift),
    azimuth: MathUtils.lerp(cutPose.azimuth, station1Pose.azimuth, turn),
    elevation: MathUtils.lerp(cutPose.elevation, station1Pose.elevation, tilt),
    distance: lerpDistance(cutPose.distance, station1Pose.distance, zoom),
  };
}
