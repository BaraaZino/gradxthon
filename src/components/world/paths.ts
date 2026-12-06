import { CatmullRomCurve3, Vector3 } from 'three';
import { PROCESSION, type Point } from './layout';

/** Repeatable random numbers, so the world looks the same on every visit. */
export function seededRandom(seed: number) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** A route on the ground that can be read by distance, for anything that walks or is laid along it. */
export class GroundPath {
  readonly length: number;
  private readonly points: Vector3[];
  private readonly distances: number[];

  constructor(points: Vector3[]) {
    this.points = points;
    let total = 0;
    this.distances = points.map((point, i) => (total += i ? point.distanceTo(points[i - 1]) : 0));
    this.length = total;
  }

  static smooth(points: Point[], samplesPerPoint = 24) {
    const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)));
    return new GroundPath(curve.getPoints((points.length - 1) * samplesPerPoint));
  }

  /** Position and heading after a distance. Distances past either end stop there. */
  at(distance: number) {
    let low = 0;
    let high = this.points.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (this.distances[middle] <= distance) low = middle;
      else high = middle;
    }
    const a = this.points[low];
    const b = this.points[high];
    const t = Math.min(1, Math.max(0, (distance - this.distances[low]) / (this.distances[high] - this.distances[low])));
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  /** Distance to a sample made by `smooth`, which places `samplesPerPoint` samples between given points. */
  distanceAtSample(sample: number) {
    return this.distances[sample];
  }
}

/** The loop around the seats, starting and ending at the south-east corner. */
function processionPoints() {
  const { west, east, north, south, corner } = PROCESSION;
  const points: Vector3[] = [];
  const turn = (x: number, z: number, from: number) => {
    for (let i = 0; i <= 8; i++) {
      const angle = from - (i / 8) * (Math.PI / 2);
      points.push(new Vector3(x + Math.cos(angle) * corner, 0, z + Math.sin(angle) * corner));
    }
  };
  points.push(new Vector3(east, 0, south - corner));
  turn(east - corner, north + corner, 0);
  turn(west + corner, north + corner, -Math.PI / 2);
  turn(west + corner, south - corner, -Math.PI);
  turn(east - corner, south - corner, -Math.PI * 1.5);
  return points;
}

export const processionPath = new GroundPath(processionPoints());
