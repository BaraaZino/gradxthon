'use client';

import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Spherical, SpotLight, Vector3, type PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isWide, freeArea } from '@/lib/freeArea';
import type { JourneyMotion } from '@/lib/motion';
import { FIELD_OF_VIEW, poseOf } from './camera';
import { drawLandingPaperMap, drawLandingSharpMap } from './campusMap';
import {
  BUILDING57_OVERRIDE,
  CUT_LOG_ZOOM_SPEED,
  CUT_ROOM_SHOT,
  hermiteToCut,
  LANDING_CENTER_M,
  LANDING_CUT,
  LANDING_SHARP_HALF_M,
  lerpDistance,
  PAPER_BACK,
  PAPER_BOUNDS_M,
  PAPER_DEPTH,
  PAPER_HEIGHT,
  PAPER_X,
  PAPER_Z,
  paperFlatten,
  PRINT_DEPTH,
  PRINT_WIDTH,
  ROOM_B57_X,
  ROOM_B57_Z,
  roomSharpMapOpacity,
  SHARP_MAP_ROOM_SIZE,
  SHARP_MAP_ROOM_Y,
} from './landingTransition';
import { HangingRegalia, KfupmPin } from './RoomRegalia';

const MODEL = `${process.env.NEXT_PUBLIC_JOURNEY_BASE ?? ''}/journey/welcome-room.glb`;
/** Where the camera looks while waiting: just behind the tabletop, so the desk fills the view with the robes hanging beyond it. */
const OVERVIEW = new Vector3(0, 1.2, -0.45);
const SEAT = new Vector3(1.3, 2.75, 3.4);
/** How far a drag can turn the view, in radians: enough to look around the table, never off it. */
const TURN = { yaw: 0.42, pitch: 0.16 };
/** On a laptop the view also leans gently towards the mouse. */
const LEAN = { yaw: 0.07, pitch: 0.035 };
// Tabletop scroll geometry comes from landingTransition.ts (matching build-welcome-room.py).
const SCROLL_RADIUS = 0.056;
/** Where the KFUPM pin lies on the desk, in x and z: front right, clear of the cap and the open map. */
const PIN = [0.45, 0.33] as const;

/** Keeps the desk and robes at their original size now that the room shares the world's 32-degree field of view. */
const REST_FOV_RATIO = Math.tan(MathUtils.degToRad(33 / 2)) / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));

/** Places the desk in the clear area beside (or above) the landing card while keeping the canvas full-screen. */
function restFraming(width: number, height: number) {
  const wide = isWide(width);
  const boxW = wide ? width * 0.73 : width;
  const boxH = wide ? height : Math.max(1, height - Math.min(height * 0.36, 300));
  const fit = Math.max(1, 1.3 / (boxW / boxH)) * (height / boxH) * REST_FOV_RATIO;
  return { fit, offsetX: width / 2 - boxW / 2, offsetY: height / 2 - boxH / 2 };
}

/** Eases in and out more gently than smoothstep, with no sudden start or stop. */
const smoother = (value: number, from: number, to: number) => MathUtils.smootherstep(value, from, to);

interface ScrollSurface {
  position: BufferAttribute;
  normal: BufferAttribute;
  flatPosition: ArrayLike<number>;
  flatNormal: ArrayLike<number>;
  /** Flat resting height when the paper waves relax before the sharp map takes over. */
  levelY: number;
}

function unroll(surfaces: ScrollSurface[], progress: number, flatten = 0) {
  const edge = PAPER_BACK + PAPER_DEPTH * progress;
  const outerRadius = SCROLL_RADIUS - progress * 0.018;
  for (const { position, normal, flatPosition, flatNormal, levelY } of surfaces) {
    for (let vertex = 0; vertex < position.count; vertex++) {
      const i = 3 * vertex;
      const x = flatPosition[i];
      const y = flatten ? MathUtils.lerp(flatPosition[i + 1], levelY, flatten) : flatPosition[i + 1];
      const z = flatPosition[i + 2];
      const remaining = Math.max(0, z - edge);
      if (!remaining || progress === 1) {
        position.setXYZ(vertex, x, y, z);
        if (flatten) {
          normal.setXYZ(
            vertex,
            MathUtils.lerp(flatNormal[i], 0, flatten),
            MathUtils.lerp(flatNormal[i + 1], 1, flatten),
            MathUtils.lerp(flatNormal[i + 2], 0, flatten),
          );
        } else {
          normal.setXYZ(vertex, flatNormal[i], flatNormal[i + 1], flatNormal[i + 2]);
        }
        continue;
      }

      // As the roll moves forward, the unrolled part keeps its original position.
      const radius = outerRadius - remaining * 0.035;
      const turn = 2 * remaining / (outerRadius + radius);
      const sin = Math.sin(turn);
      const cos = Math.cos(turn);
      const offset = y - PAPER_HEIGHT;
      position.setXYZ(vertex, x, PAPER_HEIGHT + outerRadius - (radius - offset) * cos,
        edge + (radius - offset) * sin);
      const ny = flatNormal[i + 1];
      const nz = flatNormal[i + 2];
      normal.setXYZ(vertex, flatNormal[i], ny * cos + nz * sin, nz * cos - ny * sin);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}

interface TableProps {
  motion: JourneyMotion;
  reducedMotion: boolean;
  /** The room's wrapper element, hidden directly on the cut frame so React never lands a frame late. */
  roomRef: RefObject<HTMLElement | null>;
}

interface RoomProps extends TableProps {
  /** The graduate's college colour, once known, for the robes on the wall. */
  satin?: string;
}

function Table({ motion, reducedMotion, roomRef }: TableProps) {
  const { scene } = useLoader(GLTFLoader, MODEL);
  const model = useMemo(() => scene.clone(true), [scene]);
  const paperMap = useMemo(
    () => drawLandingPaperMap(1024, Math.round(1024 * (PRINT_DEPTH / PRINT_WIDTH)), PAPER_BOUNDS_M, BUILDING57_OVERRIDE),
    [],
  );
  const sharpMap = useMemo(
    () => drawLandingSharpMap(1536, LANDING_CENTER_M, LANDING_SHARP_HALF_M, BUILDING57_OVERRIDE),
    [],
  );
  useEffect(() => () => {
    paperMap.dispose();
    sharpMap.dispose();
  }, [paperMap, sharpMap]);

  const scrollRef = useRef<ScrollSurface[]>([]);
  const openingRef = useRef(-1);
  const flattenRef = useRef(-1);
  const sharpMesh = useRef<Mesh>(null);
  const sharpMaterial = useRef<MeshBasicMaterial>(null);

  useLayoutEffect(() => {
    const surfaces: ScrollSurface[] = [];
    const materials: MeshStandardMaterial[] = [];
    const originalGeometries: { part: Mesh; geometry: Mesh['geometry'] }[] = [];
    const printMinX = PAPER_X - PRINT_WIDTH / 2;
    const printMinZ = PAPER_Z - PRINT_DEPTH / 2;
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const isPrint = part.name === 'ScrollPrint';
      part.castShadow = !isPrint;
      part.receiveShadow = !part.name.startsWith('Scroll');
      if (!isPrint && part.name !== 'ScrollPaper') return;
      if (isPrint && part.material instanceof MeshStandardMaterial) {
        part.material = part.material.clone();
        // Balance against the overhead 40-intensity warm desk spot so the printed campus ink reads as warm cream, never blown out.
        part.material.color.set('#887e72');
        part.material.map = paperMap;
        part.material.roughness = 0.95;
        part.material.metalness = 0;
        part.material.transparent = false;
        part.material.opacity = 1;
        part.material.needsUpdate = true;
        materials.push(part.material);
      }

      originalGeometries.push({ part, geometry: part.geometry });
      part.geometry = part.geometry.clone();
      part.frustumCulled = false;
      const position = part.geometry.getAttribute('position');
      const normal = part.geometry.getAttribute('normal');
      if (isPrint && position instanceof BufferAttribute) {
        // Recompute linear UVs over the printed rectangle (the GLB's baked UVs had an aspect crop for its old screenshot).
        const uv = part.geometry.getAttribute('uv');
        if (uv instanceof BufferAttribute) {
          for (let vertex = 0; vertex < position.count; vertex++) {
            const u = (position.getX(vertex) - printMinX) / PRINT_WIDTH;
            const v = 1 - (position.getZ(vertex) - printMinZ) / PRINT_DEPTH;
            uv.setXY(vertex, u, v);
          }
          uv.needsUpdate = true;
        }
      }
      if (position instanceof BufferAttribute && normal instanceof BufferAttribute) {
        surfaces.push({
          position,
          normal,
          flatPosition: position.array.slice(),
          flatNormal: normal.array.slice(),
          levelY: isPrint ? PAPER_HEIGHT + 0.002 : PAPER_HEIGHT,
        });
      }
    });
    scrollRef.current = surfaces;
    openingRef.current = -1;
    flattenRef.current = -1;
    unroll(surfaces, 0, 0);
    return () => {
      for (const { part, geometry } of originalGeometries) {
        part.geometry.dispose();
        part.geometry = geometry;
      }
      materials.forEach((material) => material.dispose());
      scrollRef.current = [];
    };
  }, [model, paperMap]);

  const invalidate = useThree((state) => state.invalidate);
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const target = useRef(new Vector3());
  const ribbon = useRef<Group>(null);
  /** The visitor's turn of the view: where the drag or mouse asks for, and where the camera has eased to. */
  const turn = useRef({ yaw: 0, pitch: 0, leanYaw: 0, leanPitch: 0, shownYaw: 0, shownPitch: 0 });
  const orbit = useRef({ offset: new Vector3(), spherical: new Spherical() });
  const last = useRef(0);
  const drawnCut = useRef(false);
  const viewMetrics = useMemo(() => {
    const cutPose = poseOf(CUT_ROOM_SHOT, size.width, size.height);
    const area = freeArea(size.width, size.height);
    return {
      rest: restFraming(size.width, size.height),
      cutPose,
      cutOffsetX: size.width / 2 - (area.left + area.width / 2),
      cutOffsetY: size.height / 2 - (area.top + area.height / 2),
    };
  }, [size.width, size.height]);

  // If the viewport resizes while parked at station 1, re-render one fresh cut frame so going back stays matched.
  useEffect(() => {
    drawnCut.current = false;
    invalidate();
  }, [size.width, size.height, invalidate]);

  // One clock with the pager: redraw while before the cut, hide immediately at the cut, and stop burning frames past it.
  useEffect(() => {
    const sync = () => {
      const hidden = reducedMotion ? motion.target >= 0.5 : motion.target >= LANDING_CUT;
      const el = roomRef.current;
      if (el) {
        el.style.visibility = hidden ? 'hidden' : 'visible';
        el.style.pointerEvents = !hidden && motion.target < 0.01 ? 'auto' : 'none';
      }
      if (!hidden || !drawnCut.current) invalidate();
    };
    sync();
    return motion.onChange(sync);
  }, [invalidate, motion, reducedMotion, roomRef]);

  // Drag to look around the table a little; on a laptop the view also follows the mouse.
  useEffect(() => {
    const canvas = gl.domElement;
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const down = (event: PointerEvent) => {
      if (motion.target >= 0.01) return;
      drag = { x: event.clientX, y: event.clientY, yaw: turn.current.yaw, pitch: turn.current.pitch };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (motion.target >= 0.01) {
        drag = null;
        return;
      }
      const state = turn.current;
      const { width, height, left, top } = canvas.getBoundingClientRect();
      if (drag) {
        state.yaw = MathUtils.clamp(drag.yaw - ((event.clientX - drag.x) / width) * 1.6, -TURN.yaw, TURN.yaw);
        state.pitch = MathUtils.clamp(drag.pitch + ((event.clientY - drag.y) / height) * 0.8, -TURN.pitch, TURN.pitch);
      } else if (event.pointerType === 'mouse') {
        state.leanYaw = -((event.clientX - left) / width - 0.5) * 2 * LEAN.yaw;
        state.leanPitch = ((event.clientY - top) / height - 0.5) * 2 * LEAN.pitch;
      }
      invalidate();
    };
    const up = () => (drag = null);
    const leave = () => {
      turn.current.leanYaw = turn.current.leanPitch = 0;
      invalidate();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [gl, invalidate, motion]);

  useFrame(({ camera, gl: renderer, size: view }) => {
    const now = performance.now();
    const delta = Math.min(0.1, last.current ? (now - last.current) / 1000 : 1 / 60);
    last.current = now;

    const raw = motion.target;
    const pastCut = reducedMotion ? raw >= 0.5 : raw >= LANDING_CUT;
    const el = roomRef.current;
    if (el) {
      el.style.visibility = pastCut ? 'hidden' : 'visible';
      el.style.pointerEvents = !pastCut && raw < 0.01 ? 'auto' : 'none';
    }
    const t = reducedMotion ? 0 : MathUtils.clamp(raw, 0, LANDING_CUT);
    if (pastCut) drawnCut.current = true;

    // 0 -> 0.09: ribbon slips off.
    const untie = smoother(t, 0, 0.09);
    if (ribbon.current) {
      ribbon.current.visible = untie < 1;
      ribbon.current.position.y = untie * 0.06;
      ribbon.current.scale.setScalar(1 - untie * 0.6);
    }

    // 0.04 -> 0.28: scroll unrolls; 0.20 -> 0.34: waves relax flat under the sharp map plane.
    const opening = smoother(t, 0.04, 0.28);
    const flatten = paperFlatten(t);
    const geometryChanged = opening !== openingRef.current || flatten !== flattenRef.current;
    if (geometryChanged) {
      openingRef.current = opening;
      flattenRef.current = flatten;
      unroll(scrollRef.current, opening, flatten);
    }
    // Only refresh the tabletop shadow map when the scroll or ribbon is actually moving (saves full shadow pass during dive).
    const shadowsMoving = geometryChanged || (untie > 0 && untie < 1);
    renderer.shadowMap.autoUpdate = shadowsMoving;
    if (shadowsMoving) renderer.shadowMap.needsUpdate = true;

    // 0.24 -> 0.40: crisp high-resolution map fades in over the tabletop print.
    const sharpOpacity = roomSharpMapOpacity(t);
    if (sharpMesh.current) sharpMesh.current.visible = sharpOpacity > 0.002;
    if (sharpMaterial.current) sharpMaterial.current.opacity = sharpOpacity;

    // Visitor drag/lean eases in at rest and settles completely to zero before the cut.
    const state = turn.current;
    const settle = 1 - smoother(t, 0, 0.14);
    const ease = 1 - Math.exp(-6 * delta);
    if (t >= 0.18) {
      state.shownYaw = state.shownPitch = 0;
    } else {
      state.shownYaw += ((state.yaw + state.leanYaw) * settle - state.shownYaw) * ease;
      state.shownPitch += ((state.pitch + state.leanPitch) * settle - state.shownPitch) * ease;
    }

    // Rest pose beside (or above) the landing card, smoothly rising above the map and zooming straight into CUT_ROOM_SHOT.
    const { rest, cutPose, cutOffsetX, cutOffsetY } = viewMetrics;
    const { fit, offsetX: restOffsetX, offsetY: restOffsetY } = rest;
    const { offset, spherical } = orbit.current;
    offset.copy(SEAT).sub(OVERVIEW).multiplyScalar(fit);
    spherical.setFromVector3(offset);
    spherical.theta += state.shownYaw;
    spherical.phi = MathUtils.clamp(spherical.phi - state.shownPitch, 0.35, 1.4);

    const restAzimuth = spherical.theta;
    const restElevation = Math.PI / 2 - spherical.phi;
    const restDistance = spherical.radius;

    // Centre the target on the map early and match zoom velocity across LANDING_CUT so the camera flows right through with zero pause.
    const uTarget = smoother(t, 0.04, 0.3);
    const uAz = smoother(t, 0.05, 0.36);
    const uElev = smoother(t, 0.05, 0.4);
    const distStart = 0.06;
    const distSpan = LANDING_CUT - distStart;
    const logRatio = Math.max(0.5, Math.log(restDistance / cutPose.distance));
    const endSlope = MathUtils.clamp((CUT_LOG_ZOOM_SPEED * distSpan) / logRatio, 0.25, 1.4);
    const uDist = hermiteToCut((t - distStart) / distSpan, endSlope);

    target.current.copy(OVERVIEW).lerp(cutPose.target, uTarget);
    const azimuth = MathUtils.lerp(restAzimuth, cutPose.azimuth, uAz);
    const elevation = MathUtils.lerp(restElevation, cutPose.elevation, uElev);
    const distance = lerpDistance(restDistance, cutPose.distance, uDist);

    const flat = Math.cos(elevation) * distance;
    camera.position.set(
      target.current.x + Math.sin(azimuth) * flat,
      target.current.y + Math.sin(elevation) * distance,
      target.current.z + Math.cos(azimuth) * flat,
    );
    camera.lookAt(target.current);
    (camera as PerspectiveCamera).setViewOffset(
      view.width,
      view.height,
      MathUtils.lerp(restOffsetX, cutOffsetX, uAz),
      MathUtils.lerp(restOffsetY, cutOffsetY, uAz),
      view.width,
      view.height,
    );

    const turning = !pastCut && t < 0.18 && (
      Math.abs(state.shownYaw - (state.yaw + state.leanYaw) * settle) > 0.0005 ||
      Math.abs(state.shownPitch - (state.pitch + state.leanPitch) * settle) > 0.0005
    );
    // Stay locked to VSync while actively moving through the entrance instead of relying on cross-rAF invalidation.
    const diving = !pastCut && t > 0.0005;
    if (diving || turning) invalidate();
    else last.current = 0;
  });

  return (
    <>
      <primitive object={model} />
      <KfupmPin position={[PIN[0], 0.967, PIN[1]]} turn={0.3} />
      {/* Flat high-resolution map over Building 57, matching the 3D world's ground plane pixel-for-pixel at the cut. */}
      <mesh
        ref={sharpMesh}
        position={[ROOM_B57_X, SHARP_MAP_ROOM_Y, ROOM_B57_Z]}
        rotation-x={-Math.PI / 2}
        visible={false}
        renderOrder={10}
      >
        <planeGeometry args={[SHARP_MAP_ROOM_SIZE, SHARP_MAP_ROOM_SIZE]} />
        <meshBasicMaterial ref={sharpMaterial} map={sharpMap} toneMapped={false} transparent opacity={0} depthWrite={false} fog={false} />
      </mesh>
      {/* The map starts closed: rolled up and tied with a KFUPM green ribbon and a gold seal. */}
      <group position={[PAPER_X, PAPER_HEIGHT + SCROLL_RADIUS, PAPER_BACK]}>
        <group ref={ribbon}>
          <mesh rotation-z={Math.PI / 2} castShadow>
            <cylinderGeometry args={[SCROLL_RADIUS + 0.006, SCROLL_RADIUS + 0.006, 0.045, 40, 1, true]} />
            <meshStandardMaterial color="#009767" roughness={0.45} side={DoubleSide} />
          </mesh>
          <mesh position={[0, -0.008, SCROLL_RADIUS + 0.011]} rotation-x={Math.PI / 2} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 0.011, 28]} />
            <meshStandardMaterial color="#f0ba4f" metalness={0.75} roughness={0.28} />
          </mesh>
        </group>
      </group>
    </>
  );
}

/** A warm lamp hanging straight above the desk: the key light, pooling on the tabletop with soft shadows beneath each item. */
function DeskLight() {
  const spot = useRef<SpotLight>(null);

  useLayoutEffect(() => {
    if (spot.current) {
      spot.current.target.position.set(0.05, 0.97, 0);
      spot.current.target.updateMatrixWorld();
    }
  }, []);

  return (
    <spotLight
      ref={spot}
      color="#ffe4c2"
      position={[0.05, 3.3, 0]}
      intensity={40}
      angle={0.6}
      penumbra={0.75}
      decay={1.6}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={0.5}
      shadow-camera-far={7}
      shadow-bias={-0.0002}
      shadow-normalBias={0.01}
    />
  );
}

export default function WelcomeRoom({ motion, reducedMotion, roomRef, satin }: RoomProps) {
  return (
    <Canvas dpr={[1, 1.5]} shadows="soft" frameloop="demand" camera={{ fov: FIELD_OF_VIEW, near: 0.02, far: 35 }} gl={{ alpha: true }}>
      {/* Soft fill from the room, warm from below, so nothing falls to black. */}
      <hemisphereLight args={['#e6edf5', '#4a3a2c', 0.7]} />
      <DeskLight />
      <HangingRegalia satin={satin} />
      {/* A cool rim from behind, in KFUPM's blue, to lift the cap, the trophy and the roll off the dark. */}
      <directionalLight position={[1.8, 2.4, -3.2]} color="#9fd2e4" intensity={1.6} />
      {/* A faint warm bounce off the tabletop onto the front of the objects. */}
      <pointLight color="#ffd9a8" position={[0.4, 1.35, 1.9]} intensity={0.9} distance={4} decay={1.5} />
      {/* Soft studio panels for the gold and satin to reflect, built in code so nothing is downloaded. */}
      <Environment resolution={64} environmentIntensity={0.55}>
        <Lightformer form="circle" color="#fff1dc" intensity={2.6} position={[0, 4, 0]} scale={2.4} target={[0, 0, 0]} />
        <Lightformer form="rect" color="#9fd2e4" intensity={1.2} position={[2, 2, -4]} scale={[5, 1.5, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" color="#f0ba4f" intensity={0.8} position={[3, 1.5, 2]} scale={1.5} target={[0, 0, 0]} />
      </Environment>
      {/* The floor stays pure black, untouched by any light, so only the desk and the robes stand out. */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.004}>
        <planeGeometry args={[40, 40]} />
        <meshBasicMaterial color="#000000" />
      </mesh>
      <Suspense fallback={null}>
        <Table motion={motion} reducedMotion={reducedMotion} roomRef={roomRef} />
      </Suspense>
    </Canvas>
  );
}
