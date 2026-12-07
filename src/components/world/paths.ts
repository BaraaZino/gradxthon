import { CatmullRomCurve3, Vector3 } from 'three';
import { mToWorld, processionLoopMetres } from '@/lib/routes';
import type { Point } from './layout';

/** Repeatable random numbers, so the world looks the same on every visit. */
export function seededRandom(seed: number) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** A route on the ground that can be read by distance, for anything that walks or is laid along it. */
export class GroundPath {
  readonly length: number;
  readonly points: Vector3[];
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

  /**
   * Follows straight aisle segments with quadratic Bézier fillets at every corner so routes
   * stay strictly inside walkways without overshooting across seating blocks.
   */
  static rounded(points: Point[], cornerRadius = 1.1, arcSamples = 6) {
    const clean: Point[] = [];
    for (const pt of points) {
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.05) clean.push(pt);
    }
    if (clean.length < 2) {
      const [x, z] = clean[0] ?? [0, 0];
      return new GroundPath([new Vector3(x, 0, z), new Vector3(x + 0.01, 0, z)]);
    }
    const out: Vector3[] = [new Vector3(clean[0][0], 0, clean[0][1])];
    for (let i = 1; i < clean.length - 1; i++) {
      const [ax, az] = clean[i - 1];
      const [bx, bz] = clean[i];
      const [cx, cz] = clean[i + 1];
      const lenA = Math.hypot(bx - ax, bz - az);
      const lenB = Math.hypot(cx - bx, cz - bz);
      const r = Math.min(cornerRadius, lenA * 0.42, lenB * 0.42);
      if (r < 0.04) {
        out.push(new Vector3(bx, 0, bz));
        continue;
      }
      const p1x = bx + ((ax - bx) / lenA) * r;
      const p1z = bz + ((az - bz) / lenA) * r;
      const p2x = bx + ((cx - bx) / lenB) * r;
      const p2z = bz + ((cz - bz) / lenB) * r;
      for (let s = 0; s <= arcSamples; s++) {
        const t = s / arcSamples;
        const inv = 1 - t;
        const x = inv * inv * p1x + 2 * inv * t * bx + t * t * p2x;
        const z = inv * inv * p1z + 2 * inv * t * bz + t * t * p2z;
        out.push(new Vector3(x, 0, z));
      }
    }
    const last = clean[clean.length - 1];
    out.push(new Vector3(last[0], 0, last[1]));
    return new GroundPath(out);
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
    const span = this.distances[high] - this.distances[low];
    const t = span > 0 ? Math.min(1, Math.max(0, (distance - this.distances[low]) / span)) : 0;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
  }

  /** The path's closest point to a place: how far along the path it is, and how far it is from the place. */
  closestTo([x, z]: Point) {
    let best = { gap: Infinity, distance: 0 };
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const span = this.distances[i] - this.distances[i - 1];
      const t = span > 0 ? Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (span * span))) : 0;
      const gap = Math.hypot(a.x + (b.x - a.x) * t - x, a.z + (b.z - a.z) * t - z);
      if (gap < best.gap) best = { gap, distance: this.distances[i - 1] + span * t };
    }
    return best;
  }

  /** Distance to a sample made by `smooth`, which places `samplesPerPoint` samples between given points. */
  distanceAtSample(sample: number) {
    return this.distances[sample];
  }
}

export const processionPath = GroundPath.rounded(processionLoopMetres().map(mToWorld), 1.4, 5);
