import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, CylinderGeometry, Group, InstancedMesh, MeshLambertMaterial, Object3D, SphereGeometry } from 'three';
import { satinOf } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { categoryOf, marchOrder, menTotal } from '@/lib/seating';
import type { Category, Profile } from '@/lib/types';
import { Block, COLORS, graduateModel, Model, paint } from '../kit';
import { processionPath } from '../paths';

const WALKERS = 210;
const ABREAST = 3;
const ROW_GAP = 0.62;
const COLLEGE_GAP = 2.2;
const SPEED = 2.6;
const SIZE = 0.62;
/** Distance along the route to the front of the stage. */
const STAGE_DISTANCE = processionPath.length * 0.6;

const body = new CylinderGeometry(0.13, 0.25, 0.95, 8).translate(0, 0.5, 0).scale(0.75, 0.75, 0.75);
const head = new SphereGeometry(0.15, 8, 6).translate(0, 0.88, 0);
const walker = new Object3D();

/** Places the colleges of one march group in line. Offsets count back from the first flag. */
function lineUp(category: Category) {
  const size = (counts: Record<Category, number>) => (category[0] === 'M' ? counts.MB + counts.MG : counts[category]);
  const order = marchOrder(category);
  const total = order.reduce((sum, college) => sum + (category[0] === 'M' ? menTotal(college) : college.counts[category]), 0);
  let offset = 0;
  return order.map((college) => {
    const walkers = Math.max(ABREAST, Math.round((size(college.counts) / total) * WALKERS));
    const start = offset;
    offset += Math.ceil(walkers / ABREAST) * ROW_GAP + COLLEGE_GAP;
    return { college, walkers, start, end: offset - COLLEGE_GAP };
  });
}

/** Station 10: your group marches past the stage in order. Each college follows its flag, and you walk in gold light. */
export function Procession({ motion, stop, profile }: { motion: JourneyMotion; stop: number; profile: Profile | null }) {
  const elapsed = useRef(0);
  const bodies = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const flags = useRef<Group>(null);
  const you = useRef<Group>(null);
  const tinted = useMemo(() => new MeshLambertMaterial(), []);

  const category = profile ? categoryOf(profile) : 'MB';
  const line = useMemo(() => lineUp(category), [category]);
  const offsets = useMemo(
    () => line.flatMap(({ walkers, start }) => Array.from({ length: walkers }, (_, i) => ({ offset: start + 1 + Math.floor(i / ABREAST) * ROW_GAP, side: (i % ABREAST) - 1 }))),
    [line],
  );
  const yours = line.find(({ college }) => college.code === profile?.collegeCode);
  const yourOffset = yours ? (yours.start + yours.end) / 2 : 0;
  const cycle = Math.max(processionPath.length, line[line.length - 1].end + 4);

  useLayoutEffect(() => {
    let i = 0;
    for (const { college, walkers } of line) {
      const color = new Color(college.color);
      for (let n = 0; n < walkers; n++) bodies.current?.setColorAt(i++, color);
    }
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  }, [line]);

  useFrame((_, delta) => {
    // Every visit starts with your college just before the stage.
    const here = Math.abs(motion.current - stop) < 0.6;
    elapsed.current = here ? elapsed.current + delta : 0;
    if (!here) return;
    const time = elapsed.current;
    const front = STAGE_DISTANCE - 12 + yourOffset + time * SPEED;
    const put = (object: Object3D, offset: number, side: number, bob: number) => {
      const distance = (((front - offset) % cycle) + cycle) % cycle;
      const { x, z, heading } = processionPath.at(distance);
      object.position.set(x + Math.cos(heading) * side * 0.5, 0.14 + bob, z - Math.sin(heading) * side * 0.5);
      object.rotation.y = heading;
      object.visible = distance < processionPath.length;
    };
    offsets.forEach(({ offset, side }, i) => {
      put(walker, offset, side, Math.abs(Math.sin(time * 5 + i)) * 0.05);
      walker.scale.setScalar(walker.visible ? 1 : 0.001);
      walker.updateMatrix();
      bodies.current?.setMatrixAt(i, walker.matrix);
      heads.current?.setMatrixAt(i, walker.matrix);
    });
    for (const mesh of [bodies.current, heads.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
    flags.current?.children.forEach((flag, i) => put(flag, line[i].start, 0, 0));
    if (you.current) put(you.current, yourOffset, 1.9, Math.abs(Math.sin(time * 5)) * 0.06);
  });

  return (
    <group>
      <instancedMesh key={`bodies-${offsets.length}`} ref={bodies} args={[body, tinted, offsets.length]} frustumCulled={false} />
      <instancedMesh key={`heads-${offsets.length}`} ref={heads} args={[head, paint('#ffffff'), offsets.length]} frustumCulled={false} />
      <group ref={flags}>
        {line.map(({ college }) => (
          <group key={college.code}>
            <Block size={[0.08, 2.6, 0.08]} radius={0.02} color={COLORS.gold} position-y={1.3} />
            <Block size={[0.05, 0.8, 1.2]} radius={0.02} color={college.color} position={[0, 2.2, -0.62]} />
          </group>
        ))}
      </group>
      {profile && (
        <group ref={you}>
          <Model geometry={graduateModel(profile.gender, satinOf(profile))} scale={SIZE * 1.35} />
          <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
            <ringGeometry args={[0.45, 0.62, 32]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
          <mesh position-y={2.1} rotation-x={Math.PI}>
            <coneGeometry args={[0.26, 0.5, 4]} />
            <meshBasicMaterial color={COLORS.gold} />
          </mesh>
        </group>
      )}
    </group>
  );
}
