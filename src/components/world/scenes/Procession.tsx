import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, CylinderGeometry, Group, InstancedMesh, MeshLambertMaterial, Object3D, SphereGeometry } from 'three';
import { satinOf } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { mToWorld, processionToStageAndBackMetres } from '@/lib/routes';
import { categoryOf, marchOrder, menTotal, STAGE_METRES } from '@/lib/seating';
import type { Category, College, Profile } from '@/lib/types';
import { Chevrons } from '../Chevrons';
import { Block, COLORS, graduateModel, Model, paint } from '../kit';
import { STADIUM_SCALE } from '../layout';
import { GroundPath, processionPath } from '../paths';

const WALKERS = 210;
const ABREAST = 3;
const ROW_GAP = 0.62;
const COLLEGE_GAP = 2.2;
const SPEED = 2.6;
const SIZE = 0.62;
/** Distance along the outer procession loop to the front of the stage. */
const STAGE_DISTANCE = processionPath.length * 0.6;

const body = new CylinderGeometry(0.13, 0.25, 0.95, 8).translate(0, 0.5, 0).scale(0.75, 0.75, 0.75);
const head = new SphereGeometry(0.15, 8, 6).translate(0, 0.88, 0);
const walker = new Object3D();

interface FlagSpec {
  id: string;
  offset: number;
  color: string;
  /** True for graduate-studies flags (marked with a gold trim strip). */
  isGrad: boolean;
}

interface LineEntry {
  college: College;
  walkers: number;
  mbWalkers: number;
  start: number;
  end: number;
}

/**
 * Places the colleges of one march group in line with authentic flag counts from the lineup charts:
 * - Men (I): TWO flags per college — college flag leads Bachelor's (MB), then grad flag leads Graduate (MG)
 * - Women Graduate (II) & Women Bachelor's (III): ONE flag at the very front of the entire group
 */
function buildLineup(category: Category): { line: LineEntry[]; flags: FlagSpec[] } {
  const isMen = category[0] === 'M';
  const order = marchOrder(category);
  const size = (college: College) => (isMen ? menTotal(college) : college.counts[category]);
  const total = order.reduce((sum, college) => sum + size(college), 0);

  let offset = 0;
  const flags: FlagSpec[] = [];
  if (!isMen) {
    // One flag bearer leads the entire women's group (graduate or undergraduate).
    flags.push({ id: `${category}-lead`, offset: 0, color: COLORS.green, isGrad: category === 'FG' });
    offset += 1.4;
  }

  const line: LineEntry[] = order.map((college) => {
    const walkers = Math.max(ABREAST, Math.round((size(college) / total) * WALKERS));
    const mbShare = isMen ? college.counts.MB / Math.max(1, menTotal(college)) : 1;
    const mbWalkers = isMen ? Math.max(ABREAST, Math.round(walkers * mbShare)) : walkers;
    const start = offset;
    if (isMen) {
      flags.push({ id: `${college.code}-MB`, offset: start, color: college.color, isGrad: false });
      const gradOffset = start + 1 + Math.ceil(mbWalkers / ABREAST) * ROW_GAP + 0.5;
      flags.push({ id: `${college.code}-MG`, offset: gradOffset, color: college.color, isGrad: true });
      offset = gradOffset + 1 + Math.ceil(Math.max(ABREAST, walkers - mbWalkers) / ABREAST) * ROW_GAP + COLLEGE_GAP;
    } else {
      offset += Math.ceil(walkers / ABREAST) * ROW_GAP + COLLEGE_GAP;
    }
    return { college, walkers, mbWalkers, start, end: offset - COLLEGE_GAP };
  });

  return { line, flags };
}

const goldBase = new Color('#d99b18');
const goldLit = new Color('#fff3a8');
const mixed = new Color();

/**
 * Station 10: Your group marches past the stage in college order with authentic flags,
 * while your golden route and avatar walk from your seat → through بوابة المسيرة → onto the stage
 * for the certificate (triggering a celebratory burst) → and back along the aisles to your seat.
 */
export function Procession({
  motion,
  stop,
  profile,
  reducedMotion,
}: {
  motion: JourneyMotion;
  stop: number;
  profile: Profile | null;
  reducedMotion: boolean;
}) {
  const elapsed = useRef(0);
  const lastLap = useRef(-1);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const flagsGroup = useRef<Group>(null);
  const you = useRef<Group>(null);
  const tinted = useMemo(() => new MeshLambertMaterial(), []);

  const category = profile ? categoryOf(profile) : 'MB';
  const { line, flags } = useMemo(() => buildLineup(category), [category]);
  const offsets = useMemo(
    () =>
      line.flatMap(({ walkers, mbWalkers, start }) => {
        const isMen = category[0] === 'M';
        return Array.from({ length: walkers }, (_, i) => {
          const isSecond = isMen && i >= mbWalkers;
          const localIndex = isSecond ? i - mbWalkers : i;
          const base = isSecond ? start + 1 + Math.ceil(mbWalkers / ABREAST) * ROW_GAP + 1.5 : start + 1;
          return { offset: base + Math.floor(localIndex / ABREAST) * ROW_GAP, side: (localIndex % ABREAST) - 1 };
        });
      }),
    [category, line],
  );

  const yours = line.find(({ college }) => college.code === profile?.collegeCode);
  const yourOffset = yours ? (yours.start + yours.end) / 2 : 0;
  const cycle = Math.max(processionPath.length, line[line.length - 1].end + 4);

  // Your personal round-trip path: seat → procession start → بوابة المسيرة → stage → back to seat.
  const personal = useMemo(() => {
    const { points, stageIndex } = processionToStageAndBackMetres(profile);
    const worldPts = points.map(mToWorld);
    const path = GroundPath.rounded(worldPts, 1.1, 5);
    // Estimate distance to the stage certificate point for elevation & celebration timing.
    let stageDist = 0;
    for (let i = 1; i <= stageIndex && i < worldPts.length; i++) {
      stageDist += Math.hypot(worldPts[i][0] - worldPts[i - 1][0], worldPts[i][1] - worldPts[i - 1][1]);
    }
    return { path, stageDist };
  }, [profile]);

  useLayoutEffect(() => {
    let i = 0;
    for (const { college, walkers } of line) {
      const color = new Color(college.color);
      for (let n = 0; n < walkers; n++) bodies.current?.setColorAt(i++, color);
    }
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  }, [line]);

  useFrame((_, delta) => {
    const here = Math.abs(motion.current - stop) < 0.6;
    if (!here) {
      elapsed.current = 0;
      lastLap.current = -1;
      return;
    }
    if (!reducedMotion) elapsed.current += delta;
    const time = elapsed.current;

    const front = STAGE_DISTANCE - 10 + yourOffset + time * SPEED;
    const putOnLoop = (object: Object3D, offset: number, side: number, bob: number) => {
      const distance = (((front - offset) % cycle) + cycle) % cycle;
      const { x, z, heading } = processionPath.at(distance);
      object.position.set(x + Math.cos(heading) * side * 0.5, 0.14 + bob, z - Math.sin(heading) * side * 0.5);
      object.rotation.y = heading;
      object.visible = distance < processionPath.length;
    };

    offsets.forEach(({ offset, side }, i) => {
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(time * 5 + i)) * 0.05;
      putOnLoop(walker, offset, side, bob);
      walker.scale.setScalar(walker.visible ? 1 : 0.001);
      walker.updateMatrix();
      bodies.current?.setMatrixAt(i, walker.matrix);
      heads.current?.setMatrixAt(i, walker.matrix);
    });
    for (const mesh of [bodies.current, heads.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    flagsGroup.current?.children.forEach((flag, i) => {
      if (flags[i]) putOnLoop(flag, flags[i].offset, 0, 0);
    });

    // Move "you" along the full seat → stage → back-to-seat route, starting just before the stage.
    if (you.current) {
      const total = personal.path.length;
      const youSpeed = 4.2;
      const startDist = Math.max(0, personal.stageDist - 6.5);
      const rawDist = startDist + time * youSpeed;
      const lap = Math.floor(rawDist / total);
      const dist = rawDist % total;
      const { x, z, heading } = personal.path.at(dist);
      // Lift smoothly onto the stage deck when crossing the stage zone.
      const onStage = Math.max(0, 1 - Math.abs(dist - personal.stageDist) / 3.2);
      const deckLift = onStage * (STAGE_METRES.height * STADIUM_SCALE * 1.55);
      const bob = reducedMotion ? 0 : Math.abs(Math.sin(time * 6)) * 0.06;
      you.current.position.set(x, 0.16 + deckLift + bob, z);
      you.current.rotation.y = heading;

      // Trigger one celebratory confetti burst each time you reach the certificate spot on stage.
      if (!reducedMotion && Math.abs(dist - personal.stageDist) < 0.7 && lastLap.current !== lap) {
        lastLap.current = lap;
        motion.celebrate();
      }
    }
  });

  const goldArrowColor = (distance: number, time: number) => {
    if (reducedMotion) return goldLit;
    const wave = (((distance - time * 9) % 16) + 16) % 16;
    return mixed.copy(goldBase).lerp(goldLit, Math.max(0, 1 - (16 - wave) / 7));
  };

  return (
    <group>
      {/* Full golden seat → stage → return-to-seat trail */}
      {profile && <Chevrons path={personal.path} spacing={1.7} size={0.52} height={0.21} colorAt={goldArrowColor} />}

      <instancedMesh key={`bodies-${offsets.length}`} ref={bodies} args={[body, tinted, offsets.length]} frustumCulled={false} />
      <instancedMesh key={`heads-${offsets.length}`} ref={heads} args={[head, paint('#ffffff'), offsets.length]} frustumCulled={false} />

      <group ref={flagsGroup}>
        {flags.map((flag) => (
          <group key={flag.id}>
            <Block size={[0.08, 2.7, 0.08]} radius={0.02} color={COLORS.gold} position-y={1.35} />
            <Block size={[0.05, 0.82, 1.25]} radius={0.02} color={flag.color} position={[0, 2.25, -0.64]} />
            {flag.isGrad && <Block size={[0.07, 0.16, 1.26]} radius={0.01} color={COLORS.gold} position={[0, 1.92, -0.64]} />}
          </group>
        ))}
      </group>

      {profile && (
        <group ref={you}>
          <Model geometry={graduateModel(profile.gender, satinOf(profile))} scale={SIZE * 1.38} />
          <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
            <ringGeometry args={[0.45, 0.64, 28]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
          <mesh position-y={2.15} rotation-x={Math.PI}>
            <coneGeometry args={[0.26, 0.5, 4]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
        </group>
      )}
    </group>
  );
}
