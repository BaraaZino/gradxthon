import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, type PerspectiveCamera } from 'three';
import type { JourneyMotion } from '@/lib/motion';
import type { Profile } from '@/lib/types';
import { applyPose, blendPoses, mixPoses, poseOf, type Pose } from './camera';
import { BUSES_STOP, GATE_STOP, gateTransitionPose, gateTransitionProgress } from './gateTransition';
import { LANDING_CUT, landingTransitionProgress, landingWorldPose } from './landingTransition';
import { BOARD, PLACES, shotsFor, type StadiumViewMode } from './layout';

const FLIGHT_SECONDS = 1.9;
/** How far from the campus map's centre the view can be dragged, in world units: far enough to reach every corner, never far enough to empty the screen. */
const MAP_REACH = BOARD.size / 2 - 13;
/** Stations 8–11 (gate, seating, certificate, after): free Google Maps-style camera bounds around the stadium precinct. */
const STADIUM_FREE_MIN_STOP = 8;
const STADIUM_PAN_REACH = 125;
const STADIUM_MIN_ELEVATION = MathUtils.degToRad(10);
const STADIUM_MAX_ELEVATION = MathUtils.degToRad(78);
const STADIUM_MIN_DISTANCE = 9;
const STADIUM_MAX_DISTANCE = 130;

interface Props {
  motion: JourneyMotion;
  profile: Profile | null;
  stadiumView: StadiumViewMode;
  reducedMotion: boolean;
}

/** Moves the camera along the journey, or straight to a stop when someone jumps there. */
export function CameraRig({ motion, profile, stadiumView, reducedMotion }: Props) {
  const { width, height } = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const shots = useMemo(() => shotsFor(profile, stadiumView, reducedMotion), [profile, stadiumView, reducedMotion]);
  const poses = useMemo(() => shots.map((shot) => poseOf(shot, width, height)), [shots, width, height]);
  const flight = useRef<{ to: number; from: Pose; start: number; time: number } | null>(null);
  const last = useRef<Pose | null>(null);
  const smoothed = useRef<Pose | null>(null);
  const freePose = useRef<Pose | null>(null);
  const cutSide = useRef<boolean | null>(null);
  const drawnLandingCut = useRef(false);
  const view = useRef({ turn: 0, zoom: 1, panX: 0, panY: 0 });

  useEffect(() => {
    drawnLandingCut.current = false;
    invalidate();
  }, [width, height, invalidate]);

  useEffect(
    () =>
      motion.onChange(() => {
        // Keep World paused on its pre-rendered cut frame during the room dive, then wake 2 frames early (LANDING_CUT - 0.02)
        // so World is already VSync-running on the exact frame the room hides (zero 1-frame freeze at the switch).
        if (!reducedMotion && motion.flyingTo === null && motion.target < LANDING_CUT - 0.02 && drawnLandingCut.current) return;
        invalidate();
      }),
    [invalidate, motion, reducedMotion],
  );
  useEffect(() => {
    invalidate();
  }, [invalidate, stadiumView, profile]);

  useFrame(({ camera }, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    const poseAt = (raw: number) => {
      // Never between a stop and one that does not exist.
      const position = MathUtils.clamp(raw, 0, poses.length - 1);
      const stop = Math.min(Math.floor(position), poses.length - 1);
      return position === stop ? poses[stop] : blendPoses(poses[stop], poses[stop + 1], position - stop);
    };

    let desired: Pose;
    let snapCut = false;
    if (motion.flyingTo !== null && last.current) {
      cutSide.current = null;
      if (flight.current?.to !== motion.flyingTo) {
        // Returning graduates depart right from the landing cut, so start current at LANDING_CUT for a clean rise.
        const start = motion.current < LANDING_CUT ? LANDING_CUT : motion.current;
        flight.current = { to: motion.flyingTo, from: last.current, start, time: 0 };
      }
      const { current: trip } = flight;
      trip.time = Math.min(1, trip.time + delta / FLIGHT_SECONDS);
      desired = blendPoses(trip.from, poses[trip.to], trip.time);
      motion.arrive(MathUtils.lerp(trip.start, trip.to, MathUtils.smoothstep(trip.time, 0, 1)));
    } else {
      flight.current = null;
      const landingT = landingTransitionProgress(motion, reducedMotion);
      if (landingT !== null) {
        cutSide.current = null;
        // Read motion.target directly so the welcome room, world and cards stay locked on the exact same frame.
        motion.arrive(landingT);
        motion.setOnStadium(false);
        desired = landingWorldPose(landingT, poses[1], width, height);
        snapCut = true;
        if (landingT <= LANDING_CUT + 0.05) {
          if (landingT < LANDING_CUT) drawnLandingCut.current = true;
          if (motion.turn || motion.zoom !== 1 || motion.pan.x || motion.pan.y) motion.resetView();
          view.current.turn = view.current.panX = view.current.panY = 0;
          view.current.zoom = 1;
        } else {
          motion.settleView(1 - Math.exp(-16 * delta));
        }
        // Wake World 2 frames before LANDING_CUT and keep it VSync-locked until frameloop='always' kicks in at 0.50.
        if (landingT >= LANDING_CUT - 0.02 && landingT < 0.52) invalidate();
      } else {
        const inGateTrip = !reducedMotion && Math.min(motion.current, motion.target) >= BUSES_STOP - 0.01 && Math.max(motion.current, motion.target) <= GATE_STOP + 0.01 && Math.abs(motion.target - motion.current) > 0.0005;
        const settled = reducedMotion || Math.abs(motion.target - motion.current) < 0.0005;
        const pace = inGateTrip ? 1.95 : 5.5;
        motion.arrive(settled ? (reducedMotion ? Math.round(motion.target) : motion.target) : MathUtils.damp(motion.current, motion.target, pace, delta));

        motion.setOnStadium(motion.flyingTo === null && motion.current >= STADIUM_FREE_MIN_STOP - 0.35);

        const gateT = gateTransitionProgress(motion, reducedMotion);
        if (gateT !== null) {
          const result = gateTransitionPose(gateT, poses[BUSES_STOP], poses[GATE_STOP], width, height);
          desired = result.pose;
          // Follow the transition curve directly (no extra lag) so both sides of the cut match pixel-for-pixel.
          snapCut = true;
          const crossed = cutSide.current !== null && cutSide.current !== result.afterCut;
          cutSide.current = result.afterCut;
          // Return any user pan/turn/zoom smoothly to zero before the cut so both sides match pixel-for-pixel.
          motion.settleView(1 - Math.exp(-16 * delta));
          if (crossed) {
            motion.resetView();
            view.current.turn = view.current.panX = view.current.panY = 0;
            view.current.zoom = 1;
          }
        } else {
          cutSide.current = null;
          desired = poseAt(motion.current);
        }

        if (motion.follow && gateT === null && !motion.freeCamera) {
          const { weight } = motion.follow;
          const share = weight ?? 1 - MathUtils.smoothstep(Math.abs(motion.current - motion.follow.stop), 0, 0.5);
          desired = mixPoses(desired, poseOf(motion.follow, width, height), share);
          // A scripted move is followed exactly, so the camera never cuts a corner through a wall.
          if (weight !== undefined) snapCut = true;
        }
      }
    }

    if (motion.flyingTo !== null) motion.setOnStadium(false);

    // Google Maps-style free camera on stations 8–11: hands off from the exact live pose with zero jump.
    if (motion.freeCamera && motion.onStadium && motion.flyingTo === null) {
      if (!freePose.current) {
        const seed = smoothed.current ?? desired;
        freePose.current = {
          target: seed.target.clone(),
          azimuth: seed.azimuth + view.current.turn,
          elevation: seed.elevation,
          distance: seed.distance * view.current.zoom,
        };
        view.current.turn = view.current.panX = view.current.panY = 0;
        view.current.zoom = 1;
      }
      const fp = freePose.current;
      const d = motion.consumeFreeDelta();
      if (d.turn || d.tilt || d.zoom !== 1 || d.panX || d.panY) {
        fp.azimuth += d.turn;
        fp.elevation = MathUtils.clamp(fp.elevation + d.tilt, STADIUM_MIN_ELEVATION, STADIUM_MAX_ELEVATION);
        fp.distance = MathUtils.clamp(fp.distance * d.zoom, STADIUM_MIN_DISTANCE, STADIUM_MAX_DISTANCE);
        if (d.panX || d.panY) {
          const perPixel = (2 * fp.distance * Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2))) / Math.max(1, height);
          const sin = Math.sin(fp.azimuth);
          const cos = Math.cos(fp.azimuth);
          // Scale vertical screen drag by 1/sin(elevation) so grabbing the ground tracks under the finger like Google Maps.
          const groundScale = perPixel / Math.max(0.35, Math.sin(fp.elevation));
          fp.target.x -= cos * d.panX * perPixel + sin * d.panY * groundScale;
          fp.target.z -= -sin * d.panX * perPixel + cos * d.panY * groundScale;
          fp.target.x = MathUtils.clamp(fp.target.x, PLACES.stadium[0] - STADIUM_PAN_REACH, PLACES.stadium[0] + STADIUM_PAN_REACH);
          fp.target.z = MathUtils.clamp(fp.target.z, PLACES.stadium[1] - STADIUM_PAN_REACH, PLACES.stadium[1] + STADIUM_PAN_REACH);
        }
      }
      desired = fp;
    } else {
      freePose.current = null;
    }

    // Smoothly glide when switching seat view modes, returning from free camera, or panning manually.
    if (!smoothed.current || motion.flyingTo !== null || reducedMotion || snapCut) {
      smoothed.current = {
        target: desired.target.clone(),
        azimuth: desired.azimuth,
        elevation: desired.elevation,
        distance: desired.distance,
      };
    } else {
      const easePose = 1 - Math.exp(-(motion.freeCamera ? 14 : 6.5) * delta);
      smoothed.current.target.lerp(desired.target, easePose);
      // Shortest-arc azimuth lerp so returning after spinning 360° never unwinds the long way round.
      const azDiff = Math.atan2(Math.sin(desired.azimuth - smoothed.current.azimuth), Math.cos(desired.azimuth - smoothed.current.azimuth));
      smoothed.current.azimuth += azDiff * easePose;
      smoothed.current.elevation += (desired.elevation - smoothed.current.elevation) * easePose;
      smoothed.current.distance += (desired.distance - smoothed.current.distance) * easePose;
    }

    const pose = smoothed.current;
    last.current = pose;

    const ease = reducedMotion ? 1 : 1 - Math.exp(-9 * delta);
    view.current.turn += (motion.turn - view.current.turn) * ease;
    view.current.zoom += (motion.zoom - view.current.zoom) * ease;
    view.current.panX += (motion.pan.x - view.current.panX) * ease;
    view.current.panY += (motion.pan.y - view.current.panY) * ease;
    const freedom = motion.flyingTo === null ? (motion.follow?.freedom ?? 1) : 1;
    const shown = {
      ...pose,
      azimuth: pose.azimuth + view.current.turn * freedom,
      distance: pose.distance * (1 + (view.current.zoom - 1) * freedom),
    };
    if (view.current.panX || view.current.panY) {
      // Dragged pixels become ground distance at the camera's own scale, so the map follows the finger.
      const perPixel = (2 * shown.distance * Math.tan(MathUtils.degToRad((camera as PerspectiveCamera).fov / 2))) / height;
      const [sin, cos] = [Math.sin(shown.azimuth), Math.cos(shown.azimuth)];
      shown.target = pose.target.clone();
      shown.target.x -= (cos * view.current.panX + sin * view.current.panY) * perPixel;
      shown.target.z -= (-sin * view.current.panX + cos * view.current.panY) * perPixel;
      if (motion.onMap) {
        // An invisible border: the map can be dragged around, but never off its slab.
        const [cx, cz] = PLACES.board;
        const x = MathUtils.clamp(shown.target.x, cx - MAP_REACH, cx + MAP_REACH);
        const z = MathUtils.clamp(shown.target.z, cz - MAP_REACH, cz + MAP_REACH);
        if (x !== shown.target.x || z !== shown.target.z) {
          shown.target.x = x;
          shown.target.z = z;
          // Hold the drag at the border too, so dragging back moves the map at once rather than after a dead stretch.
          const dx = (x - pose.target.x) / perPixel;
          const dz = (z - pose.target.z) / perPixel;
          view.current.panX = -(cos * dx - sin * dz);
          view.current.panY = -(sin * dx + cos * dz);
          motion.holdPan(view.current.panX, view.current.panY);
        }
      }
    }
    applyPose(camera as PerspectiveCamera, shown, width, height);
    // The signs that stand where the camera looks read it in this same frame, which can be the only one with reduced motion.
    camera.updateMatrixWorld();

    const nearest = shots[Math.round(motion.current)];
    motion.lookAt(pose.target, MathUtils.damp(motion.focus.radius, nearest.radius, 6, delta), shown.distance);
  }, -1);

  return null;
}
