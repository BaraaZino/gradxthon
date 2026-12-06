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

export const COLORS = {
  white: '#ffffff',
  cream: '#f4ecdf',
  lilac: '#cbbcf0',
  purple: '#5b31c9',
  deep: '#2b1264',
  night: '#16003f',
  gold: '#f4c94a',
  leaf: '#4f9d7c',
  trunk: '#a5805c',
  skin: '#d8a987',
  asphalt: '#5c5180',
};

const materials = new Map<string, MeshLambertMaterial>();
/** One material per colour, shared by every mesh. */
export function paint(color: string) {
  let material = materials.get(color);
  if (!material) materials.set(color, (material = new MeshLambertMaterial({ color })));
  return material;
}

/** For models merged into one mesh, which keep their colours per vertex. */
export const vertexPaint = new MeshLambertMaterial({ vertexColors: true });

interface Part {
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
  return <mesh geometry={geometry} material={paint('#e6dcfa')} position-y={0.1} receiveShadow {...props} />;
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

const palm = model([
  { shape: new CylinderGeometry(0.13, 0.2, 3, 7), color: COLORS.trunk, position: [0, 1.5, 0] },
  ...Array.from({ length: 8 }, (_, i): Part => {
    const angle = (i / 8) * Math.PI * 2;
    return {
      shape: new ConeGeometry(0.24, 1.7, 4).translate(0, 0.85, 0),
      color: i % 2 ? COLORS.leaf : '#63b491',
      scale: [1, 1, 0.35],
      rotation: [1.85, angle, 0],
      position: [0, 3, 0],
    };
  }),
]);
export const Palm = (props: MeshProps) => <Model geometry={palm} {...props} />;

/** Graduates in the dress the data describes: bisht and white ghutra, or robe, cap and stole. Facing +z, 1.8 tall. */
export const graduateModels: Record<Gender, BufferGeometry> = {
  ذكر: model([
    { shape: new CylinderGeometry(0.2, 0.36, 1.3, 10), color: '#5a3f68', position: [0, 0.68, 0] },
    { shape: box(0.2, 1.25, 0.12, 0.03), color: COLORS.white, position: [0, 0.66, 0.25], rotation: [-0.12, 0, 0] },
    { shape: box(0.04, 1.2, 0.1, 0.01), color: COLORS.gold, position: [0.12, 0.68, 0.27], rotation: [-0.12, 0, 0] },
    { shape: box(0.04, 1.2, 0.1, 0.01), color: COLORS.gold, position: [-0.12, 0.68, 0.27], rotation: [-0.12, 0, 0] },
    { shape: new SphereGeometry(0.2, 10, 8), color: COLORS.skin, position: [0, 1.5, 0.05] },
    { shape: new SphereGeometry(0.24, 10, 8), color: COLORS.white, position: [0, 1.55, -0.04] },
    { shape: new ConeGeometry(0.32, 0.55, 10), color: COLORS.white, position: [0, 1.33, -0.09] },
    { shape: new CylinderGeometry(0.235, 0.235, 0.06, 12), color: COLORS.night, position: [0, 1.66, -0.04] },
  ]),
  أنثى: model([
    { shape: new CylinderGeometry(0.18, 0.4, 1.3, 10), color: '#6846c7', position: [0, 0.68, 0] },
    { shape: new ConeGeometry(0.27, 0.6, 10), color: COLORS.gold, position: [0, 1.06, -0.05] },
    { shape: box(0.1, 0.8, 0.1, 0.02), color: COLORS.gold, position: [0.09, 0.92, 0.23], rotation: [-0.16, 0, 0] },
    { shape: box(0.1, 0.8, 0.1, 0.02), color: COLORS.gold, position: [-0.09, 0.92, 0.23], rotation: [-0.16, 0, 0] },
    { shape: new SphereGeometry(0.19, 10, 8), color: COLORS.skin, position: [0, 1.48, 0.07] },
    { shape: new SphereGeometry(0.235, 10, 8), color: '#2a1d47', position: [0, 1.49, -0.03] },
    { shape: new CylinderGeometry(0.2, 0.2, 0.1, 10), color: '#6846c7', position: [0, 1.69, -0.02] },
    { shape: box(0.56, 0.04, 0.56, 0.01), color: '#6846c7', position: [0, 1.76, -0.02], rotation: [0, Math.PI / 4, 0] },
    { shape: box(0.03, 0.26, 0.03, 0), color: COLORS.gold, position: [0.3, 1.64, 0.05] },
  ]),
};

export const cloud = model(
  ([[0, 0, 0, 2.2], [2.1, -0.3, 0.3, 1.6], [-2.2, -0.35, 0.1, 1.5], [0.8, 0.5, -0.9, 1.5]] as const).map(([x, y, z, size]) => ({
    shape: new IcosahedronGeometry(size, 2),
    color: COLORS.white,
    position: [x, y, z],
    scale: [1, 0.72, 1],
  })),
);
