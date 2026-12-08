import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { BRAND, COLORS, mix, type SignLine } from '../kit';
import type { Finish } from './garments';

/**
 * The gown room's materials: real cloth, lacquer and brass under the room's own lights, instead of the flat colours the
 * rest of the world is painted in. Every colour is from the brand palette or a mix of it; the college's satin is the
 * only colour that is yours.
 */

/** Brass, a little warmer than the brand's yellow. */
export const BRASS = mix(BRAND.yellow, BRAND.sand, 0.28);
/** The room's warm light. */
export const WARM = mix(BRAND.yellow, BRAND.white, 0.62);

/**
 * What the room's shiny surfaces reflect: a dark turquoise room with warm lights in its ceiling and a soft glow where
 * you stand. Worked out once into a blurred environment map.
 */
export function roomReflections(renderer: WebGLRenderer): Texture {
  const scene = new Scene();
  const shell = new Mesh(new BoxGeometry(12, 4, 12), new MeshBasicMaterial({ color: mix(BRAND.turquoise, BRAND.black, 0.82), side: BackSide }));
  shell.position.y = 1.8;
  scene.add(shell);
  const glow = (color: string, power: number) => new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) });
  const panel = (width: number, height: number, material: Material, position: [number, number, number], rotation: [number, number, number]) => {
    const mesh = new Mesh(new PlaneGeometry(width, height), material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    scene.add(mesh);
  };
  const lamp = glow(WARM, 6);
  for (const [x, z] of [[-1.4, 2.2], [2.6, 2.8], [-2.6, -1.2], [2.6, -1.2]]) panel(0.5, 0.5, lamp, [x, 3.7, z], [Math.PI / 2, 0, 0]);
  panel(2.6, 0.2, glow(WARM, 4), [0, 3, -0.6], [Math.PI / 2, 0, 0]);
  panel(5, 2.2, glow(mix(WARM, BRAND.turquoise, 0.35), 0.55), [-1, 1.6, 5.8], [0, Math.PI, 0]);
  panel(8, 1.2, glow(mix(BRAND.turquoise, BRAND.black, 0.5), 1), [0, 0.6, -5.9], [0, 0, 0]);
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(scene, 0.035);
  generator.dispose();
  scene.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      (object.material as Material).dispose();
    }
  });
  return target.texture;
}

/** Fine noise for the weave of cloth, used as a bump. One tile is two centimetres. */
function weave() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#808080';
    context.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) {
      for (let x = 0; x < 64; x += 2) {
        const over = ((x + y) / 2) % 2 === 0;
        const shade = (over ? 150 : 105) + Math.round(Math.random() * 24 - 12);
        context.fillStyle = `rgb(${shade},${shade},${shade})`;
        context.fillRect(x, y, 2, 2);
      }
    }
  }
  return tiled(canvas, 50);
}

/** Satin stitches of gold thread, slanting side by side, for the bisht's embroidered edging. One tile is three centimetres. */
function stitches() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#3a3a3a';
    context.fillRect(0, 0, 64, 64);
    context.lineCap = 'round';
    for (let i = -64; i < 128; i += 6) {
      const gradient = context.createLinearGradient(i, 0, i + 24, 64);
      gradient.addColorStop(0, '#c8c8c8');
      gradient.addColorStop(0.5, '#ffffff');
      gradient.addColorStop(1, '#b4b4b4');
      context.strokeStyle = gradient;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(i, 0);
      context.lineTo(i + 24, 64);
      context.stroke();
    }
  }
  return tiled(canvas, 1 / 0.03);
}

/** Long, quiet wood grain for the inside of your locker. One tile is sixty centimetres. */
function grain() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#f2f2f2';
    context.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * 128;
      const bend = Math.random() * 6 - 3;
      context.strokeStyle = `rgba(150, 140, 130, ${0.05 + Math.random() * 0.12})`;
      context.lineWidth = 0.6 + Math.random() * 1.8;
      context.beginPath();
      context.moveTo(x, 0);
      context.bezierCurveTo(x + bend, 170, x - bend, 340, x, 512);
      context.stroke();
    }
  }
  const texture = tiled(canvas, 1 / 0.6);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function tiled(canvas: HTMLCanvasElement, perMetre: number) {
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(perMetre, perMetre);
  texture.anisotropy = 4;
  return texture;
}

/** Every material in the room. `satin` is your college's colour, for the stole. */
export function roomFinishes(reflections: Texture, satin: string) {
  const textures = { weave: weave(), stitches: stitches(), grain: grain() };
  const cloth = (color: string, roughness: number, sheen: number, shine: string, bump = 0.6) =>
    new MeshPhysicalMaterial({
      color,
      vertexColors: true,
      roughness,
      sheen,
      sheenColor: shine,
      sheenRoughness: 0.55,
      bumpMap: textures.weave,
      bumpScale: bump,
      envMap: reflections,
      envMapIntensity: 0.22,
      side: DoubleSide,
    });
  const black = COLORS.gown;
  const clothes: Record<Finish, Material> = {
    wool: cloth(mix(black, BRAND.black, 0.45), 0.92, 0.5, mix(BRAND.gray, BRAND.black, 0.78)),
    crepe: cloth(mix(black, BRAND.black, 0.55), 0.8, 0.45, mix(BRAND.gray, BRAND.black, 0.8)),
    gown: cloth(mix(black, BRAND.black, 0.3), 0.6, 0.4, mix(BRAND.gray, BRAND.black, 0.75), 0.35),
    facing: cloth(mix(black, BRAND.black, 0.35), 0.3, 0.4, mix(BRAND.gray, BRAND.black, 0.6), 0.1),
    hijab: cloth(mix(black, BRAND.black, 0.5), 0.86, 0.5, mix(BRAND.gray, BRAND.black, 0.78)),
    cotton: cloth(mix(BRAND.white, BRAND.beige, 0.14), 0.88, 0.5, BRAND.white, 0.4),
    satin: new MeshPhysicalMaterial({
      color: satin,
      vertexColors: true,
      roughness: 0.3,
      sheen: 0.9,
      sheenColor: mix(satin, BRAND.white, 0.5),
      sheenRoughness: 0.3,
      envMap: reflections,
      envMapIntensity: 0.75,
      side: DoubleSide,
    }),
    zari: new MeshStandardMaterial({
      color: BRASS,
      map: textures.stitches,
      bumpMap: textures.stitches,
      bumpScale: 1.2,
      metalness: 0.85,
      roughness: 0.38,
      envMap: reflections,
      envMapIntensity: 1.1,
      side: DoubleSide,
    }),
    tassel: new MeshPhysicalMaterial({
      color: BRAND.yellow,
      roughness: 0.45,
      metalness: 0.25,
      sheen: 1,
      sheenColor: mix(BRAND.yellow, BRAND.white, 0.5),
      envMap: reflections,
      envMapIntensity: 0.8,
      side: DoubleSide,
    }),
    brass: brass(reflections, 1),
    wood: new MeshPhysicalMaterial({
      color: mix(BRAND.sand, BRAND.black, 0.42),
      roughness: 0.45,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      envMap: reflections,
      envMapIntensity: 0.6,
      side: DoubleSide,
    }),
    pearl: new MeshPhysicalMaterial({ color: BRAND.beige, roughness: 0.25, clearcoat: 1, iridescence: 0.4, envMap: reflections, envMapIntensity: 0.9 }),
    cord: cloth(mix(black, BRAND.black, 0.5), 0.6, 0.7, mix(BRAND.gray, BRAND.black, 0.65), 0.2),
  };
  const room = {
    /** Your locker and the doors: deep lacquer under a clear coat. */
    lacquer: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, envMap: reflections, envMapIntensity: 0.55 }),
    /** The other lockers in the dark, which mustn't catch as much light. */
    dimLacquer: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2, envMap: reflections, envMapIntensity: 0.18 }),
    brass: brass(reflections, 1),
    dimBrass: brass(reflections, 0.22),
    /** Walls and ceiling. */
    matte: new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, envMap: reflections, envMapIntensity: 0.08 }),
    /** A dark polished floor. */
    floor: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.25, envMap: reflections, envMapIntensity: 0.45 }),
    /** The light oak lining inside your locker. */
    lining: new MeshStandardMaterial({ vertexColors: true, map: textures.grain, roughness: 0.7, envMap: reflections, envMapIntensity: 0.25 }),
    /** Lamps and light strips, drawn at full brightness. */
    glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const dispose = () => {
    Object.values(textures).forEach((texture) => texture.dispose());
    [...Object.values(clothes), ...Object.values(room)].forEach((material) => material.dispose());
  };
  return { clothes, room, dispose };
}

function brass(reflections: Texture, strength: number) {
  return new MeshStandardMaterial({ color: BRASS, metalness: 1, roughness: 0.3, envMap: reflections, envMapIntensity: strength });
}

/**
 * Brass engraved with words and filled with dark enamel, for the name plate and the tags. Drawn by the browser, so
 * Arabic letters join correctly, at a size that stays sharp close up.
 */
export function engraving(lines: SignLine[], width: number, height: number) {
  const canvas = document.createElement('canvas');
  const scale = 1024 / Math.max(width, height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (context) {
    const [w, h] = [canvas.width, canvas.height];
    const plate = context.createLinearGradient(0, 0, w, h);
    plate.addColorStop(0, mix(BRASS, BRAND.white, 0.3));
    plate.addColorStop(0.45, BRASS);
    plate.addColorStop(1, mix(BRASS, BRAND.sand, 0.45));
    context.fillStyle = plate;
    context.fillRect(0, 0, w, h);
    // A fine engraved border just inside the edge.
    const inset = Math.min(w, h) * 0.09;
    context.strokeStyle = mix(BRASS, BRAND.black, 0.55);
    context.lineWidth = Math.max(2, h * 0.025);
    context.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.direction = 'rtl';
    const family = getComputedStyle(document.documentElement).getPropertyValue('--font-display');
    const total = lines.reduce((sum, line) => sum + line.size, 0) * 1.22;
    let y = (h * (1 - total)) / 2;
    for (const line of lines) {
      const lineHeight = line.size * 1.22 * h;
      context.font = `700 ${line.size * h}px ${family}`;
      // A bright lip below each letter, where the brass is cut, then the enamel.
      context.fillStyle = mix(BRASS, BRAND.white, 0.55);
      context.fillText(line.text, w / 2, y + lineHeight / 2 + h * 0.012, w * 0.84);
      context.fillStyle = line.color ?? mix(BRAND.turquoise, BRAND.black, 0.72);
      context.fillText(line.text, w / 2, y + lineHeight / 2, w * 0.84);
      y += lineHeight;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
