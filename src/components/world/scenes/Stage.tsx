import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, Color, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, Shape } from 'three';
import type { JourneyMotion } from '@/lib/motion';
import { mToWorld, SCALE } from '@/lib/routes';
import { FIELD_SCREENS_METRES, STAGE_METRES, STUDIO_METRES } from '@/lib/seating';
import { box, BRAND, COLORS, model, Model, paint, Sign, type Part } from '../kit';
import { FLOODLIGHT_HEADS } from './stands';

const BEAMS = 7;
const BEAM_LENGTH = 34;

/** A cone of light, bright where it leaves the lamp. Added light fades by going black. */
const beams = [BRAND.blue, BRAND.green, BRAND.yellow].map((color) => {
  const geometry = new ConeGeometry(2.1, BEAM_LENGTH, 18, 6, true).rotateX(Math.PI).translate(0, BEAM_LENGTH / 2, 0);
  const light = new Color(color);
  const { position } = geometry.attributes;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const strength = (1 - position.getY(i) / BEAM_LENGTH) ** 2 * 0.5;
    colors.set([light.r * strength, light.g * strength, light.b * strength], i * 3);
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
});

/** Octagonal stage deck extruded directly from the seating chart V5 CAD polygon (36.31 m × 17.57 m). */
const stageDeckGeometry = (() => {
  const deck = new Shape();
  STAGE_METRES.outline.forEach(([x, z], i) => {
    const wx = x * SCALE;
    const wy = -z * SCALE;
    if (i === 0) deck.moveTo(wx, wy);
    else deck.lineTo(wx, wy);
  });
  deck.closePath();
  const h = STAGE_METRES.height * SCALE * 1.6;
  return new ExtrudeGeometry(deck, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
})();

/** Height of the deck people stand on. */
export const DECK_TOP = STAGE_METRES.height * SCALE * 1.6 + 0.08;

/**
 * Merged static architecture for the Stage, front & wing stairs, planters, rear truss,
 * 12 side screen stanchions, and Graduates' Studio (استوديو الخريجين) — ONE draw call.
 */
const stageRigGeometry = (() => {
  const parts: Part[] = [];
  const backX = STAGE_METRES.west * SCALE;
  const frontX = STAGE_METRES.east * SCALE;
  const [stX, stZ] = mToWorld(STUDIO_METRES);

  // Tiered front steps (center & north/south angled wings matching CAD crop)
  for (let step = 0; step < 3; step++) {
    const stepH = (DECK_TOP / 3) * (3 - step);
    const offset = 0.25 + step * 0.36;
    parts.push({ shape: box(0.38, stepH, 3.3, 0.03), color: COLORS.lilac, position: [frontX - 0.55 + offset, stepH / 2, 0] });
    for (const side of [-1, 1]) {
      parts.push({
        shape: box(0.36, stepH, 2.9, 0.03),
        color: COLORS.lilac,
        position: [frontX - 0.65 + offset * 0.85, stepH / 2, side * 4.55],
        rotation: [0, -side * 0.62, 0],
      });
    }
  }

  // Green floral planters bordering the front stage apron (shown in CAD)
  for (const side of [-1, 1]) {
    parts.push({ shape: box(0.65, 0.48, 1.5, 0.06), color: COLORS.leaf, position: [frontX - 0.35, DECK_TOP * 0.45, side * 2.45] });
  }

  // Lectern & royal armchairs on stage
  parts.push({ shape: box(0.55, 0.72, 0.7, 0.04), color: COLORS.white, position: [frontX - 2.3, DECK_TOP + 0.36, 0.6] });
  for (let i = -2; i <= 2; i++) {
    parts.push({ shape: box(0.42, 0.48, 0.46, 0.05), color: COLORS.gold, position: [backX + 1.5, DECK_TOP + 0.24, i * 0.78] });
  }

  // Main rear LED backdrop frame & structural truss behind the stage
  parts.push({ shape: box(0.55, 5.4, 15.6, 0.06), color: COLORS.night, position: [backX + 0.1, DECK_TOP + 2.7, 0] });
  for (const side of [-1, 1]) {
    // Angled rear wing trusses (9.00 m CAD wings)
    parts.push({
      shape: box(0.4, 4.8, 4.4, 0.05),
      color: COLORS.night,
      position: [backX + 1.1, DECK_TOP + 2.4, side * 8.2],
      rotation: [0, side * 0.48, 0],
    });
    // Two tall petrol ceremonial pillars flanking the three screens (class 55 photo)
    parts.push({ shape: box(1.35, 7.6, 1.35, 0.08), color: COLORS.purple, position: [backX + 0.65, 3.85, side * 8.9] });
    parts.push({ shape: box(1.55, 0.42, 1.55, 0.05), color: COLORS.gold, position: [backX + 0.65, 7.75, side * 8.9] });
  }
  // Top overhead lighting gantry truss
  parts.push({ shape: box(0.6, 0.42, 17.4, 0.04), color: COLORS.night, position: [backX + 0.45, 6.45, 0] });

  // Twelve side LED screen frames (6 north + 6 south, 2×3 m from CAD)
  for (const side of [-1, 1]) {
    for (const mx of FIELD_SCREENS_METRES.xs) {
      const [sx, sz] = mToWorld([mx, side * FIELD_SCREENS_METRES.z]);
      parts.push({ shape: box(0.18, 1.15, 0.18, 0.02), color: COLORS.night, position: [sx, 0.58, sz] });
      parts.push({ shape: box(1.35, 0.88, 0.16, 0.03), color: COLORS.deep, position: [sx, 1.28, sz] });
    }
  }

  // Graduates' Studio (استوديو الخريجين) north-west of the stage
  parts.push({ shape: box(3.2, 2.2, 4.4, 0.08), color: COLORS.cream, position: [stX, 1.1, stZ] });
  parts.push({ shape: box(3.45, 0.24, 4.65, 0.04), color: COLORS.deep, position: [stX, 2.3, stZ] });

  return model(parts);
})();

const SCREEN = { background: BRAND.turquoise, backgroundEnd: BRAND.green };
const sideScreenGeometry = new PlaneGeometry(1.22, 0.76);
const sideScreenMaterial = new MeshBasicMaterial({ color: BRAND.blue, toneMapped: false });
const sideScreenTransforms = [-1, 1].flatMap((side) =>
  FIELD_SCREENS_METRES.xs.map((mx) => {
    const [sx, sz] = mToWorld([mx, side * FIELD_SCREENS_METRES.z]);
    return { x: sx, y: 1.28, z: sz - side * 0.09, ry: side > 0 ? Math.PI : 0 };
  }),
);

interface Props {
  batch: number;
  motion: JourneyMotion;
  /** The stop from which the ceremony night lights turn on. */
  showFrom: number;
  reducedMotion?: boolean;
}

/**
 * The west-end ceremonial stage: CAD-accurate octagonal deck, angled stairs, three LED walls,
 * two flanking pillars, searchlight beams, 12 instanced field screens, floodlight lamps, and Graduates' Studio.
 */
export function Stage({ batch, motion, showFrom, reducedMotion = false }: Props) {
  const lights = useRef<Group>(null);
  const floodLamps = useRef<Group>(null);
  const sideScreens = useRef<InstancedMesh>(null);
  const backX = STAGE_METRES.west * SCALE;
  const [stX, stZ] = mToWorld(STUDIO_METRES);

  useLayoutEffect(() => {
    if (!sideScreens.current) return;
    const dummy = new Object3D();
    sideScreenTransforms.forEach(({ x, y, z, ry }, i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      sideScreens.current?.setMatrixAt(i, dummy.matrix);
    });
    sideScreens.current.instanceMatrix.needsUpdate = true;
    sideScreens.current.computeBoundingSphere();
  }, []);

  useFrame(({ clock }) => {
    const nightOn = motion.current > showFrom - 0.3;
    if (floodLamps.current) floodLamps.current.visible = nightOn;
    if (!lights.current) return;
    lights.current.visible = nightOn;
    lights.current.children.forEach((light, i) => {
      const spread = i - (BEAMS - 1) / 2;
      const sway = reducedMotion ? 0 : Math.sin(clock.elapsedTime * 0.5 + i) * 0.1;
      light.rotation.x = spread * 0.3 + sway;
    });
  });

  return (
    <group>
      <mesh geometry={stageDeckGeometry} material={paint(COLORS.deep)} position-y={0.08} castShadow receiveShadow />
      <Model geometry={stageRigGeometry} />

      {/* Center wide LED screen + two angled wing screens (class 55 photo) */}
      <Sign
        {...SCREEN}
        width={6.8}
        height={3.6}
        lines={[
          { text: 'حفل تخرج', size: 0.21, color: COLORS.white },
          { text: `الدفعة ${batch}`, size: 0.38, color: COLORS.white },
        ]}
        position={[backX + 0.42, DECK_TOP + 2.85, 0]}
        rotation-y={Math.PI / 2}
      />
      {[-1, 1].map((side) => (
        <Sign
          key={side}
          {...SCREEN}
          width={3.5}
          height={2.8}
          lines={[]}
          position={[backX + 0.65, DECK_TOP + 2.65, side * 5.65]}
          rotation-y={Math.PI / 2 + side * 0.14}
        />
      ))}

      {/* Twelve side field LED screen faces (6 north + 6 south), instanced in 1 draw call */}
      <instancedMesh ref={sideScreens} args={[sideScreenGeometry, sideScreenMaterial, sideScreenTransforms.length]} />

      {/* Graduates' Studio roof plaque */}
      <Sign
        width={3.6}
        height={0.95}
        lines={[{ text: 'استوديو الخريجين', size: 0.48, color: COLORS.white }]}
        background={COLORS.deep}
        position={[stX, 2.52, stZ]}
        rotation={[-Math.PI / 2, 0, Math.PI / 2]}
      />

      {/* Glowing lamp heads on the 4 corner floodlight towers on ceremony night */}
      <group ref={floodLamps}>
        {FLOODLIGHT_HEADS.map(([tx, ty, tz, yaw], i) => (
          <mesh key={i} position={[tx, ty, tz]} rotation={[0.35, yaw, 0]}>
            <boxGeometry args={[3.1, 1.35, 0.52]} />
            <meshBasicMaterial color={BRAND.white} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Stage gantry lights + celebration searchlight beams fanning up */}
      <group ref={lights} position={[backX + 0.35, 6.5, 0]}>
        {Array.from({ length: BEAMS }, (_, i) => (
          <mesh key={i} geometry={beams[i % beams.length]} rotation-z={-0.12}>
            <meshBasicMaterial vertexColors transparent blending={AdditiveBlending} side={DoubleSide} depthWrite={false} fog={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
