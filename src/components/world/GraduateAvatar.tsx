import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { GRADUATE_STATION, satinOf, stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import type { Profile } from '@/lib/types';
import { buildGraduate, GRADUATE_SCALE } from './avatar';
import { COLORS } from './kit';

const CELEBRATE_SECONDS = 5;
/** Stop 0 is the welcome screen, so station i is stop i + 1. */
const STOP = stations.findIndex(({ id }) => id === GRADUATE_STATION) + 1;

interface Props {
  motion: JourneyMotion;
  profile: Profile;
  reducedMotion: boolean;
  position: [number, number, number];
  /** Radians. Unturned, they face +z. */
  rotation: number;
}

/** The graduate, in their college's satin, standing in the world as tall as everyone else and celebrating at station 1. */
export function GraduateAvatar({ motion, profile, reducedMotion, position, rotation }: Props) {
  // The stole is gown fabric, so it takes the college's satin, as the graduates in the world do.
  const stole = satinOf(profile) ?? COLORS.gold;
  const avatar = useMemo(() => buildGraduate({ gender: profile.gender, stole }), [profile.gender, stole]);
  useEffect(() => () => avatar.dispose(), [avatar]);
  const state = useRef({ here: false, seen: motion.celebrations, until: -1 });

  useFrame(({ clock }) => {
    const now = state.current;
    const time = clock.elapsedTime;
    // They celebrate each time the camera arrives, and again when there is something new to celebrate, such as confirming attendance.
    const here = Math.abs(motion.current - STOP) < 0.25;
    if (here && !now.here) now.until = time + CELEBRATE_SECONDS;
    now.here = here;
    if (motion.celebrations !== now.seen) {
      now.seen = motion.celebrations;
      if (here) now.until = time + CELEBRATE_SECONDS;
    }
    // From the other stations they are too far away to see move.
    if (Math.abs(motion.current - STOP) > 1) return;

    // Without animation they hold the celebration still, diploma raised.
    avatar.setPose(reducedMotion || time < now.until ? 'celebrate' : 'neutral', reducedMotion);
    avatar.update(reducedMotion ? 0.45 : time);
  });

  return <primitive object={avatar.group} position={position} rotation-y={rotation} scale={GRADUATE_SCALE} />;
}
