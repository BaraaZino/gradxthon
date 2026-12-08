import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { BackSide, Color, DirectionalLight, Fog, HemisphereLight, MathUtils, Mesh, MeshLambertMaterial, PointLight, ShaderMaterial, Vector3 } from 'three';
import { phases, stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import { PLACES } from './layout';

/**
 * One look per phase of the journey. `top` matches --sky in globals.css, so the header blends in.
 * Sky and haze come from the KFUPM palette: Turquoise above, Beige haze by day, a Yellow sunset, and a Turquoise glow at night.
 * Ground and light are natural colours, which the brand guidelines don't cover.
 */
const LOOKS = [
  { top: '#115f66', horizon: '#ece0c7', ground: '#3f9a5c', sun: '#fff1d6', sunPower: 1.9, fill: '#fff8ec', bounce: '#cfe3b5', fillPower: 1.8, stage: 0 },
  { top: '#115f66', horizon: '#f0ba4f', ground: '#3d9257', sun: '#ffd9a8', sunPower: 2, fill: '#fff1e0', bounce: '#ecd2b0', fillPower: 1.8, stage: 0 },
  { top: '#082b2e', horizon: '#115f66', ground: '#173a33', sun: '#d8e4ff', sunPower: 1.1, fill: '#b9c8f0', bounce: '#2c3f6a', fillPower: 1.6, stage: 120 },
].map((look) => ({
  ...look,
  top: new Color(look.top),
  horizon: new Color(look.horizon),
  ground: new Color(look.ground),
  sun: new Color(look.sun),
  fill: new Color(look.fill),
  bounce: new Color(look.bounce),
}));

const lookOfStop = [0, ...stations.map((station) => Math.min(phases.indexOf(station.phase), LOOKS.length - 1))];

const skyShader = {
  vertexShader: `varying vec3 direction; void main() { direction = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 direction;
    void main() { gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.3, direction.y)), 1.0);
    #include <colorspace_fragment>
    }`,
};

const skyMaterial = new ShaderMaterial({
  ...skyShader,
  side: BackSide,
  depthWrite: false,
  uniforms: { top: { value: new Color() }, horizon: { value: new Color() } },
});
const groundMaterial = new MeshLambertMaterial();
const fog = new Fog('#ffffff', 50, 200);

const SUN_OFFSET = new Vector3(0.45, 1, 0.55);

interface Props {
  motion: JourneyMotion;
  shadows: boolean;
}

/** Sky, ground, fog and light, blended between phases as the journey moves. */
export function Atmosphere({ motion, shadows }: Props) {
  const sky = useRef<Mesh>(null);
  const sun = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  const stage = useRef<PointLight>(null);

  useFrame(({ camera }) => {
    const { focus } = motion;
    const outdoors = 1 - motion.indoors;
    const stop = Math.min(Math.floor(motion.current), lookOfStop.length - 1);
    const t = MathUtils.smoothstep(motion.current - stop, 0.15, 0.85);
    const from = LOOKS[lookOfStop[stop]];
    const to = LOOKS[lookOfStop[Math.min(stop + 1, lookOfStop.length - 1)]];
    const { uniforms } = skyMaterial;
    uniforms.top.value.lerpColors(from.top, to.top, t);
    uniforms.horizon.value.lerpColors(from.horizon, to.horizon, t);
    groundMaterial.color.lerpColors(from.ground, to.ground, t);
    fog.color.copy(uniforms.horizon.value);
    fog.near = focus.distance * 1.15 + focus.radius;
    fog.far = focus.distance * 2.2 + 130;
    sky.current?.position.copy(camera.position);

    if (sun.current) {
      const reach = focus.radius * 1.5 + 4;
      sun.current.color.lerpColors(from.sun, to.sun, t);
      sun.current.intensity = MathUtils.lerp(from.sunPower, to.sunPower, t) * outdoors;
      sun.current.target.position.set(focus.x, focus.y, focus.z);
      sun.current.target.updateMatrixWorld();
      sun.current.position.set(focus.x, focus.y, focus.z).addScaledVector(SUN_OFFSET, reach * 1.6);
      const { camera: view } = sun.current.shadow;
      if (Math.abs(view.right - reach) > 0.5) {
        view.left = view.bottom = -reach;
        view.right = view.top = reach;
        view.far = reach * 4;
        view.updateProjectionMatrix();
      }
    }
    if (fill.current) {
      fill.current.color.lerpColors(from.fill, to.fill, t);
      fill.current.groundColor.lerpColors(from.bounce, to.bounce, t);
      fill.current.intensity = MathUtils.lerp(from.fillPower, to.fillPower, t) * outdoors;
    }
    if (stage.current) stage.current.intensity = MathUtils.lerp(from.stage, to.stage, t) * outdoors;
  });

  return (
    <>
      <primitive object={fog} attach="fog" />
      <mesh ref={sky} material={skyMaterial} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[300, 32, 16]} />
      </mesh>
      <mesh material={groundMaterial} rotation-x={-Math.PI / 2} position={[-70, -0.1, 0]} receiveShadow>
        <circleGeometry args={[460, 48]} />
      </mesh>
      <hemisphereLight ref={fill} />
      <directionalLight ref={sun} castShadow={shadows} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04} />
      <pointLight ref={stage} color="#d8f4ff" position={[PLACES.stadium[0] - 15, 9, 0]} distance={60} decay={1.7} />
    </>
  );
}
