import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferGeometry, Float32BufferAttribute, MathUtils, Plane, Raycaster, Vector2, Vector3, type Group } from 'three';
import { freeArea, isWide } from '@/lib/freeArea';
import type { JourneyMotion } from '@/lib/motion';
import { zoneAt, type FieldArea } from '@/lib/seating';
import { FIELD_OF_VIEW } from '../camera';
import { COLORS, Sign } from '../kit';
import { PLACES, STADIUM_SCALE } from '../layout';

const GROUND_PLANE = new Plane(new Vector3(0, 1, 0), -0.14);
const HALF_VIEW = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
const NEARER = 0.32;
const ABOVE = 34;
const EDGE = 10;

const raycaster = new Raycaster();
const ndc = new Vector2();
const hit = new Vector3();
const point = new Vector3();
const forward = new Vector3();

/** Builds a thin flat border frame around a stadium-metre polygon so the inspected block reads cleanly from every angle. */
function buildOutlineGeometry(outline: [number, number][], thickness = 0.22) {
  const positions: number[] = [];
  const n = outline.length;
  const cx = outline.reduce((s, [x]) => s + x, 0) / n;
  const cz = outline.reduce((s, [, z]) => s + z, 0) / n;
  for (let i = 0; i < n; i++) {
    const [axM, azM] = outline[i];
    const [bxM, bzM] = outline[(i + 1) % n];
    const ax = axM * STADIUM_SCALE;
    const az = azM * STADIUM_SCALE;
    const bx = bxM * STADIUM_SCALE;
    const bz = bzM * STADIUM_SCALE;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    // Outward normal away from polygon centre
    let nx = -dz / len;
    let nz = dx / len;
    const mx = (ax + bx) / 2 - cx * STADIUM_SCALE;
    const mz = (az + bz) / 2 - cz * STADIUM_SCALE;
    if (nx * mx + nz * mz < 0) {
      nx = -nx;
      nz = -nz;
    }
    const ext = thickness * 0.5;
    const ux = (dx / len) * ext;
    const uz = (dz / len) * ext;
    const ix0 = ax - ux;
    const iz0 = az - uz;
    const ix1 = bx + ux;
    const iz1 = bz + uz;
    const ox0 = ix0 + nx * thickness;
    const oz0 = iz0 + nz * thickness;
    const ox1 = ix1 + nx * thickness;
    const oz1 = iz1 + nz * thickness;
    positions.push(ix0, 0, iz0, ix1, 0, iz1, ox1, 0, oz1, ix0, 0, iz0, ox1, 0, oz1, ox0, 0, oz0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

interface Props {
  motion: JourneyMotion;
  from: number;
  to: number;
  onInspect?: () => void;
}

/**
 * Lets the graduate tap or hover over any seating block, VIP or faculty section on stations 9–10 to see its
 * college name without a wall of overlapping boards. Raycasts only against the ground plane, never the 2,986 seats.
 */
export function ZoneInspector({ motion, from, to, onInspect }: Props) {
  const [activeArea, setActiveArea] = useState<FieldArea | null>(null);
  const tappedRef = useRef<FieldArea | null>(null);
  const hoveredRef = useRef<FieldArea | null>(null);
  const shownIdRef = useRef<string | null>(null);
  const lastTapSeq = useRef(0);
  const labelRef = useRef<Group>(null);
  const wide = useThree(({ size }) => isWide(size.width));

  const outlineGeo = useMemo(() => (activeArea ? buildOutlineGeometry(activeArea.outline) : null), [activeArea]);
  useEffect(() => () => outlineGeo?.dispose(), [outlineGeo]);

  const width = useMemo(() => {
    if (!activeArea) return 120;
    const longest = Math.max(activeArea.name.length, activeArea.subtitle?.length ?? 0);
    return Math.max(wide ? 128 : 118, longest * (wide ? 8.8 : 8.2));
  }, [activeArea, wide]);
  const height = activeArea?.subtitle ? 52 : 38;

  useFrame(({ camera, size, gl }) => {
    const inRange = motion.current > from - 0.55 && motion.current < to + 0.55 && motion.flyingTo === null;
    if (!inRange) {
      if (shownIdRef.current !== null) {
        tappedRef.current = null;
        hoveredRef.current = null;
        shownIdRef.current = null;
        setActiveArea(null);
      }
      return;
    }

    const rect = gl.domElement.getBoundingClientRect();
    const pickAt = (clientX: number, clientY: number) => {
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(GROUND_PLANE, hit)) return null;
      const mx = (hit.x - PLACES.stadium[0]) / STADIUM_SCALE;
      const mz = (hit.z - PLACES.stadium[1]) / STADIUM_SCALE;
      return zoneAt(mx, mz);
    };

    if (motion.pointerTap && motion.pointerTap.seq !== lastTapSeq.current) {
      lastTapSeq.current = motion.pointerTap.seq;
      const picked = pickAt(motion.pointerTap.x, motion.pointerTap.y);
      tappedRef.current = picked;
      if (picked) onInspect?.();
    }

    hoveredRef.current = motion.pointerHover ? pickAt(motion.pointerHover.x, motion.pointerHover.y) : null;

    const next = hoveredRef.current ?? tappedRef.current;
    const nextId = next?.id ?? null;
    if (nextId !== shownIdRef.current) {
      shownIdRef.current = nextId;
      setActiveArea(next);
    }

    if (!next || !labelRef.current || !labelRef.current.parent) return;
    const parent = labelRef.current.parent;
    const [cx, cz] = next.center;
    parent.localToWorld(point.set(cx * STADIUM_SCALE, 0.25, cz * STADIUM_SCALE)).project(camera);
    const sx = ((point.x + 1) / 2) * size.width;
    const sy = ((1 - point.y) / 2) * size.height;

    parent.localToWorld(point.set(cx * STADIUM_SCALE, 0.25, cz * STADIUM_SCALE)).sub(camera.position);
    const depth = point.dot(camera.getWorldDirection(forward));
    if (depth < 4) {
      labelRef.current.visible = false;
      return;
    }

    const area = freeArea(size.width, size.height);
    const tx = MathUtils.clamp(sx, area.left + width / 2 + EDGE, area.left + area.width - width / 2 - EDGE);
    const ty = Math.max(sy - ABOVE, area.top + height / 2 + EDGE);
    point.set((tx / size.width) * 2 - 1, 1 - (ty / size.height) * 2, 0.5).unproject(camera).sub(camera.position);
    point.multiplyScalar((depth * NEARER) / point.dot(forward)).add(camera.position);
    labelRef.current.visible = true;
    labelRef.current.position.copy(parent.worldToLocal(point));
    labelRef.current.quaternion.copy(camera.quaternion);
    labelRef.current.scale.setScalar((2 * HALF_VIEW * depth * NEARER) / size.height);
  });

  if (!activeArea || !outlineGeo) return null;

  return (
    <group>
      {/* Crisp ground outline framing the hovered or tapped block */}
      <mesh geometry={outlineGeo} position-y={0.22}>
        <meshBasicMaterial color={COLORS.white} toneMapped={false} />
      </mesh>
      <group ref={labelRef} name="inspected-zone-label">
        <Sign
          width={width}
          height={height}
          lines={
            activeArea.subtitle
              ? [
                  { text: activeArea.name, size: 0.4, color: COLORS.white },
                  { text: activeArea.subtitle, size: 0.29, color: COLORS.gold },
                ]
              : [{ text: activeArea.name, size: 0.48, color: COLORS.white }]
          }
          background={COLORS.deep}
        />
      </group>
    </group>
  );
}
