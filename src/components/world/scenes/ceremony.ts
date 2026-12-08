import { colleges } from '@/lib/data';
import { mToWorld, PROCESSION_M, southSideToSeatMetres } from '@/lib/routes';
import { categoryOf, marchOrder, seatOf, seats, type Seat } from '@/lib/seating';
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
const MARCH_SPEED = 3.2;
const HOME_SPEED = 6;
const SPEED_UP = 2.5;
const APPROACH = 23;
const CHEER = 2.6;
const REST = 3.5;
/** Before each showing, while the line forms up and the camera settles on it. */
export const LEAD_IN = 1.6;

/** Where your place in the line passes the middle of the stage. */
const centre = processionPath.closestTo(mToWorld([PROCESSION_M.west, 0])).distance;
const start = centre - APPROACH;

const passStage = APPROACH / MARCH_SPEED;
const cheerEnd = passStage + CHEER;

/** Distance walked since passing the stage: marching pace first, then quicker, because the way back is long. */
const homeward = (time: number) => {
  if (time <= 0) return 0;
  const gain = HOME_SPEED - MARCH_SPEED;
  return time < SPEED_UP ? MARCH_SPEED * time + (gain * time * time) / (2 * SPEED_UP) : HOME_SPEED * time - (gain * SPEED_UP) / 2;
};

/** How far your place in the line has come along the route: a steady walk past the stage, then quicker on the way back. */
function lineAt(time: number) {
  if (time <= 0) return start;
  if (time <= cheerEnd) return start + MARCH_SPEED * time;
  return start + MARCH_SPEED * cheerEnd + homeward(time - cheerEnd);
}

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
}

export interface Flag extends Omit<Walker, 'seats' | 'side'> {
  id: string;
  color: string;
  /** Graduate students' flags carry a gold strip. */
  isGrad: boolean;
}

/**
 * The procession moment for one graduate, as positions over time. Your college walks steadily with the ones before
 * and after it: past the front of the stage without stopping, cheering as you pass, then back to their own seats.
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
    const group = { satin: college.satin, yourCollege: index === yours };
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
  const atCheerEnd = start + MARCH_SPEED * cheerEnd;
  const atSeat = cheerEnd + (turnIn - atCheerEnd + home.length + ((HOME_SPEED - MARCH_SPEED) * SPEED_UP) / 2) / HOME_SPEED;

  /** Where someone in the line is, how far past the turn off the route, and how far from their seat. */
  const placeOf = ({ offset: behind, home: own }: Pick<Walker, 'offset' | 'home'>, time: number) => {
    const distance = lineAt(time) - behind;
    const past = distance - turnIn;
    return { ...(past < 0 ? processionPath.at(distance) : own.at(past)), past, left: own.length - past };
  };

  /** You stay in your place in the line as it passes in front of the stage and returns to the seats. */
  const youAt = (time: number) => placeOf({ offset: 0, home }, time);

  return { walkers, flags, yourWalker, yourSeat, placeOf, youAt, times: { passStage, cheerEnd, atSeat, end: atSeat + REST } };
}
