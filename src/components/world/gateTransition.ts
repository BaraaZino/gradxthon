import { MathUtils } from 'three';
import { BOARD_TO_STADIUM, stadiumToBoard } from '@/lib/campusCoord';
import { stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { mToWorld, type MetrePoint } from '@/lib/routes';
import { poseOf, type Pose } from './camera';
import { BOARD, BOARD_SCALE, fromBoardMetres, inStadium, STADIUM_SCALE, type Shot } from './layout';

export const BUSES_STOP = stations.findIndex(({ id }) => id === 'buses') + 1;
export const GATE_STOP = stations.findIndex(({ id }) => id === 'gate') + 1;

/** Fraction of the station 7 -> 8 scroll where the top-down flat map cuts seamlessly to the 3D stadium precinct. */
export const MAP_CUT = 0.44;

/** Shared centre (stadium metres) that frames both KFUPM Stadium and Building 54 cleanly at the top-down cut. */
export const CUT_CENTER_M: MetrePoint = [85, 58];
/** Radius in metres fitted on screen at the cut; multiplied by BOARD_SCALE on the board and STADIUM_SCALE at the stadium. */
export const CUT_RADIUS_M = 152;
/** Half-width in metres of the sharper local flat-map ground texture laid under the stadium during the rise. */
export const PRECINCT_MAP_HALF_M = 250;

export const CUT_BOARD_M = stadiumToBoard(CUT_CENTER_M);
export const CUT_STADIUM_WORLD = inStadium(mToWorld(CUT_CENTER_M));
export const CUT_STADIUM_LOCAL = mToWorld(CUT_CENTER_M);

const cutBoardWorld = fromBoardMetres(CUT_BOARD_M[0], CUT_BOARD_M[1]);

const CUT_BOARD_SHOT: Shot = {
  target: [cutBoardWorld[0], BOARD.height, cutBoardWorld[1]],
  azimuth: 0,
  elevation: 88,
  radius: CUT_RADIUS_M * BOARD_SCALE,
};

const CUT_STADIUM_SHOT: Shot = {
  target: [CUT_STADIUM_WORLD[0], 0.2, CUT_STADIUM_WORLD[1]],
  azimuth: -BOARD_TO_STADIUM.angleDeg,
  elevation: 88,
  radius: CUT_RADIUS_M * STADIUM_SCALE,
};

/**
 * Returns progress `t` in `(0, 1)` during a manual scroll between stations 7 and 8.
 * Returns `null` when reduced motion is enabled, when jumping via the top bar (`flyingTo !== null`),
 * or anywhere outside `(7, 8)`.
 */
export function gateTransitionProgress(motion: JourneyMotion, reducedMotion: boolean): number | null {
  if (reducedMotion || motion.flyingTo !== null) return null;
  const t = motion.current - BUSES_STOP;
  if (t <= 0.001 || t >= 0.999) return null;
  return t;
}

/**
 * Vertical scale (`0.001..1`) of the 3D stadium, Building 54, Building 60, and nearby trees during the rise.
 * Always `1` before the cut (so trees around the flat board stay steady), at rest, during top-bar jumps, or with reduced motion.
 */
export function precinctRise(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = gateTransitionProgress(motion, reducedMotion);
  if (t === null || t < MAP_CUT) return 1;
  return MathUtils.lerp(0.001, 1, MathUtils.smoothstep(t, MAP_CUT + 0.02, 0.78));
}

/**
 * Opacity (`0..1`) of the crisp local flat-map overlay on the stadium ground during the rise.
 * Always `0` at rest on station 8 (no map drawing left on the ground), during jumps, or with reduced motion.
 */
export function precinctMapOpacity(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = gateTransitionProgress(motion, reducedMotion);
  if (t === null || t < MAP_CUT || t >= 0.8) return 0;
  return 1 - MathUtils.smoothstep(t, MAP_CUT + 0.05, 0.78);
}

/**
 * Fades station 7's pins, bus lines, and stadium icon cleanly out before the cut at `MAP_CUT`
 * so nothing pops out of existence when cutting to the 3D precinct (and fades back in on scroll 8 -> 7).
 */
export function boardExtrasFade(motion: JourneyMotion, reducedMotion: boolean): number {
  const t = gateTransitionProgress(motion, reducedMotion);
  if (t === null) return 1;
  return 1 - MathUtils.smoothstep(t, 0.04, 0.28);
}

/**
 * Computes the camera pose across the station 7 <-> 8 transition:
 * - `0 -> MAP_CUT`: rises to top-down and closes in on Stadium + Building 54 on the flat board.
 * - `MAP_CUT`: pixel-matched cut to the 3D stadium precinct (11.8x scale, -32.5 deg azimuth).
 * - `MAP_CUT -> 1`: holds near top-down briefly as 3D buildings rise out of the flat map, then sweeps
 *   and tilts smoothly down into Station 8's view of Building 54's front doors and East Gate (3).
 */
export function gateTransitionPose(
  t: number,
  busesPose: Pose,
  gatePose: Pose,
  width: number,
  height: number,
): { pose: Pose; afterCut: boolean } {
  if (t < MAP_CUT) {
    const cutPose = poseOf(CUT_BOARD_SHOT, width, height);
    const u = MathUtils.smootherstep(t, 0, MAP_CUT);
    return {
      afterCut: false,
      pose: {
        target: busesPose.target.clone().lerp(cutPose.target, u),
        azimuth: MathUtils.lerp(busesPose.azimuth, cutPose.azimuth, u),
        elevation: MathUtils.lerp(busesPose.elevation, cutPose.elevation, u),
        distance: MathUtils.lerp(busesPose.distance, cutPose.distance, u),
      },
    };
  }

  const cutPose = poseOf(CUT_STADIUM_SHOT, width, height);
  const turn = MathUtils.smootherstep(t, 0.54, 0.97);
  const tilt = MathUtils.smootherstep(t, 0.56, 0.98);
  const zoom = MathUtils.smootherstep(t, 0.6, 1.0);
  return {
    afterCut: true,
    pose: {
      target: cutPose.target.clone().lerp(gatePose.target, zoom),
      azimuth: MathUtils.lerp(cutPose.azimuth, gatePose.azimuth, turn),
      elevation: MathUtils.lerp(cutPose.elevation, gatePose.elevation, tilt),
      distance: MathUtils.lerp(cutPose.distance, gatePose.distance, zoom),
    },
  };
}
