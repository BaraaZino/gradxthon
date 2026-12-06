import { colleges, maxSeatsPerLine, seatsPerRow } from './data';
import type { Category, College, Profile } from './types';

/**
 * Seats on the field, computed from the college counts to match seating chart V5.
 * Metres from the stadium's centre: x grows east, z grows south. The stage is to the west.
 */
export interface Seat {
  x: number;
  z: number;
  zone: string;
}

const COLUMN_PITCH = 1.17;
const SEAT_PITCH = 0.55;
const SEATS_DEEP = 4;
const LINE_PITCH = 3.65;
const COLLEGE_COLUMN_GAP = 2;
const FIRST_COLUMN_X = -17;
const NORTH_EDGE_Z = -32;
/** The men's lines are cut by north-south aisles after these columns. */
const MEN_AISLES_AFTER = [20, 30];
const MEN_AISLE_WIDTH = 4;

export const menTotal = (college: College) => college.counts.MB + college.counts.MG;

/** Colleges march, and women's columns are seated, from largest to smallest. */
export const marchOrder = (category: Category) => {
  const size = (college: College) => (category[0] === 'M' ? menTotal(college) : college.counts[category]);
  return [...colleges].sort((a, b) => size(b) - size(a));
};

export const categoryOf = (profile: Profile): Category =>
  `${profile.gender === 'ذكر' ? 'M' : 'F'}${profile.degree === 'بكالوريوس' ? 'B' : 'G'}`;

export const zoneOf = (profile: Profile) => profile.graduate?.seat_zone ?? `${profile.collegeCode}-${categoryOf(profile)}`;

function fillBlock(count: number, lines: number, columnX: (column: number) => number, northZ: number) {
  const perColumn = lines * SEATS_DEEP;
  return Array.from({ length: count }, (_, i) => {
    const inColumn = i % perColumn;
    const line = Math.floor(inColumn / SEATS_DEEP);
    return { x: columnX(Math.floor(i / perColumn)), z: northZ + line * LINE_PITCH + (inColumn % SEATS_DEEP) * SEAT_PITCH };
  });
}

function buildSeats(): Seat[] {
  const seats: Seat[] = [];
  let z = NORTH_EDGE_Z;

  // Women: a bachelor's band, then a graduate band, with one column of seats per college.
  const bands = (['FB', 'FG'] as const).map((category) => ({ category, order: marchOrder(category) }));
  const womenLines = 2;
  const columnsFor = (count: number) => Math.ceil(count / (womenLines * SEATS_DEEP));
  const widths = colleges.map((_, i) => Math.max(...bands.map(({ category, order }) => columnsFor(order[i].counts[category]))));
  for (const { category, order } of bands) {
    let x = FIRST_COLUMN_X;
    order.forEach((college, i) => {
      const startX = x;
      const block = fillBlock(college.counts[category], womenLines, (column) => startX + column * COLUMN_PITCH, z);
      seats.push(...block.map((seat) => ({ ...seat, zone: `${college.code}-${category}` })));
      x += widths[i] * COLUMN_PITCH + COLLEGE_COLUMN_GAP;
    });
    z += womenLines * LINE_PITCH;
  }

  // Men: full-width bands, smallest college in the north. Bachelor's sit nearest the stage.
  const menColumnX = (column: number) =>
    FIRST_COLUMN_X + column * COLUMN_PITCH + MEN_AISLES_AFTER.filter((aisle) => column >= aisle).length * MEN_AISLE_WIDTH;
  z += 1.5;
  for (const college of marchOrder('MB').reverse()) {
    const lines = Math.ceil(menTotal(college) / maxSeatsPerLine);
    const block = fillBlock(menTotal(college), lines, menColumnX, z);
    seats.push(...block.map((seat, i) => ({ ...seat, zone: `${college.code}-${i < college.counts.MB ? 'MB' : 'MG'}` })));
    z += lines * LINE_PITCH;
  }
  return seats;
}

export const seats = buildSeats();

/** The graduate's seat, or the middle of their zone when only the college is known. */
export function seatOf(profile: Profile) {
  const zone = seats.filter((seat) => seat.zone === zoneOf(profile));
  if (!zone.length) return null;
  const { graduate } = profile;
  if (graduate) {
    const index = (graduate.seat_row - 1) * seatsPerRow + graduate.seat_number - 1;
    return zone[Math.min(index, zone.length - 1)];
  }
  const average = (axis: 'x' | 'z') => zone.reduce((sum, seat) => sum + seat[axis], 0) / zone.length;
  return { x: average('x'), z: average('z'), zone: zoneOf(profile) };
}
