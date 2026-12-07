import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera } from 'three';
import type { JourneyMotion } from '@/lib/motion';
import type { Gender } from '@/lib/types';
import { applyPose, blendPoses, poseOf, type Pose } from './camera';
import { shotsFor } from './layout';

const FLIGHT_SECONDS = 1.9;

interface Props {
  motion: JourneyMotion;
  gender: Gender | null;
  reducedMotion: boolean;
}

/** Moves the camera along the journey, or straight to a stop when someone jumps there. */
export function CameraRig({ motion, gender, reducedMotion }: Props) {
  const { width, height } = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const shots = useMemo(() => shotsFor(gender), [gender]);
  const poses = useMemo(() => shots.map((shot) => poseOf(shot, width, height)), [shots, width, height]);
  const flight = useRef<{ to: number; from: Pose; start: number; time: number } | null>(null);
  const last = useRef<Pose | null>(null);
  const view = useRef({ turn: 0, zoom: 1, panX: 0, panY: 0 });

  useEffect(() => motion.onChange(() => invalidate()), [invalidate, motion]);

  useFrame(({ camera }, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    const poseAt = (position: number) => {
      const stop = Math.min(Math.floor(position), poses.length - 1);
      return position === stop ? poses[stop] : blendPoses(poses[stop], poses[stop + 1], position - stop);
    };

    let pose: Pose;
    if (motion.flyingTo !== null && last.current) {
      if (flight.current?.to !== motion.flyingTo) flight.current = { to: motion.flyingTo, from: last.current, start: motion.current, time: 0 };
      const { current: trip } = flight;
      trip.time = Math.min(1, trip.time + delta / FLIGHT_SECONDS);
      pose = blendPoses(trip.from, poses[trip.to], trip.time);
      motion.arrive(MathUtils.lerp(trip.start, trip.to, MathUtils.smoothstep(trip.time, 0, 1)));
    } else {
      flight.current = null;
      const settled = reducedMotion || Math.abs(motion.target - motion.current) < 0.0005;
      motion.arrive(settled ? (reducedMotion ? Math.round(motion.target) : motion.target) : MathUtils.damp(motion.current, motion.target, 5.5, delta));
      pose = poseAt(motion.current);
    }
    last.current = pose;

    const ease = reducedMotion ? 1 : 1 - Math.exp(-9 * delta);
    view.current.turn += (motion.turn - view.current.turn) * ease;
    view.current.zoom += (motion.zoom - view.current.zoom) * ease;
    view.current.panX += (motion.pan.x - view.current.panX) * ease;
    view.current.panY += (motion.pan.y - view.current.panY) * ease;
    const shown = { ...pose, azimuth: pose.azimuth + view.current.turn, distance: pose.distance * view.current.zoom };
    if (view.current.panX || view.current.panY) {
      // Dragged pixels become ground distance at the camera's own scale, so the map follows the finger.
      const perPixel = (2 * shown.distance * Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2))) / height;
      const [sin, cos] = [Math.sin(shown.azimuth), Math.cos(shown.azimuth)];
      shown.target = pose.target.clone();
      shown.target.x -= (cos * view.current.panX + sin * view.current.panY) * perPixel;
      shown.target.z -= (-sin * view.current.panX + cos * view.current.panY) * perPixel;
    }
    applyPose(camera as PerspectiveCamera, shown, width, height);

    const nearest = shots[Math.round(motion.current)];
    motion.lookAt(pose.target, MathUtils.damp(motion.focus.radius, nearest.radius, 6, delta), shown.distance);
  }, -1);

  return null;
}
