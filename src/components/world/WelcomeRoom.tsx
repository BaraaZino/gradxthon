'use client';

import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, MathUtils, Mesh, MeshStandardMaterial, SpotLight, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL = `${process.env.NEXT_PUBLIC_JOURNEY_BASE ?? ''}/journey/welcome-room.glb`;
const OVERVIEW = new Vector3(0, 0.67, 0);
const BUILDING_57 = new Vector3(0.29, 0.985, 0.29);
const SEAT = new Vector3(2.1, 3.55, 5.35);
const CLOSE_UP = new Vector3(0.42, 1.28, 0.53);
// These dimensions are the tabletop sheet generated in build-welcome-room.py.
const PAPER_BACK = -0.12;
const PAPER_DEPTH = 0.84;
const PAPER_HEIGHT = 0.976;
const SCROLL_RADIUS = 0.082;

interface ScrollSurface {
  position: BufferAttribute;
  normal: BufferAttribute;
  flatPosition: ArrayLike<number>;
  flatNormal: ArrayLike<number>;
}

function unroll(surfaces: ScrollSurface[], progress: number) {
  const edge = PAPER_BACK + PAPER_DEPTH * progress;
  const outerRadius = SCROLL_RADIUS - progress * 0.028;
  for (const { position, normal, flatPosition, flatNormal } of surfaces) {
    for (let vertex = 0; vertex < position.count; vertex++) {
      const i = 3 * vertex;
      const x = flatPosition[i];
      const y = flatPosition[i + 1];
      const z = flatPosition[i + 2];
      const remaining = Math.max(0, z - edge);
      if (!remaining || progress === 1) {
        position.setXYZ(vertex, x, y, z);
        normal.setXYZ(vertex, flatNormal[i], flatNormal[i + 1], flatNormal[i + 2]);
        continue;
      }

      // The print faces inward while curled. As the roll moves forward, the
      // unrolled part keeps its original position and the image is revealed.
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
}

function Table({ entering, duration }: IntroProps) {
  const { scene } = useLoader(GLTFLoader, MODEL);
  const model = useMemo(() => scene.clone(true), [scene]);
  const scrollRef = useRef<ScrollSurface[]>([]);
  const openingRef = useRef(0);

  useLayoutEffect(() => {
    const surfaces: ScrollSurface[] = [];
    const originalGeometries: { part: Mesh; geometry: Mesh['geometry'] }[] = [];
    model.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const material = part.material;
      const isPrint = part.name === 'ScrollPrint';
      part.castShadow = !isPrint;
      part.receiveShadow = !part.name.startsWith('Scroll');
      if (!isPrint && part.name !== 'ScrollPaper') return;

      originalGeometries.push({ part, geometry: part.geometry });
      part.geometry = part.geometry.clone();
      part.frustumCulled = false;
      const position = part.geometry.getAttribute('position');
      const normal = part.geometry.getAttribute('normal');
      if (position instanceof BufferAttribute && normal instanceof BufferAttribute) {
        surfaces.push({ position, normal, flatPosition: position.array.slice(),
          flatNormal: normal.array.slice() });
      }
      if (material instanceof MeshStandardMaterial && material.map) material.map.anisotropy = 8;
    });
    scrollRef.current = surfaces;
    openingRef.current = 0;
    unroll(surfaces, 0);
    return () => {
      for (const { part, geometry } of originalGeometries) {
        part.geometry.dispose();
        part.geometry = geometry;
      }
      scrollRef.current = [];
    };
  }, [model]);

  const invalidate = useThree((state) => state.invalidate);
  const start = useRef<number | null>(null);
  const target = useRef(new Vector3());

  useEffect(() => {
    start.current = null;
    invalidate();
  }, [entering, invalidate]);

  useFrame(({ camera, size }) => {
    const now = performance.now();
    if (entering && start.current === null) start.current = now;
    const progress = start.current === null ? 0 : Math.min(1, (now - start.current) / duration);
    const opening = MathUtils.smoothstep(progress, 0.06, 0.59);
    if (opening !== openingRef.current) {
      openingRef.current = opening;
      unroll(scrollRef.current, opening);
    }
    const eased = MathUtils.smoothstep(progress, 0.48, 1);
    const fit = Math.max(1.02, 0.87 / (size.width / size.height));
    camera.position.copy(SEAT).multiplyScalar(fit).lerp(CLOSE_UP, eased);
    camera.lookAt(target.current.copy(OVERVIEW).lerp(BUILDING_57, eased));
    if (entering && progress < 1) invalidate();
  });

  return <primitive object={model} />;
}

function DeskLight() {
  const spot = useRef<SpotLight>(null);

  useLayoutEffect(() => {
    if (spot.current) {
      spot.current.target.position.set(0, 0.83, 0.09);
      spot.current.target.updateMatrixWorld();
    }
  }, []);

  return (
    <spotLight
      ref={spot}
      position={[-0.45, 3.7, 0.35]}
      intensity={39}
      angle={0.53}
      penumbra={0.82}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={0.4}
      shadow-camera-far={6}
      shadow-bias={-0.0003}
      shadow-normalBias={0.012}
      shadow-radius={4}
    />
  );
}

export default function WelcomeRoom({ entering, duration }: IntroProps) {
  return (
    <Canvas dpr={[1, 1.5]} shadows frameloop="demand" camera={{ fov: 33, near: 0.045, far: 35 }}>
      <hemisphereLight args={['#eff3ff', '#57483d', 0.72]} />
      <directionalLight position={[2.4, 2.2, -2.8]} color="#f7f7ff" intensity={0.75} />
      <DeskLight />
      <pointLight color="#ffffff" position={[-1.6, 0.65, 1.85]} intensity={3.3} distance={5} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.004} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#111316" roughness={0.96} />
      </mesh>
      <Suspense fallback={null}>
        <Table entering={entering} duration={duration} />
      </Suspense>
    </Canvas>
  );
}
