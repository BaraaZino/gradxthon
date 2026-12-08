import type { ThreeElements } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  MeshLambertMaterial,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Vec3 = [number, number, number];
type MeshProps = Omit<ThreeElements['mesh'], 'geometry' | 'material'>;

/** The KFUPM palette from the brand guidelines (v1.2, section 6). Branded things in the world use only these. */
export const BRAND = {
  turquoise: '#115f66',
  green: '#009767',
  beige: '#ece0c7',
  sand: '#aa8c6d',
  yellow: '#f0ba4f',
  blue: '#71b8d4',
  gray: '#adacad',
  white: '#ffffff',
  black: '#000000',
};

/**
 * Every shared colour in the world; docs/COLORS.md explains the choices.
 * Buildings, signs, gates, buses and lights take the brand palette. Nature and everyday things (grass, trees, skin,
 * asphalt, the running track) keep their real colours, which the guidelines don't cover.
 * Some names (purple, lilac) are from the first version.
 */
export const COLORS = {
  white: BRAND.white,
  cream: BRAND.beige,
  lilac: BRAND.sand,
  purple: BRAND.turquoise,
  deep: BRAND.turquoise,
  night: BRAND.black,
  gold: BRAND.yellow,
  green: BRAND.green,
  gray: BRAND.gray,
  lawn: '#58ad6c',
  leaf: '#1e7448',
  leafMid: '#2b8a52',
  leafLight: '#4fa457',
  trunk: '#7a4e2e',
  asphalt: '#4c5a66',
  track: '#bf6248',
  pitch: '#2a8c4e',
  stands: BRAND.blue,
  route: BRAND.turquoise,
  bus: BRAND.green,
  skin: '#d8a987',
  gown: '#1c1b1e',
};

/** A shade between two palette colours, for things that need a light and a dark side. */
export const mix = (from: string, to: string, share: number) => `#${new Color(from).lerp(new Color(to), share).getHexString()}`;

/** The arrows of your own walk: a deeper yellow, with a light running along it. */
export const YOUR_ARROWS = { base: mix(BRAND.yellow, BRAND.sand, 0.45), lit: mix(BRAND.yellow, BRAND.white, 0.65) };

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
  // Text that changes, such as a guest's name as it is typed, makes a new texture each time; the old one is freed.
  useEffect(() => () => texture.dispose(), [texture]);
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

export const cloud = model(
  ([[0, 0, 0, 2.2], [2.1, -0.3, 0.3, 1.6], [-2.2, -0.35, 0.1, 1.5], [0.8, 0.5, -0.9, 1.5]] as const).map(([x, y, z, size]) => ({
    shape: new IcosahedronGeometry(size, 2),
    color: COLORS.white,
    position: [x, y, z],
    scale: [1, 0.72, 1],
  })),
);
