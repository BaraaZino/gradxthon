import { BUILDING_54_M, CROSSING_M } from './campusCoord';
import { collegeByCode, shortCollegeName, transport } from './data';
import { freeArea, isWide } from './freeArea';
import {
  gateArrivalMetres,
  gateToSeatMetres,
  PROCESSION_M,
  PROCESSION_START_M,
  processionLoopMetres,
  processionToStageAndBackMetres,
  seatToExitMetres,
  STADIUM_EXITS,
  STADIUM_GATES,
  type MetrePoint,
} from './routes';
import { seatOf, STAGE_METRES, zoneBoxOf } from './seating';
import type { Gender, Profile } from './types';

/**
 * What the flat stadium map shows at each station. It zooms in on that station's route and labels only
 * you, the stage and the way in or out. Everything here is in screen pixels, so text keeps its size at any zoom.
 */
export type Pixel = [x: number, y: number];

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MapLabel extends Box {
  lines: string[];
  yours: boolean;
  /** The place on the map it names. A thin line joins the two. */
  anchor: Pixel;
}

export interface MapRoute {
  path: string;
  wayBack: boolean;
  arrows: { at: Pixel; degrees: number }[];
}

export interface MapView {
  title: string;
  /** Places the stadium's metres on the screen. */
  scale: number;
  offset: Pixel;
  textSize: number;
  /** How thick to draw the routes: 1 on a phone. */
  weight: number;
  /** Where you sit, at the stations where that matters. */
  seat: Pixel | null;
  routes: MapRoute[];
  /** Someone walks each of these, over and over. */
  walks: { path: string; seconds: number }[];
  labels: MapLabel[];
}

interface Plan {
  title: string;
  routes: { points: MetrePoint[]; wayBack?: boolean }[];
  /** Places that must be in view besides the routes. Labels keep off them where they can. */
  show: MetrePoint[];
  /** A label names one place. A route's label may stand beside any of several. */
  labels: { lines: string[]; at: MetrePoint[]; yours?: boolean }[];
}

const LINE_HEIGHT = 1.4;
const LABEL_PADDING = 8;
const LABEL_GAP = 5;
const EDGE = 12;
/** On phones the row of stadium tools sits above the card at the bottom of the free area; laptops put it in the card column. */
const TOOLS = 48;
const MAX_SCALE = 8;
const CORNER = 9;
const ARROW_SPACING = 24;
const WALK_SPEED = 75;
/** The way there and the way back share an aisle, so each keeps to its right. */
const LANE = 4.5;

const stage: Plan['labels'][number] = { lines: ['المنصة'], at: [[-62, 0]] };
const alongSide = (z: number): MetrePoint[] => [12, -8, 32, -26, 46].map((x) => [x, z]);

function planFor(stationId: string, profile: Profile | null): Plan {
  const seat = profile && seatOf(profile);
  const block = profile && zoneBoxOf(profile);
  const college = profile && collegeByCode(profile.collegeCode);
  const you: Plan['labels'] =
    seat && college ? [{ lines: [profile.graduate ? 'مقعدك' : 'منطقتك', shortCollegeName(college.name)], at: [[seat.x, seat.z]], yours: true }] : [];
  const yourBlock: MetrePoint[] = block
    ? [0, 0.25, 0.5, 0.75, 1].flatMap((share): MetrePoint[] => {
        const x = block.x0 + (block.x1 - block.x0) * share;
        return [[x, block.z0], [x, (block.z0 + block.z1) / 2], [x, block.z1]];
      })
    : [];
  const gate = { lines: [`${STADIUM_GATES[2].name} (3)`], at: [STADIUM_GATES[2].at] };

  if (stationId === 'rehearsal') {
    return {
      title: 'مسار البروفة حول الملعب',
      routes: [{ points: processionLoopMetres() }],
      show: STAGE_METRES.outline,
      labels: [stage, { lines: ['مسار البروفة'], at: alongSide(PROCESSION_M.north) }],
    };
  }
  if (stationId === 'gate') {
    const midCrossing: MetrePoint = [(CROSSING_M.from[0] + CROSSING_M.to[0]) / 2, (CROSSING_M.from[1] + CROSSING_M.to[1]) / 2];
    return {
      title: 'المشي من مبنى 54 عبر المعبر إلى البوابة الشرقية (3)',
      routes: [{ points: gateArrivalMetres() }],
      show: [...BUILDING_54_M.corners, PROCESSION_START_M],
      labels: [
        { lines: [transport.gather.label], at: [BUILDING_54_M.frontMid], yours: true },
        { lines: ['المعبر'], at: [midCrossing] },
        gate,
      ],
    };
  }
  if (stationId === 'certificate') {
    const { points, stageIndex } = processionToStageAndBackMetres(profile);
    return {
      title: 'المسيرة إلى المنصة ثم العودة إلى المقعد',
      routes: [{ points: points.slice(0, stageIndex + 1) }, { points: points.slice(stageIndex), wayBack: true }],
      show: [...STAGE_METRES.outline, ...yourBlock],
      labels: [
        ...you,
        stage,
        { lines: ['إلى المنصة'], at: alongSide(PROCESSION_M.north) },
        { lines: ['العودة إلى المقعد'], at: alongSide(PROCESSION_M.south) },
      ],
    };
  }
  if (stationId === 'after') {
    const genders: Gender[] = profile ? [profile.gender] : ['ذكر', 'أنثى'];
    return {
      title: `الطريق إلى ${genders.map((gender) => STADIUM_EXITS[gender].name).join(' و')}`,
      routes: genders.map((gender) => ({ points: seatToExitMetres(gender, profile) })),
      show: yourBlock,
      labels: [...you, ...genders.map((gender) => ({ lines: [STADIUM_EXITS[gender].name], at: [STADIUM_EXITS[gender].outer] })), stage],
    };
  }
  return {
    title: 'الطريق من البوابة الشرقية (3) إلى المقعد',
    routes: [{ points: gateToSeatMetres(profile) }],
    show: [...STAGE_METRES.outline, ...yourBlock],
    labels: [...you, gate, stage],
  };
}

/** Cuts each sharp corner with a short curve. */
function roundCorners(points: Pixel[]): Pixel[] {
  const clean = points.filter((point, i) => i === 0 || Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1]) > 0.5);
  return clean.flatMap((corner, i): Pixel[] => {
    const before = clean[i - 1];
    const after = clean[i + 1];
    if (!before || !after) return [corner];
    const towards = (other: Pixel): Pixel => {
      const length = Math.hypot(other[0] - corner[0], other[1] - corner[1]);
      const share = Math.min(CORNER, length * 0.45) / length;
      return [corner[0] + (other[0] - corner[0]) * share, corner[1] + (other[1] - corner[1]) * share];
    };
    const [a, b] = [towards(before), towards(after)];
    return [0, 0.25, 0.5, 0.75, 1].map((t): Pixel => {
      const curve = (axis: 0 | 1) => (1 - t) ** 2 * a[axis] + 2 * (1 - t) * t * corner[axis] + t ** 2 * b[axis];
      return [curve(0), curve(1)];
    });
  });
}

/** Moves a line sideways, to the right of the way it goes. */
const keepRight = (points: Pixel[], lane: number) =>
  points.map(([x, y], i): Pixel => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(points.length - 1, i + 1)];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [x - ((by - ay) / length) * lane, y + ((bx - ax) / length) * lane];
  });

/** Points at equal steps along a line, with the direction there. */
function alongLine(points: Pixel[], step: number) {
  const found: { at: Pixel; degrees: number }[] = [];
  let next = step / 2;
  let walked = 0;
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    const length = Math.hypot(bx - ax, by - ay);
    for (; next <= walked + length; next += step) {
      const share = (next - walked) / length;
      found.push({ at: [ax + (bx - ax) * share, ay + (by - ay) * share], degrees: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI });
    }
    walked += length;
  }
  return { found, length: walked };
}

const pathOf = (points: Pixel[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;

const isIn = ([x, y]: Pixel, box: Box, margin = 0) =>
  x > box.x - margin && x < box.x + box.width + margin && y > box.y - margin && y < box.y + box.height + margin;

const overlap = (a: Box, b: Box, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** The line between a label and the place it names, as a few points. */
const leaderOf = ({ anchor: [x, y], ...box }: MapLabel) =>
  Array.from({ length: 9 }, (_, i): Pixel => [x + ((box.x + box.width / 2 - x) * i) / 8, y + ((box.y + box.height / 2 - y) * i) / 8]);

const DIRECTIONS = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
const DISTANCES = [12, 22, 34, 50, 70, 95, 125];

/** Puts each label beside the place it names: inside the area, never on another label, and off the places to keep clear where it can. */
function placeLabels(wanted: (Omit<MapLabel, 'x' | 'y' | 'anchor'> & { anchors: Pixel[] })[], area: Box, keepClear: Pixel[]): MapLabel[] {
  const spots = DISTANCES.flatMap((distance) => DIRECTIONS.map(([dx, dy]) => ({ distance, dx, dy })));
  const placed: MapLabel[] = [];
  for (const { anchors, ...label } of wanted) {
    const { width, height } = label;
    let best: { option: MapLabel; cost: number } | null = null;
    for (const anchor of anchors) {
      for (const { distance, dx, dy } of spots) {
        const reach = dx && dy ? distance * 0.7 : distance;
        const x = anchor[0] + dx * (reach + width / 2) - width / 2;
        const y = anchor[1] + dy * (reach + height / 2) - height / 2;
        const option: MapLabel = { ...label, anchor, x, y };
        if (x < area.x || y < area.y || x + width > area.x + area.width || y + height > area.y + area.height) continue;
        if (placed.some((other) => overlap(option, other, LABEL_GAP))) continue;
        const crossings = placed.filter((other) => leaderOf(other).some((point) => isIn(point, option, 2)) || leaderOf(option).some((point) => isIn(point, other, 2)));
        const cost =
          distance +
          keepClear.filter((point) => isIn(point, option, 4)).length * 12 +
          crossings.length * 400 +
          wanted.filter((other) => other.anchors.length === 1 && isIn(other.anchors[0], option, 6)).length * 300;
        if (!best || cost < best.cost) best = { option, cost };
      }
    }
    if (best) placed.push(best.option);
  }
  return placed;
}

/** `textWidth` measures a line of label text, in pixels. */
export function stadiumMapView(
  stationId: string,
  profile: Profile | null,
  screen: { width: number; height: number },
  textWidth: (text: string, size: number) => number,
): MapView {
  const plan = planFor(stationId, profile);
  const [textSize, weight] = isWide(screen.width) ? [16, 1.5] : [13, 1];
  const free = freeArea(screen.width, screen.height);
  const bottomInset = isWide(screen.width) ? EDGE : Math.min(TOOLS, free.height / 5) + EDGE / 2;
  const area: Box = { x: free.left + EDGE, y: free.top + EDGE / 2, width: free.width - EDGE * 2, height: free.height - bottomInset };

  const inView = [...plan.show, ...plan.routes.flatMap(({ points }) => points)];
  const [west, east] = [Math.min(...inView.map(([x]) => x)), Math.max(...inView.map(([x]) => x))];
  const [north, south] = [Math.min(...inView.map(([, z]) => z)), Math.max(...inView.map(([, z]) => z))];
  const scale = Math.min((area.width - EDGE * 2) / (east - west), (area.height - EDGE * 2) / (south - north), MAX_SCALE);
  const offset: Pixel = [area.x + area.width / 2 - ((west + east) / 2) * scale, area.y + area.height / 2 - ((north + south) / 2) * scale];
  const toScreen = ([x, z]: MetrePoint): Pixel => [offset[0] + x * scale, offset[1] + z * scale];

  const sharesAisle = plan.routes.some(({ wayBack }) => wayBack);
  const lines = plan.routes.map(({ points }) => keepRight(roundCorners(points.map(toScreen)), sharesAisle ? LANE * weight : 0));
  const walks = sharesAisle ? [lines.flat()] : lines;

  const labels = plan.labels
    .map(({ lines: text, at, yours = false }) => ({
      lines: text,
      yours,
      anchors: at.map(toScreen).filter((anchor) => isIn(anchor, area, EDGE)),
      width: Math.max(...text.map((line) => textWidth(line, textSize))) + LABEL_PADDING * 2,
      height: text.length * textSize * LINE_HEIGHT + LABEL_PADDING,
    }))
    .filter(({ anchors }) => anchors.length);
  const you = plan.labels.find(({ yours }) => yours);

  return {
    title: plan.title,
    scale,
    offset,
    textSize,
    weight,
    seat: you ? toScreen(you.at[0]) : null,
    routes: lines.map((line, i) => ({ path: pathOf(line), wayBack: plan.routes[i].wayBack ?? false, arrows: alongLine(line, ARROW_SPACING * weight).found })),
    walks: walks.map((line) => ({ path: pathOf(line), seconds: alongLine(line, ARROW_SPACING).length / (WALK_SPEED * weight) })),
    labels: placeLabels(labels, area, [...plan.show.map(toScreen), ...lines.flatMap((line) => alongLine(line, 8).found.map(({ at }) => at))]),
  };
}
