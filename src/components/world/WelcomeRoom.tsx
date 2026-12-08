'use client';

import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferAttribute, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Spherical, SpotLight, Vector3, type PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isWide } from '@/lib/freeArea';
import { FIELD_OF_VIEW } from './camera';
import { drawLandingPaperMap, drawLandingSharpMap } from './campusMap';
import {
  BUILDING57_OVERRIDE,
  LANDING_CENTER_M,
  LANDING_SHARP_HALF_M,
  PAPER_BACK,
  PAPER_BOUNDS_M,
  PAPER_DEPTH,
  PAPER_HEIGHT,
  PAPER_X,
  PAPER_Z,
  PRINT_DEPTH,
  PRINT_WIDTH,
  ROOM_B57_X,
  ROOM_B57_Z,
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
/** The middle of the opened map, and the camera's last position, close above it, as it enters. */
const PAPER_MIDDLE = new Vector3(PAPER_X, PAPER_HEIGHT, PAPER_Z);
const CLOSE_UP = new Vector3(PAPER_X + 0.04, PAPER_HEIGHT + 0.32, PAPER_Z + 0.11);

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

interface IntroProps {
  entering: boolean;
  duration: number;
  /** The room's own element, faded out on the same clock as the camera so the two never drift apart on a slow phone. */
  fadeRef: RefObject<HTMLElement | null>;
}

interface RoomProps extends IntroProps {
  /** The graduate's college colour, once known, for the robes on the wall. */
  satin?: string;
}

function Table({ entering, duration, fadeRef }: IntroProps) {
  const { scene } = useLoader(GLTFLoader, MODEL);
  const model = useMemo(() => scene.clone(true), [scene]);
  const paperMap = useMemo(
    () => drawLandingPaperMap(1536, Math.round(1536 * (PRINT_DEPTH / PRINT_WIDTH)), PAPER_BOUNDS_M, BUILDING57_OVERRIDE),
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
  const openingRef = useRef(0);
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
        part.material.color.set('#ffffff');
        part.material.map = paperMap;
        part.material.roughness = 0.9;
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
    openingRef.current = 0;
    unroll(surfaces, 0);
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
  const start = useRef<number | null>(null);
  const target = useRef(new Vector3());
  const ribbon = useRef<Group>(null);
  /** The visitor's turn of the view: where the drag or mouse asks for, and where the camera has eased to. */
  const turn = useRef({ yaw: 0, pitch: 0, leanYaw: 0, leanPitch: 0, shownYaw: 0, shownPitch: 0 });
  const orbit = useRef({ offset: new Vector3(), spherical: new Spherical() });
  const last = useRef(0);

  useEffect(() => {
    start.current = null;
    invalidate();
  }, [entering, invalidate]);

  // Drag to look around the table a little; on a laptop the view also follows the mouse.
  useEffect(() => {
    const canvas = gl.domElement;
    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const down = (event: PointerEvent) => {
      drag = { x: event.clientX, y: event.clientY, yaw: turn.current.yaw, pitch: turn.current.pitch };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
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
  }, [gl, invalidate]);

  useFrame(({ camera, size }) => {
    const now = performance.now();
    const delta = Math.min(0.1, last.current ? (now - last.current) / 1000 : 1 / 60);
    last.current = now;
    if (entering && start.current === null) start.current = now;
    const progress = start.current === null ? 0 : Math.min(1, (now - start.current) / duration);

    // The ribbon slips off and the map opens while the camera is already diving into it; the campus takes over
    // as the map lies open, so the visitor goes straight in and never stops to look at the paper.
    const untie = smoother(progress, 0, 0.12);
    if (ribbon.current) {
      ribbon.current.visible = untie < 1;
      ribbon.current.position.y = untie * 0.06;
      ribbon.current.scale.setScalar(1 - untie * 0.6);
    }
    const opening = smoother(progress, 0.04, 0.45);
    if (opening !== openingRef.current) {
      openingRef.current = opening;
      unroll(scrollRef.current, opening);
    }
    // The camera reaches the map just as it lies open, and the campus is already coming through.
    const glide = smoother(progress, 0, 0.62);
    if (fadeRef.current) fadeRef.current.style.opacity = String(1 - smoother(progress, 0.32, 0.8));

    // The visitor's turn eases in, and eases back out as the camera sets off, so every entrance takes the same path.
    const state = turn.current;
    const settle = 1 - smoother(progress, 0, 0.25);
    const ease = 1 - Math.exp(-6 * delta);
    state.shownYaw += ((state.yaw + state.leanYaw) * settle - state.shownYaw) * ease;
    state.shownPitch += ((state.pitch + state.leanPitch) * settle - state.shownPitch) * ease;

    // Frame the tabletop beside the landing card on desktop (or above it on a phone) via view offset on the full-screen canvas.
    const { fit, offsetX, offsetY } = restFraming(size.width, size.height);
    const { offset, spherical } = orbit.current;
    offset.copy(SEAT).sub(OVERVIEW).multiplyScalar(fit);
    spherical.setFromVector3(offset);
    spherical.theta += state.shownYaw;
    spherical.phi = MathUtils.clamp(spherical.phi - state.shownPitch, 0.35, 1.4);
    camera.position.setFromSpherical(spherical).add(OVERVIEW).lerp(CLOSE_UP, glide);
    camera.lookAt(target.current.copy(OVERVIEW).lerp(PAPER_MIDDLE, glide));
    (camera as PerspectiveCamera).setViewOffset(
      size.width,
      size.height,
      offsetX * (1 - glide),
      offsetY * (1 - glide),
      size.width,
      size.height,
    );

    const turning = Math.abs(state.shownYaw - (state.yaw + state.leanYaw) * settle) > 0.0005 ||
      Math.abs(state.shownPitch - (state.pitch + state.leanPitch) * settle) > 0.0005;
    if ((entering && progress < 1) || turning) invalidate();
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
      shadow-mapSize={[2048, 2048]}
      shadow-camera-near={0.5}
      shadow-camera-far={7}
      shadow-bias={-0.0002}
      shadow-normalBias={0.01}
    />
  );
}

export default function WelcomeRoom({ entering, duration, fadeRef, satin }: RoomProps) {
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
        <Table entering={entering} duration={duration} fadeRef={fadeRef} />
      </Suspense>
    </Canvas>
  );
}
