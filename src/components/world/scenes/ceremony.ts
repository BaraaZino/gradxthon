import { colleges } from '@/lib/data';
import { mToWorld, PROCESSION_M, SCALE, southSideToSeatMetres, STAGE_STEPS_DOWN_M, STAGE_STEPS_UP_M } from '@/lib/routes';
import { categoryOf, marchOrder, seatOf, seats, STAGE_METRES, type Seat } from '@/lib/seating';
import type { Category, Profile } from '@/lib/types';
import { COLORS } from '../kit';
import { GroundPath, processionPath } from '../paths';

/** Walkers shared between all colleges of a march group by size, so a big college looks big. */
const GROUP_WALKERS = 210;
const ABREAST = 3;
const ROW_GAP = 0.62;
const FLAG_GAP = 1.1;
const COLLEGE_GAP = 2.2;

/** Units and seconds. */
const MARCH_SPEED = 3;
const HOME_SPEED = 6;
const SPEED_UP = 2.5;
const APPROACH = 23;
const CLIMB = 2.2;
const CHEER = 2.6;
const REST = 3.5;
/** Before each showing, while the line forms up and the camera settles on it. */
export const LEAD_IN = 1.6;

const stepsUp = GroundPath.rounded(STAGE_STEPS_UP_M.map(mToWorld), 0.8);
const stepsDown = GroundPath.rounded(STAGE_STEPS_DOWN_M.map(mToWorld), 0.8);
/** Where the steps leave the route, where the line waits, and where the steps join the route again. */
const [leave, centre, rejoin] = [STAGE_STEPS_UP_M[0], [PROCESSION_M.west, 0] as const, STAGE_STEPS_DOWN_M[STAGE_STEPS_DOWN_M.length - 1]].map(
  ([x, z]) => processionPath.closestTo(mToWorld([x, z])).distance,
);
const start = leave - APPROACH;

const atSteps = APPROACH / MARCH_SPEED;
const onStage = atSteps + CLIMB;
const offStage = onStage + CHEER;
const backInLine = offStage + CLIMB;

const easeOut = (t: number) => Math.sin(Math.min(1, t) * (Math.PI / 2));
const easeIn = (t: number) => 1 - Math.cos(Math.min(1, t) * (Math.PI / 2));

/** Distance walked since leaving the stage: marching pace first, then quicker, because the way back is long. */
const homeward = (time: number) => {
  if (time <= 0) return 0;
  const gain = HOME_SPEED - MARCH_SPEED;
  return time < SPEED_UP ? MARCH_SPEED * time + (gain * time * time) / (2 * SPEED_UP) : HOME_SPEED * time - (gain * SPEED_UP) / 2;
};

/** How far your place in the line has come along the route. The line waits at the stage while you are on it. */
function lineAt(time: number) {
  if (time < atSteps) return start + MARCH_SPEED * Math.max(0, time);
  if (time < offStage) return leave + (centre - leave) * easeOut((time - atSteps) / CLIMB);
  return centre + (rejoin - centre) * easeIn((time - offStage) / CLIMB) + homeward(time - backInLine);
}

/** The college ahead has already had its turn, so it walks on without waiting. */
const aheadAt = (time: number) => start + MARCH_SPEED * Math.min(Math.max(0, time), backInLine) + homeward(time - backInLine);

export interface Walker {
  /** Distance behind your place in the line. Negative is ahead. */
  offset: number;
  /** -1, 0 or 1 across the line. */
  side: number;
  /** From the route to their own seat. */
  home: GroundPath;
  /** The seats that are empty until this walker is back. One walker stands for several graduates. */
  seats: number[];
  /** Their college's stole. */
  satin: string;
  yourCollege: boolean;
  /** True for the college ahead of yours. */
  ahead: boolean;
}

export interface Flag extends Omit<Walker, 'seats' | 'side'> {
  id: string;
  color: string;
  /** Graduate students' flags carry a gold strip. */
  isGrad: boolean;
}

/**
 * The certificate moment for one graduate, as positions over time. Your college walks with the ones before and after it:
 * past the stage, where you step up, and back to their own seats.
 * Flags follow the line-up charts: two per men's college, and one at the very front of each women's group.
 */
export function buildCeremony(profile: Profile | null) {
  const category: Category = profile ? categoryOf(profile) : 'MB';
  const gender = profile?.gender ?? 'ذكر';
  const order = marchOrder(category);
  const parts: Category[] = category[0] === 'M' ? ['MB', 'MG'] : [category];
  const total = colleges.reduce((sum, { counts }) => sum + parts.reduce((all, part) => all + counts[part], 0), 0);
  const yours = Math.max(0, order.findIndex(({ code }) => code === profile?.collegeCode));
  const yourSeat = profile && seatOf(profile);

  const homePaths = new Map<Seat, GroundPath>();
  const homeOf = (seat: Seat) => {
    let path = homePaths.get(seat);
    if (!path) homePaths.set(seat, (path = GroundPath.rounded(southSideToSeatMetres(gender, seat).map(mToWorld), 0.9, 4)));
    return path;
  };

  const walkers: Walker[] = [];
  const flags: Flag[] = [];
  let offset = 0;
  let yourWalker: Walker | null = null;
  for (const [index, college] of order.entries()) {
    if (Math.abs(index - yours) > 1) continue;
    const group = { satin: college.satin, yourCollege: index === yours, ahead: index < yours };
    for (const part of parts) {
      const zone = `${college.code}-${part}`;
      const places = seats.flatMap((seat, i) => (seat.zone === zone ? [i] : []));
      if (!places.length) continue;
      const count = Math.min(places.length, Math.max(ABREAST, Math.round((places.length / total) * GROUP_WALKERS)));
      if (parts.length > 1 || index === 0) {
        flags.push({
          ...group,
          id: zone,
          offset,
          home: homeOf(seats[places[0]]),
          color: parts.length > 1 ? college.color : COLORS.green,
          isGrad: part[1] === 'G',
        });
        offset += FLAG_GAP;
      }
      const section = Array.from({ length: count }, (_, i): Walker => {
        const own = places.slice(Math.floor((i * places.length) / count), Math.floor(((i + 1) * places.length) / count));
        return {
          ...group,
          offset: offset + Math.floor(i / ABREAST) * ROW_GAP,
          side: (i % ABREAST) - 1,
          home: homeOf(seats[own[own.length >> 1]]),
          seats: own,
        };
      });
      walkers.push(...section);
      // You walk in the middle of your part of the college.
      if (group.yourCollege && (part === category || !yourWalker)) yourWalker = section[Math.min(count - 1, Math.floor(count / ABREAST / 2) * ABREAST + 1)];
      offset += Math.ceil(count / ABREAST) * ROW_GAP + FLAG_GAP / 2;
    }
    offset += COLLEGE_GAP;
  }

  const yourOffset = yourWalker?.offset ?? 0;
  for (const person of [...walkers, ...flags]) person.offset -= yourOffset;
  const home = yourSeat ? homeOf(yourSeat) : (yourWalker?.home ?? processionPath);
  const turnIn = processionPath.closestTo([home.points[0].x, home.points[0].z]).distance;
  const atSeat = backInLine + (turnIn - rejoin + home.length + ((HOME_SPEED - MARCH_SPEED) * SPEED_UP) / 2) / HOME_SPEED;

  /** Where someone in the line is, how far past the turn off the route, and how far from their seat. */
  const placeOf = ({ offset: behind, ahead, home: own }: Pick<Walker, 'offset' | 'ahead' | 'home'>, time: number) => {
    const distance = (ahead ? aheadAt(time) : lineAt(time)) - behind;
    const past = distance - turnIn;
    return { ...(past < 0 ? processionPath.at(distance) : own.at(past)), past, left: own.length - past };
  };

  /** Whether someone in the line has been past the stage, where the diplomas are. */
  const hasDiploma = ({ offset: behind, ahead }: Pick<Walker, 'offset' | 'ahead'>, time: number) => (ahead ? aheadAt(time) : lineAt(time)) - behind > centre;

  /** You, with the detour over the stage. */
  const youAt = (time: number) => {
    if (time > atSteps && time < offStage) return stepsUp.at(stepsUp.length * easeOut((time - atSteps) / CLIMB));
    if (time >= offStage && time < backInLine) return stepsDown.at(stepsDown.length * easeIn((time - offStage) / CLIMB));
    return placeOf({ offset: 0, ahead: false, home }, time);
  };

  return { walkers, flags, yourWalker, yourSeat, placeOf, hasDiploma, youAt, times: { atSteps, onStage, offStage, backInLine, atSeat, end: atSeat + REST } };
}

/** The steps rise from the ground to the deck between these two x positions. */
const STEPS_X = { bottom: STAGE_METRES.east * SCALE + 0.6, top: STAGE_METRES.east * SCALE - 0.3 };
/** From 0 at the foot of the steps to 1 on the deck. */
export const stageRise = (x: number) => Math.min(1, Math.max(0, (STEPS_X.bottom - x) / (STEPS_X.bottom - STEPS_X.top)));
