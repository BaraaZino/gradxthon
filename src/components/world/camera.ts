import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { Shot } from './layout';

export const FIELD_OF_VIEW = 32;
const HALF_VIEW = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));

/** These match the header, card width and phone breakpoint in Journey.module.css. */
const HEADER = 96;
const CARD_COLUMN = 460;
const WIDE = 900;

/** The part of the screen no card covers. The camera centres and fits its subject there. */
export function freeArea(width: number, height: number) {
  if (width >= WIDE) return { left: 0, top: HEADER, width: width - CARD_COLUMN, height: height - HEADER };
  return { left: 0, top: HEADER, width, height: height * 0.5 - HEADER };
}

export interface Pose {
  target: Vector3;
  azimuth: number;
  elevation: number;
  distance: number;
}

export function poseOf(shot: Shot, width: number, height: number): Pose {
  const target = new Vector3(...shot.target);
  if (shot.eye) {
    const dx = shot.eye[0] - target.x;
    const dy = shot.eye[1] - target.y;
    const dz = shot.eye[2] - target.z;
    const distance = Math.max(0.5, Math.hypot(dx, dy, dz));
    return {
      target,
      azimuth: Math.atan2(dx, dz),
      elevation: Math.asin(MathUtils.clamp(dy / distance, -0.95, 0.95)),
      distance,
    };
  }
  const area = freeArea(width, height);
  const share = Math.min(area.width, area.height) / height;
  return {
    target,
    azimuth: MathUtils.degToRad(shot.azimuth),
    elevation: MathUtils.degToRad(shot.elevation),
    distance: shot.radius / (HALF_VIEW * share),
  };
}

/** A pose part of the way from one to another. */
export const mixPoses = (from: Pose, to: Pose, share: number): Pose => ({
  target: from.target.clone().lerp(to.target, share),
  azimuth: MathUtils.lerp(from.azimuth, to.azimuth, share),
  elevation: MathUtils.lerp(from.elevation, to.elevation, share),
  distance: MathUtils.lerp(from.distance, to.distance, share),
});

/** Out of one view and into the next: rise and pull back, glide across, then come down. */
export function blendPoses(from: Pose, to: Pose, t: number): Pose {
  const glide = MathUtils.smootherstep(t, 0.08, 0.92);
  const arc = Math.sin(Math.PI * t) ** 2;
  const travel = from.target.distanceTo(to.target);
  const base = MathUtils.lerp(from.distance, to.distance, glide);
  const pullBack = Math.min(0.9, (travel / Math.max(1, base)) * 0.55);
  return {
    target: from.target.clone().lerp(to.target, glide),
    azimuth: MathUtils.lerp(from.azimuth, to.azimuth, glide),
    elevation: MathUtils.lerp(from.elevation, to.elevation, glide) + arc * Math.min(0.35, travel * 0.012),
    distance: base * (1 + arc * pullBack),
  };
}

export function applyPose(camera: PerspectiveCamera, pose: Pose, width: number, height: number) {
  const flat = Math.cos(pose.elevation) * pose.distance;
  camera.position.set(
    pose.target.x + Math.sin(pose.azimuth) * flat,
    pose.target.y + Math.sin(pose.elevation) * pose.distance,
    pose.target.z + Math.cos(pose.azimuth) * flat,
  );
  camera.lookAt(pose.target);
  const area = freeArea(width, height);
  const offsetX = width / 2 - (area.left + area.width / 2);
  const offsetY = height / 2 - (area.top + area.height / 2);
  camera.setViewOffset(width, height, offsetX, offsetY, width, height);
}
