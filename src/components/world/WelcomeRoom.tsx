'use client';

import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { MathUtils, Mesh, MeshStandardMaterial, Object3D, SpotLight, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const MODEL = `${process.env.NEXT_PUBLIC_JOURNEY_BASE ?? ''}/journey/welcome-room.glb`;
const OVERVIEW = new Vector3(0, 0.67, 0);
const BUILDING_57 = new Vector3(0.35, 0.985, 0.23);
const SEAT = new Vector3(2.1, 3.55, 5.35);
const CLOSE_UP = new Vector3(0.48, 1.28, 0.47);
const CLOSED = Math.PI - 0.025;

interface IntroProps {
  entering: boolean;
  duration: number;
}

function Table({ entering, duration }: IntroProps) {
  const foldRef = useRef<Object3D>(null);
  const { scene } = useLoader(GLTFLoader, MODEL);
  useLayoutEffect(() => {
    foldRef.current = scene.getObjectByName('MapFold') ?? null;
    if (foldRef.current) foldRef.current.rotation.z = CLOSED;
    scene.traverse((part) => {
      if (part instanceof Mesh) {
        const material = part.material;
        part.castShadow = !(material instanceof MeshStandardMaterial &&
          (material.name === 'Ink' || material.name === 'Map cover ink'));
        part.receiveShadow = !part.name.startsWith('Map_folding') && !part.name.startsWith('Map_back');
        if (part.material instanceof MeshStandardMaterial && part.material.map) {
          part.material.map.anisotropy = 8;
        }
      }
    });
    return () => { foldRef.current = null; };
  }, [scene]);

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
    const opening = MathUtils.smoothstep(progress, 0.06, 0.52);
    if (foldRef.current) foldRef.current.rotation.z = CLOSED * (1 - opening);
    const eased = MathUtils.smoothstep(progress, 0.43, 1);
    const fit = Math.max(1.02, 0.87 / (size.width / size.height));
    camera.position.copy(SEAT).multiplyScalar(fit).lerp(CLOSE_UP, eased);
    camera.lookAt(target.current.copy(OVERVIEW).lerp(BUILDING_57, eased));
    if (entering && progress < 1) invalidate();
  });

  return <primitive object={scene} />;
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
