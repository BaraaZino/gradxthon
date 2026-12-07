import type { ThreeElements } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  MeshLambertMaterial,
  SRGBColorSpace,
  SphereGeometry,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Gender } from '@/lib/types';

type Vec3 = [number, number, number];
type MeshProps = Omit<ThreeElements['mesh'], 'geometry' | 'material'>;

/**
 * Every shared colour in the world; docs/COLORS.md explains the choices.
 * Some names (purple, lilac) are from the first version. They stay until the new map is merged, so it picks up these values by itself.
 */
export const COLORS = {
  white: '#ffffff',
  cream: '#fff4dc',
  lilac: '#ffd591',
  purple: '#2c5e65',
  deep: '#003e51',
  night: '#002a37',
  gold: '#ffd23f',
  green: '#008540',
  lawn: '#a5dc58',
  leaf: '#2fa84f',
  leafMid: '#48bd4a',
  leafLight: '#7ed348',
  trunk: '#9a6238',
  asphalt: '#4c5a66',
  track: '#ee5a3a',
  pitch: '#35a648',
  stands: '#1f9db0',
  route: '#0a6b80',
  bus: '#00a352',
  skin: '#d8a987',
  gown: '#1c1b1e',
};
export const CAR_COLORS = ['#e8323f', '#1f7bf0', '#ffffff', '#ff7a1a', '#12b8a6', '#7a4df0'];

const materials = new Map<string, MeshLambertMaterial>();
/** One material per colour, shared by every mesh. */
export function paint(color: string) {
  let material = materials.get(color);
  if (!material) materials.set(color, (material = new MeshLambertMaterial({ color })));
  return material;
}

/** For models merged into one mesh, which keep their colours per vertex. */
export const vertexPaint = new MeshLambertMaterial({ vertexColors: true });

export interface Part {
  shape: BufferGeometry;
  color: string;
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
}

/** Merges coloured parts into one geometry, so a whole model costs one draw call. */
export function model(parts: Part[]) {
  const shapes = parts.map(({ shape, color, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] }) => {
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
    part.scale(...scale).rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...position);
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
    part.setAttribute('color', new BufferAttribute(colors, 3));
    return part;
  });
  return mergeGeometries(shapes);
}

export const box = (width: number, height: number, depth: number, radius = 0.06) =>
  radius ? new RoundedBoxGeometry(width, height, depth, 2, radius) : new BoxGeometry(width, height, depth);

export function Block({ size, color, radius = 0.12, ...props }: MeshProps & { size: Vec3; color: string; radius?: number }) {
  const [width, height, depth] = size;
  const geometry = useMemo(() => box(width, height, depth, radius), [width, height, depth, radius]);
  return <mesh geometry={geometry} material={paint(color)} castShadow receiveShadow {...props} />;
}

export function Model({ geometry, ...props }: MeshProps & { geometry: BufferGeometry }) {
  return <mesh geometry={geometry} material={vertexPaint} castShadow receiveShadow {...props} />;
}

/** The round base each scene stands on. */
export function Plinth({ radius, ...props }: MeshProps & { radius: number }) {
  const geometry = useMemo(() => new CylinderGeometry(radius, radius + 0.35, 0.4, 64), [radius]);
  return <mesh geometry={geometry} material={paint(COLORS.lawn)} position-y={0.1} receiveShadow {...props} />;
}

export interface SignLine {
  text: string;
  /** Share of the sign's height. */
  size: number;
  color?: string;
}

interface SignProps extends MeshProps {
  width: number;
  height: number;
  lines: SignLine[];
  background?: string;
  /** A second colour turns the background into a gradient. */
  backgroundEnd?: string;
}

/** Short text inside the world, drawn by the browser so Arabic letters join correctly. */
export function Sign({ width, height, lines, background = COLORS.white, backgroundEnd, ...props }: SignProps) {
  const content = JSON.stringify(lines);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    const scale = 512 / Math.max(width, height);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (context) {
      const fill = context.createLinearGradient(0, 0, canvas.width, canvas.height);
      fill.addColorStop(0, background);
      fill.addColorStop(1, backgroundEnd ?? background);
      context.fillStyle = fill;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.direction = 'rtl';
      const family = getComputedStyle(document.documentElement).getPropertyValue('--font-display');
      const parsed = JSON.parse(content) as SignLine[];
      const total = parsed.reduce((sum, line) => sum + line.size, 0) * 1.25;
      let y = (canvas.height * (1 - total)) / 2;
      for (const line of parsed) {
        const lineHeight = line.size * 1.25 * canvas.height;
        context.font = `700 ${line.size * canvas.height}px ${family}`;
        context.fillStyle = line.color ?? COLORS.night;
        context.fillText(line.text, canvas.width / 2, y + lineHeight / 2, canvas.width * 0.9);
        y += lineHeight;
      }
    }
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.anisotropy = 4;
    return result;
  }, [width, height, content, background, backgroundEnd]);
  return (
    <mesh {...props}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** A round, leafy tree: three tones, light at the top. */
export const treeGeometry = model([
  { shape: new CylinderGeometry(0.16, 0.24, 1.6, 8), color: COLORS.trunk, position: [0, 0.8, 0] },
  { shape: new IcosahedronGeometry(1.15, 1), color: COLORS.leaf, position: [0, 2.3, 0] },
  { shape: new IcosahedronGeometry(0.8, 1), color: COLORS.leafMid, position: [0.6, 2.75, 0.25] },
  { shape: new IcosahedronGeometry(0.72, 1), color: COLORS.leafLight, position: [-0.35, 3.2, 0.1] },
]);
export const Tree = (props: MeshProps) => <Model geometry={treeGeometry} {...props} />;

const SIDES = [-1, 1];

const graduates: Record<Gender, (satin: string) => Part[]> = {
  ذكر: (satin) => [
    { shape: new CylinderGeometry(0.2, 0.36, 1.3, 12), color: COLORS.gown, position: [0, 0.68, 0] },
    { shape: box(0.2, 1.25, 0.12, 0.03), color: COLORS.white, position: [0, 0.66, 0.25], rotation: [-0.12, 0, 0] },
    ...SIDES.flatMap((side): Part[] => [
      { shape: box(0.035, 1.2, 0.1, 0.01), color: COLORS.gold, position: [side * 0.12, 0.68, 0.27], rotation: [-0.12, 0, 0] },
      { shape: new SphereGeometry(0.15, 10, 8), color: satin, position: [side * 0.2, 1.2, 0], scale: [1, 0.85, 1.05] },
      { shape: box(0.12, 0.85, 0.24, 0.05), color: satin, position: [side * 0.3, 0.82, 0.02], rotation: [0, 0, side * 0.13] },
    ]),
    { shape: new SphereGeometry(0.2, 10, 8), color: COLORS.skin, position: [0, 1.5, 0.05] },
    { shape: new SphereGeometry(0.24, 10, 8), color: COLORS.white, position: [0, 1.55, -0.04] },
    { shape: new ConeGeometry(0.3, 0.5, 10), color: COLORS.white, position: [0, 1.35, -0.09] },
    { shape: new CylinderGeometry(0.245, 0.245, 0.07, 14), color: COLORS.gown, position: [0, 1.66, -0.04] },
  ],
  أنثى: (satin) => [
    { shape: new CylinderGeometry(0.18, 0.4, 1.3, 12), color: COLORS.gown, position: [0, 0.68, 0] },
    { shape: new ConeGeometry(0.3, 0.42, 12), color: satin, position: [0, 1.16, -0.02] },
    ...SIDES.map((side): Part => ({ shape: box(0.13, 0.5, 0.08, 0.02), color: satin, position: [side * 0.09, 1, 0.22], rotation: [-0.16, 0, side * -0.22] })),
    { shape: new SphereGeometry(0.19, 10, 8), color: COLORS.skin, position: [0, 1.48, 0.07] },
    { shape: new SphereGeometry(0.235, 10, 8), color: COLORS.gown, position: [0, 1.49, -0.03] },
    { shape: new CylinderGeometry(0.2, 0.2, 0.1, 10), color: COLORS.gown, position: [0, 1.69, -0.02] },
    { shape: box(0.56, 0.04, 0.56, 0.01), color: COLORS.gown, position: [0, 1.76, -0.02], rotation: [0, Math.PI / 4, 0] },
    { shape: box(0.03, 0.26, 0.03, 0), color: COLORS.gold, position: [0.3, 1.64, 0.05] },
  ],
};

const dressed = new Map<string, BufferGeometry>();
/** A graduate in black with their college's satin: bisht and white ghutra, or robe, cap and hood. Facing +z, 1.8 tall. */
export function graduateModel(gender: Gender, satin = COLORS.gold) {
  const key = `${gender} ${satin}`;
  let geometry = dressed.get(key);
  if (!geometry) dressed.set(key, (geometry = model(graduates[gender](satin))));
  return geometry;
}

export const cloud = model(
  ([[0, 0, 0, 2.2], [2.1, -0.3, 0.3, 1.6], [-2.2, -0.35, 0.1, 1.5], [0.8, 0.5, -0.9, 1.5]] as const).map(([x, y, z, size]) => ({
    shape: new IcosahedronGeometry(size, 2),
    color: COLORS.white,
    position: [x, y, z],
    scale: [1, 0.72, 1],
  })),
);
