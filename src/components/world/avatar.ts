import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type Material,
  type MeshStandardMaterialParameters,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Gender } from '@/lib/types';
import { COLORS } from './kit';

/** The height the graduate is built at, from their feet to the top of the head. Facing +z, standing on y = 0. */
const BUILT_HEIGHT = 11.75;
/** Every graduate in the world is 1.8 tall, about a floor and a third of building 57. */
export const GRADUATE_SCALE = 1.8 / BUILT_HEIGHT;

export type Pose = 'neutral' | 'celebrate';

/** Smoothness of the close-up graduate at station 1. World figurines use `buildFigure` instead. */
const HERO = { turn: 64, round: 32, ring: 40, cord: 6 };

export interface Graduate3D {
  group: Group;
  /** Call once a frame with the running time in seconds. */
  update: (time: number) => void;
  /** Blends to the pose, or switches at once when `instant`. */
  setPose: (pose: Pose, instant?: boolean) => void;
  dispose: () => void;
}

/** A radius at each height, from the bottom up, turned around the y axis to make a body part. Bottom up keeps the faces outward. */
type Outline = [radius: number, y: number][];

/** The body is wider than it is deep. */
const SX = 1.1;
const SZ = 0.72;
const SHOULDER_Y = 9.2;

/** The robe from the hem to the neck: falling straight, a little narrower at the waist, with square shoulders. */
/** `diploma` is where it sits in the right forearm's frame: worked out so the standing pose holds it level, between both hands. */
const BODY: Record<Gender, { gown: Outline; shoulder: number; head: number; diploma: [number, number, number] }> = {
  ذكر: {
    gown: [[1.3, 0.3], [1.27, 1.4], [1.2, 3], [1.1, 4.6], [1.05, 5.9], [1.08, 6.9], [1.16, 7.9], [1.24, 8.8], [1.22, 9.35], [1.02, 9.7], [0.62, 9.92], [0.34, 10]],
    shoulder: 1.3,
    head: 10.95,
    diploma: [0.46, -2.19, 0.07],
  },
  أنثى: {
    gown: [[1.42, 0.3], [1.36, 1.4], [1.24, 3], [1.08, 4.6], [0.97, 5.9], [0.99, 6.9], [1.05, 7.9], [1.1, 8.8], [1.08, 9.3], [0.9, 9.65], [0.55, 9.88], [0.3, 9.96]],
    shoulder: 1.15,
    head: 10.9,
    diploma: [0.33, -2.11, 0.06],
  },
};
const STOLE_BOTTOM = 4.2;
const FOLDS = 14;
const FOLD_DEPTH = 0.03;
const FOLD_TOP = 6;
/** The KFUPM crest on the wearer's left chest. */
const CREST_Y = 8;
const CREST_SIZE = 0.72;

/** Shared colours come from the world's palette (see docs/COLORS.md); the rest are details only a close-up shows. */
const COLOR = {
  skin: COLORS.skin,
  nose: '#cf9c7c',
  thobe: '#f6f4ee',
  gown: COLORS.gown,
  hijab: '#18181b',
  gold: COLORS.gold,
  hair: '#1e1612',
  eye: '#efe9df',
  iris: '#2b1a12',
  lips: { ذكر: '#a5605a', أنثى: '#b05a60' },
  shoe: '#111114',
  paper: '#fbf7ea',
};

function radiusAt(outline: Outline, y: number) {
  for (let i = 1; i < outline.length; i++) {
    const [r0, y0] = outline[i - 1];
    const [r1, y1] = outline[i];
    if (y <= y1 || i === outline.length - 1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return outline[0][0];
}

function slice(outline: Outline, from: number, to: number): Outline {
  return [[radiusAt(outline, from), from], ...outline.filter(([, y]) => y > from && y < to), [radiusAt(outline, to), to]];
}

/** How far round the body, in radians, a strip of the given width reaches at this angle and radius. */
const angleFor = (width: number, radius: number, angle: number) =>
  width / Math.hypot(radius * SX * Math.cos(angle), radius * SZ * Math.sin(angle));

function canvas2d(size: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) draw(context);
  return new CanvasTexture(canvas);
}

/**
 * The KFUPM symbol, traced from the brand guidelines (v1.2, page 30) into a 100 × 100 box: the rounded octagon and the
 * sixteen panels of the tower. It is not to be redrawn or recoloured (page 32).
 */
const SYMBOL = {
  octagon:
    'M95.74 25.00L74.97 4.26C72.24 1.53 68.54 0.00 64.68 0.00L35.31 0.00C31.46 0.00 27.76 1.53 25.03 4.26L4.26 25.00C1.53 27.72 0.00 31.42 0.00 35.27L0.00 64.61C0.00 68.46 1.53 72.16 4.26 74.88L25.03 95.62C27.76 98.35 31.46 99.88 35.31 99.88L64.68 99.88C68.54 99.88 72.24 98.35 74.97 95.62L95.74 74.88C98.47 72.16 100.00 68.46 100.00 64.61L100.00 35.27C100.00 31.42 98.47 27.72 95.74 25.00Z',
  tower:
    'M69.50 47.84L64.30 45.02L67.07 25.00L73.73 29.09L69.50 47.84ZM66.73 65.75L62.51 64.31L63.93 48.35L68.91 50.84L66.73 65.75ZM65.10 81.73L61.59 81.25L62.30 67.45L66.38 68.58L65.10 81.73ZM64.90 95.43L61.36 95.43L61.50 84.11L64.96 84.38L64.90 95.43ZM52.05 42.64L52.31 21.66L63.31 23.45L60.80 43.93L52.05 42.64ZM59.28 63.69L51.81 63.05L52.00 46.54L60.47 47.29L59.28 63.69ZM58.61 81.01L51.59 80.62L51.76 66.36L59.11 66.89L58.61 81.01ZM51.52 95.43L51.57 83.69L58.57 83.96L58.65 95.43L51.52 95.43ZM41.34 95.43L41.43 83.96L48.43 83.69L48.47 95.43L41.34 95.43ZM48.24 66.36L48.40 80.62L41.39 81.01L40.89 66.89L48.24 66.36ZM39.53 47.29L47.99 46.54L48.19 63.05L40.71 63.69L39.53 47.29ZM36.68 23.45L47.69 21.66L47.95 42.64L39.20 43.93L36.68 23.45ZM35.10 95.43L35.04 84.38L38.50 84.11L38.64 95.43L35.10 95.43ZM33.62 68.58L37.70 67.45L38.40 81.25L34.90 81.73L33.62 68.58ZM31.09 50.84L36.07 48.35L37.49 64.31L33.27 65.75L31.09 50.84ZM26.27 29.09L32.92 25.00L35.70 45.02L30.50 47.84L26.27 29.09Z',
};

/**
 * The symbol in its negative version, which the guidelines give for dark backgrounds such as the gown: a white octagon
 * with the tower cut out of it, so the gown shows through the panels.
 */
function drawCrest() {
  const margin = 4;
  const size = 256;
  const texture = canvas2d(size, (context) => {
    context.translate(margin, margin);
    context.scale((size - margin * 2) / 100, (size - margin * 2) / 100);
    context.fillStyle = COLORS.white;
    context.fill(new Path2D(SYMBOL.octagon));
    context.globalCompositeOperation = 'destination-out';
    context.fill(new Path2D(SYMBOL.tower));
  });
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A soft dark blot for the shadow under the feet, in KFUPM Turquoise deepened with black (--deep in globals.css). */
const drawShadow = () =>
  canvas2d(128, (context) => {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(10, 57, 61, 0.55)');
    gradient.addColorStop(0.55, 'rgba(10, 57, 61, 0.25)');
    gradient.addColorStop(1, 'rgba(10, 57, 61, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  });

/** Ripples the cloth into folds below the waist. Every layer gets the same folds, so they never poke through each other. */
function fold(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const depth = FOLD_DEPTH * Math.min(1, Math.max(0, (FOLD_TOP - y) / FOLD_TOP));
    const swell = 1 + depth * Math.sin(FOLDS * Math.atan2(x, z));
    position.setXYZ(i, x * swell, y, z * swell);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Squashes a head scarf from round at the head to the flatter shape of the shoulders it falls onto. */
function taper(geometry: BufferGeometry, top: number, bottom: number, [x0, z0]: number[], [x1, z1]: number[]) {
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.max(0, (top - position.getY(i)) / (top - bottom)));
    position.setX(i, position.getX(i) * (x0 + (x1 - x0) * t));
    position.setZ(i, position.getZ(i) * (z0 + (z1 - z0) * t));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Where each arm points, as rotations of the upper arm and forearm. Side -1 is the wearer's right, which holds the diploma. */
interface ArmPose {
  upper: [x: number, z: number];
  fore: [x: number, z: number];
}
const POSES: Record<Pose, (side: number) => ArmPose> = {
  // Standing straight, the diploma held across the front in both hands.
  neutral: (side) => ({ upper: [-0.05, side * 0.1], fore: [-0.72, -side * 0.6] }),
  // The diploma raised high in the right hand, the left hand lifted to the crowd.
  celebrate: (side) => (side < 0 ? { upper: [-0.12, side * 2.75], fore: [0, side * 0.2] } : { upper: [0, side * 0.62], fore: [0, side * 1.85] }),
};

interface Options {
  gender: Gender;
  stole: string;
}

/**
 * The close-up graduate at station 1 in the dress the station data describes.
 * Men: white thobe, white ghutra with black agal, black bisht with gold trim. Women: black gown, black hijab and cap.
 * Both wear a stole in their college's satin, hold their diploma and wear the KFUPM crest.
 */
export function buildGraduate({ gender, stole }: Options): Graduate3D {
  const male = gender === 'ذكر';
  const { gown: GOWN, shoulder: shoulderX, head: headY, diploma: held } = BODY[gender];
  const neckline = GOWN[GOWN.length - 1][1];
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const crest = drawCrest();
  const blot = drawShadow();

  const paint = (color: string, extra: MeshStandardMaterialParameters = {}) => {
    const material = new MeshStandardMaterial({ color, roughness: 0.8, ...extra });
    materials.push(material);
    return material;
  };
  const mesh = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
    geometries.push(geometry);
    const part = new Mesh(geometry, material);
    part.castShadow = true;
    part.position.set(x, y, z);
    return part;
  };
  const sphere = (radius: number, ...range: number[]) =>
    new SphereGeometry(radius, HERO.round, Math.round(HERO.round * 0.7), ...range);
  const tube = (top: number, bottom: number, height: number, open = false) =>
    new CylinderGeometry(top, bottom, height, HERO.round, 1, open);
  /** Turns an outline round the body. The full turn starts at the back, so its seam is out of sight. */
  const turned = (outline: Outline, grow: number, phiStart = Math.PI, phiLength = Math.PI * 2, folds = true) => {
    const geometry = new LatheGeometry(
      outline.map(([r, y]) => new Vector2(r + grow, y)),
      Math.max(3, Math.round((HERO.turn * phiLength) / (Math.PI * 2))),
      phiStart,
      phiLength,
    );
    return (folds ? fold(geometry) : geometry).scale(SX, 1, SZ);
  };

  const m = {
    skin: paint(COLOR.skin, { roughness: 0.62 }),
    nose: paint(COLOR.nose, { roughness: 0.62 }),
    thobe: paint(COLOR.thobe, { roughness: 0.85 }),
    gown: paint(COLOR.gown, { roughness: 0.55, side: DoubleSide }),
    hijab: paint(COLOR.hijab, { roughness: 0.85, side: DoubleSide }),
    gold: paint(COLOR.gold, { roughness: 0.32, metalness: 0.5, side: DoubleSide }),
    stole: paint(stole, { roughness: 0.38, metalness: 0.05, side: DoubleSide }),
    hair: paint(COLOR.hair, { roughness: 0.9 }),
    eye: paint(COLOR.eye, { roughness: 0.3 }),
    iris: paint(COLOR.iris, { roughness: 0.2 }),
    lips: paint(COLOR.lips[gender], { roughness: 0.5 }),
    shoe: paint(COLOR.shoe, { roughness: 0.3 }),
    paper: paint(COLOR.paper, { roughness: 0.7 }),
  };

  const group = new Group();
  const body = new Group();
  group.add(body);

  // A soft shadow grounds them where they stand.
  const shadowMaterial = new MeshBasicMaterial({ map: blot, transparent: true, depthWrite: false, fog: false });
  materials.push(shadowMaterial);
  const shadow = mesh(new CircleGeometry(1.9, 32), shadowMaterial, 0, 0.01, 0.1);
  shadow.castShadow = false;
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.1, 0.8, 1);
  group.add(shadow);

  // Shoe tips under the hem.
  for (const side of [-1, 1]) {
    const shoe = mesh(sphere(0.3), m.shoe, side * 0.42, 0.13, 0.82);
    shoe.scale.set(0.9, 0.5, 1.4);
    body.add(shoe);
  }

  // The robe. Men wear the bisht open over the thobe, edged in gold down the front and at the cuffs.
  const gap = 0.3;
  if (male) {
    body.add(mesh(turned(GOWN, -0.02), m.thobe));
    const bisht = slice(GOWN, 0.9, neckline);
    body.add(mesh(turned(bisht, 0.07, gap, Math.PI * 2 - gap * 2), m.gown));
    for (const start of [gap - 0.02, Math.PI * 2 - gap - 0.06]) body.add(mesh(turned(bisht, 0.09, start, 0.08), m.gold));
    body.add(mesh(tube(0.34, 0.37, 0.26), m.thobe, 0, neckline + 0.06, 0.02));
  } else {
    body.add(mesh(turned(GOWN, 0), m.gown));
  }

  // The stole: two bands down the front in the college satin, joined round the back of the neck, with gold ends.
  const inner = male ? 0.2 : 0.1;
  const width = 0.3;
  const grow = male ? 0.12 : 0.04;
  // On women the bands stop under the hijab, which falls over the shoulders.
  const front = slice(GOWN, STOLE_BOTTOM, male ? neckline : headY - 1.9);
  const ends = slice(GOWN, STOLE_BOTTOM - 0.02, STOLE_BOTTOM + 0.28);
  for (const start of [inner, Math.PI * 2 - inner - width]) {
    body.add(mesh(turned(front, grow, start, width), m.stole));
    body.add(mesh(turned(ends, grow + 0.012, start, width), m.gold));
  }
  // Behind the neck it shows on the bisht; the hijab covers it.
  if (male) body.add(mesh(turned(slice(GOWN, 9.5, neckline), grow, inner + width, Math.PI * 2 - (inner + width) * 2), m.stole));

  // The KFUPM crest on the wearer's left chest, curved to lie on the robe beside the stole.
  const crestMaterial = paint('#ffffff', { map: crest, alphaTest: 0.5, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
  const crestRadius = radiusAt(GOWN, CREST_Y) + (male ? 0.09 : 0.012);
  const crestStart = inner + width + 0.06;
  const crestAngle = angleFor(CREST_SIZE, crestRadius, crestStart + 0.3);
  const crestOutline: Outline = [-0.5, -0.25, 0, 0.25, 0.5].map((t) => {
    const y = CREST_Y + t * CREST_SIZE;
    return [radiusAt(GOWN, y), y];
  });
  body.add(mesh(turned(crestOutline, crestRadius - radiusAt(GOWN, CREST_Y), crestStart, crestAngle, false), crestMaterial));

  // Arms in wide black sleeves, bent at the elbow.
  const arms: { upper: Group; fore: Group; side: number }[] = [];
  for (const side of [-1, 1]) {
    const upper = new Group();
    upper.position.set(side * shoulderX, SHOULDER_Y, 0);
    const shoulder = mesh(sphere(0.43), m.gown);
    shoulder.scale.set(1, 0.9, 0.92);
    upper.add(shoulder);
    upper.add(mesh(tube(0.41, 0.45, 2, true), m.gown, 0, -1, 0));
    upper.add(mesh(sphere(0.45), m.gown, 0, -2, 0));
    const fore = new Group();
    fore.position.y = -2;
    const cuff = male ? 0.6 : 0.56;
    fore.add(mesh(tube(0.45, cuff, 1.6, true), m.gown, 0, -0.8, 0));
    if (male) {
      fore.add(mesh(new TorusGeometry(cuff, 0.035, HERO.cord, HERO.ring).rotateX(Math.PI / 2), m.gold, 0, -1.6, 0));
      fore.add(mesh(tube(0.22, 0.24, 0.32), m.thobe, 0, -1.58, 0));
    }
    const hand = mesh(sphere(0.23), m.skin, 0, -1.88, 0);
    hand.scale.set(0.82, 1.15, 0.7);
    fore.add(hand);
    upper.add(fore);
    body.add(upper);
    arms.push({ upper, fore, side });
  }

  // The diploma: a rolled certificate tied with a gold ribbon, in the right hand.
  const diploma = new Group();
  diploma.add(mesh(tube(0.13, 0.13, 1.7), m.paper), mesh(tube(0.145, 0.145, 0.2), m.gold));
  diploma.position.set(...held);
  diploma.rotation.set(0.677, -0.399, 1.215);
  arms[0].fore.add(diploma);

  // The head: face, then the ghutra and agal, or the hijab and cap.
  const head = new Group();
  head.position.set(0, headY, 0.02);
  body.add(head);
  const face = male ? { r: 0.62, s: [0.86, 1.18, 0.95], z: 0 } : { r: 0.6, s: [0.84, 1.16, 0.93], z: 0.02 };
  const onFace = (x: number, y: number) =>
    face.z + face.r * face.s[2] * Math.sqrt(Math.max(0, 1 - (x / (face.r * face.s[0])) ** 2 - (y / (face.r * face.s[1])) ** 2));
  const skull = mesh(sphere(face.r), m.skin, 0, 0, face.z);
  skull.scale.set(face.s[0], face.s[1], face.s[2]);
  head.add(skull);

  if (male) {
    head.add(mesh(tube(0.27, 0.3, 0.7), m.skin, 0, -0.85, -0.04));
    // The ghutra: a crown over the forehead, falling past the cheeks onto the shoulders.
    const crown = mesh(sphere(0.68, 0, Math.PI * 2, 0, Math.PI * 0.37), m.thobe, 0, 0.05, -0.03);
    crown.scale.set(0.9, 1.1, 0.98);
    head.add(crown);
    const drape: Outline = [[1.52, -2.4], [1.5, -1.75], [1.35, -1.45], [1.05, -1.15], [0.8, -0.8], [0.7, -0.4], [0.66, 0], [0.63, 0.32]];
    const ghutra = new LatheGeometry(
      drape.map(([r, y]) => new Vector2(r, y)),
      Math.round(HERO.turn * 0.66),
      1.05,
      Math.PI * 2 - 2.1,
    );
    head.add(mesh(taper(ghutra, 0, -1.75, [0.9, 0.98], [0.97, 0.66]), m.thobe, 0, 0, -0.03));
    // The agal: two black cords round the crown.
    for (const [y, radius] of [[0.44, 0.6], [0.55, 0.53]]) {
      const ring = mesh(new TorusGeometry(radius, 0.055, HERO.cord, Math.round(HERO.ring * 1.5)).rotateX(Math.PI / 2), m.gown, 0, y, -0.03);
      ring.scale.set(0.88, 1, 0.97);
      head.add(ring);
    }
  } else {
    // The hijab: a hood with an oval opening for the face, wrapped under the chin and falling over the shoulders.
    const hood = new Group();
    hood.position.set(0, 0.04, -0.1);
    hood.scale.set(0.9, 1.12, 0.98);
    const opening = 0.62;
    const front = Math.PI / 2 - opening;
    hood.add(
      mesh(sphere(0.7, Math.PI / 2 + opening, Math.PI * 2 - opening * 2, 0, Math.PI), m.hijab),
      mesh(sphere(0.7, front, opening * 2, 0, Math.PI * 0.36), m.hijab),
      mesh(sphere(0.7, front, opening * 2, Math.PI * 0.78, Math.PI * 0.22), m.hijab),
    );
    head.add(hood);
    const drape: Outline = [[1.28, -2], [1.22, -1.62], [1, -1.35], [0.7, -1.1], [0.53, -0.8], [0.5, -0.55]];
    const scarf = new LatheGeometry(drape.map(([r, y]) => new Vector2(r, y)), HERO.turn, Math.PI, Math.PI * 2);
    head.add(mesh(taper(scarf, -0.55, -2, [0.9, 0.98], [0.98, 0.72]), m.hijab, 0, 0, -0.06));
    // The cap: a black mortarboard with a gold button and tassel.
    const cap = new Group();
    cap.position.set(0, 0.74, -0.06);
    cap.rotation.x = -0.1;
    cap.add(mesh(tube(0.6, 0.64, 0.3), m.gown));
    const board = mesh(new BoxGeometry(1.75, 0.05, 1.75), m.gown, 0, 0.17, 0);
    board.rotation.y = Math.PI / 4;
    cap.add(board);
    cap.add(mesh(tube(0.07, 0.07, 0.05), m.gold, 0, 0.21, 0));
    cap.add(mesh(new BoxGeometry(1.2, 0.03, 0.03), m.gold, 0.6, 0.21, 0));
    cap.add(mesh(tube(0.03, 0.03, 0.55), m.gold, 1.2, -0.06, 0));
    cap.add(mesh(tube(0.035, 0.09, 0.3), m.gold, 1.2, -0.45, 0));
    head.add(cap);
  }

  // The face: almond eyes that blink, brows, nose and a closed smile.
  const eyes: Group[] = [];
  const eyeX = male ? 0.2 : 0.19;
  const eyeY = 0.08;
  for (const side of [-1, 1]) {
    const eye = new Group();
    eye.position.set(side * eyeX, eyeY, onFace(side * eyeX, eyeY) - 0.03);
    const white = mesh(sphere(0.07), m.eye);
    white.scale.set(1.35, 0.6, 0.45);
    const lid = mesh(sphere(0.075), m.hair, 0, 0.028, 0.004);
    lid.scale.set(1.42, male ? 0.22 : 0.3, 0.42);
    eye.add(white, mesh(sphere(0.04), m.iris, 0, -0.004, 0.022), lid);
    const brow = mesh(new BoxGeometry(0.22, male ? 0.05 : 0.032, 0.04), m.hair, side * eyeX, 0.25, onFace(side * eyeX, 0.25) + 0.004);
    brow.rotation.z = -side * (male ? 0.06 : 0.14);
    head.add(brow);
    head.add(eye);
    eyes.push(eye);
  }
  const smile = new Group();
  const nose = mesh(sphere(0.08), m.nose, 0, -0.08, onFace(0, -0.08) - 0.015);
  nose.scale.set(0.75, 1.45, 0.95);
  head.add(nose);
  const lips = mesh(new TorusGeometry(0.1, 0.022, 6, 20, Math.PI), m.lips);
  lips.rotation.z = Math.PI;
  lips.scale.y = 0.55;
  smile.add(lips);
  smile.position.set(0, -0.32, onFace(0, -0.32) - 0.01);
  head.add(smile);

  // Poses: 0 stands tall holding the diploma and breathes; 1 raises it high and waves.
  let target = 0;
  let k = 0;
  let last: number | null = null;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  const update = (time: number) => {
    const dt = last === null ? 0 : Math.min(0.25, Math.max(0, time - last));
    last = time;
    k += (target - k) * Math.min(1, dt * 4);
    body.rotation.y = Math.sin(time * 0.6) * 0.05 * (1 - k);
    body.scale.y = 1 + Math.sin(time * 1.6) * 0.004;
    head.rotation.x = lerp(0.02, -0.1, k);
    head.rotation.z = Math.sin(time * 0.8) * 0.025 * (1 - k) + 0.04 * k;
    for (const { upper, fore, side } of arms) {
      const from = POSES.neutral(side);
      const to = POSES.celebrate(side);
      const sway = side < 0 ? Math.sin(time * 2.6) * 0.05 : 0;
      const wave = side > 0 ? Math.sin(time * 5) * 0.18 : 0;
      upper.rotation.x = lerp(from.upper[0], to.upper[0], k);
      upper.rotation.z = lerp(from.upper[1], to.upper[1] + sway, k);
      fore.rotation.x = lerp(from.fore[0], to.fore[0], k);
      fore.rotation.z = lerp(from.fore[1], to.fore[1] + wave, k);
    }
    const blink = time % 4.2 > 4.08 ? 0.12 : 1;
    for (const eye of eyes) eye.scale.y = blink;
    smile.scale.x = lerp(1, 1.3, k);
  };

  update(0);
  return {
    group,
    update,
    setPose: (pose, instant = false) => {
      target = pose === 'celebrate' ? 1 : 0;
      if (instant) k = target;
    },
    dispose: () => {
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      crest.dispose();
      blot.dispose();
    },
  };
}

/** Paints a solid vertex colour onto a non-indexed geometry, stripping UVs so every part can merge into one draw call. */
function coloredPart(geometry: BufferGeometry, hex: string) {
  const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  part.deleteAttribute('uv');
  const { r, g, b } = new Color(hex);
  const colors = new Float32Array(part.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  part.setAttribute('color', new BufferAttribute(colors, 3));
  return part;
}

interface BandOptions {
  /** Azimuth angles in radians (0 is +z front, growing towards +x). */
  angles: number[];
  /** Bottom-to-top `[radius, y]` profile. */
  profile: Outline;
  /** Optional per-ring `[sx, sz]` ellipse scale; defaults to `[SX, SZ]`. */
  scaleAt?: (ringIndex: number) => [number, number];
  /** Closes the last angle back to `angles[0] + 2π` when true; otherwise spans `angles[0]..angles[last]`. */
  closed?: boolean;
  /** Face colour for `(stripIndex, ringIndex)`. */
  colorAt: (strip: number, ring: number) => string;
  offset?: [number, number, number];
}

/**
 * Turns a low-poly elliptical band with smooth radial normals and crisp per-quad vertex colours.
 * Painting the thobe, bisht trim and stole onto one robe keeps each world figurine under 300 triangles.
 */
function turnedBand({ angles, profile, scaleAt, closed = true, colorAt, offset = [0, 0, 0] }: BandOptions) {
  const strips = closed ? angles.length : angles.length - 1;
  const rings = profile.length - 1;
  const vertices = strips * rings * 6;
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 3);
  const [ox, oy, oz] = offset;
  const colorCache = new Map<string, Color>();
  const swatch = (hex: string) => {
    let c = colorCache.get(hex);
    if (!c) colorCache.set(hex, (c = new Color(hex)));
    return c;
  };

  const pointAndNormal = (a: number, j: number) => {
    const [r, y] = profile[j];
    const [sx, sz] = scaleAt ? scaleAt(j) : [SX, SZ];
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const j0 = Math.max(0, j - 1);
    const j1 = Math.min(profile.length - 1, j + 1);
    const dr = profile[j1][0] - profile[j0][0];
    const dy = profile[j1][1] - profile[j0][1] || 1;
    let nx = r * sz * dy * sa;
    let ny = -r * dr * sx * sz;
    let nz = r * sx * dy * ca;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    return [ox + r * sx * sa, oy + y, oz + r * sz * ca, nx, ny, nz] as const;
  };

  let cursor = 0;
  const push = (p: readonly [number, number, number, number, number, number], c: Color) => {
    positions[cursor] = p[0];
    positions[cursor + 1] = p[1];
    positions[cursor + 2] = p[2];
    normals[cursor] = p[3];
    normals[cursor + 1] = p[4];
    normals[cursor + 2] = p[5];
    colors[cursor] = c.r;
    colors[cursor + 1] = c.g;
    colors[cursor + 2] = c.b;
    cursor += 3;
  };

  for (let i = 0; i < strips; i++) {
    const a0 = angles[i];
    const a1 = i === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[i + 1];
    for (let j = 0; j < rings; j++) {
      const c = swatch(colorAt(i, j));
      const p00 = pointAndNormal(a0, j);
      const p10 = pointAndNormal(a1, j);
      const p11 = pointAndNormal(a1, j + 1);
      const p01 = pointAndNormal(a0, j + 1);
      push(p00, c);
      push(p10, c);
      push(p11, c);
      push(p00, c);
      push(p11, c);
      push(p01, c);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

const MEN_ANGLES = [-0.22, 0.22, 0.31, 0.58, 1.25, 2.2, Math.PI * 2 - 2.2, Math.PI * 2 - 1.25, Math.PI * 2 - 0.58, Math.PI * 2 - 0.31];
const MEN_ROBE: Outline = [[1.32, 0], [1.14, 4.2], [1.1, 4.9], [1.26, 9.3], [0.38, 10]];

const WOMEN_ANGLES = [-0.14, 0.14, 0.44, 1.25, 2.2, Math.PI * 2 - 2.2, Math.PI * 2 - 1.25, Math.PI * 2 - 0.44];
const WOMEN_ROBE: Outline = [[1.42, 0], [1.12, 4.2], [1.02, 4.9], [1.12, 9.2], [0.34, 9.95]];

const AGAL_ANGLES = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2);
const AGAL_PROFILE: Outline = [[0.54, -0.09], [0.63, 0], [0.54, 0.09]];

/** Low-poly world figurine (≤ 300 triangles): one painted robe, two sleeves, head and headdress. Facing +z, 1.8 tall. */
function buildFigure(gender: Gender, satin: string, diploma: boolean) {
  const male = gender === 'ذكر';
  const { shoulder: shoulderX, head: headY } = BODY[gender];
  const parts: BufferGeometry[] = [];

  // One turned robe with thobe, bisht trim and college stole painted directly onto its faces.
  if (male) {
    parts.push(
      turnedBand({
        angles: MEN_ANGLES,
        profile: MEN_ROBE,
        colorAt: (strip, ring) => {
          if (strip === 0) return COLOR.thobe;
          if (strip === 1 || strip === 9) return COLOR.gold;
          if (strip === 2 || strip === 8) {
            if (ring === 1) return COLOR.gold;
            if (ring >= 2) return satin;
          }
          return COLOR.gown;
        },
      }),
    );
  } else {
    parts.push(
      turnedBand({
        angles: WOMEN_ANGLES,
        profile: WOMEN_ROBE,
        colorAt: (strip, ring) => {
          if (strip === 1 || strip === 7) {
            if (ring === 1) return COLOR.gold;
            if (ring === 2) return satin;
            if (ring === 3) return COLOR.hijab;
          }
          return ring === 3 ? COLOR.hijab : COLOR.gown;
        },
      }),
    );
  }

  // Two simple tapered sleeves hanging at the sides.
  for (const side of [-1, 1]) {
    const sleeve = new CylinderGeometry(0.4, male ? 0.56 : 0.52, 3.3, 5, 1, false);
    sleeve.rotateZ(side * 0.14).rotateX(-0.18).translate(side * (shoulderX - 0.02), 7.55, 0.18);
    parts.push(coloredPart(sleeve, COLOR.gown));
  }

  // Head.
  const head = new SphereGeometry(male ? 0.61 : 0.58, 8, 4);
  if (male) {
    head.scale(0.86, 1.16, 0.95).translate(0, headY, 0.02);
    parts.push(coloredPart(head, COLOR.skin));
    const neck = new CylinderGeometry(0.27, 0.31, 0.72, 5, 1, true);
    neck.translate(0, headY - 0.85, -0.02);
    parts.push(coloredPart(neck, COLOR.skin));

    // Ghutra crown and back/side drape, topped with one black band for the agal.
    const crown = new SphereGeometry(0.68, 8, 2, 0, Math.PI * 2, 0, Math.PI * 0.42);
    crown.scale(0.9, 1.1, 0.98).translate(0, headY + 0.05, -0.03);
    parts.push(coloredPart(crown, COLOR.thobe));

    const drapeAngles = [0.95, 1.55, 2.35, Math.PI * 2 - 2.35, Math.PI * 2 - 1.55, Math.PI * 2 - 0.95];
    const drapeProfile: Outline = [[1.48, -1.85], [1.18, -1.15], [0.74, -0.4], [0.65, 0.34]];
    parts.push(
      turnedBand({
        angles: drapeAngles,
        profile: drapeProfile,
        closed: false,
        scaleAt: (j) => {
          const t = 1 - j / (drapeProfile.length - 1);
          return [0.9 + 0.07 * t, 0.98 - 0.32 * t];
        },
        colorAt: () => COLOR.thobe,
        offset: [0, headY, -0.03],
      }),
    );

    parts.push(
      turnedBand({
        angles: AGAL_ANGLES,
        profile: AGAL_PROFILE,
        scaleAt: () => [0.88, 0.97],
        colorAt: () => COLOR.gown,
        offset: [0, headY + 0.49, -0.03],
      }),
    );
  } else {
    head.scale(0.84, 1.15, 0.93).translate(0, headY, 0.06);
    parts.push(coloredPart(head, COLOR.skin));

    // Hijab hood framing the face, plus a shoulder drape covering the neck.
    const hood = new SphereGeometry(0.69, 8, 4);
    hood.scale(0.9, 1.12, 0.98).translate(0, headY + 0.06, -0.1);
    parts.push(coloredPart(hood, COLOR.hijab));

    const scarfAngles = Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2);
    const scarfProfile: Outline = [[1.28, -1.85], [0.95, -1.2], [0.54, -0.45]];
    parts.push(
      turnedBand({
        angles: scarfAngles,
        profile: scarfProfile,
        scaleAt: (j) => {
          const t = 1 - j / (scarfProfile.length - 1);
          return [0.9 + 0.08 * t, 0.98 - 0.26 * t];
        },
        colorAt: () => COLOR.hijab,
        offset: [0, headY, -0.06],
      }),
    );

    // Mortarboard cap with gold tassel.
    const skullcap = new CylinderGeometry(0.58, 0.62, 0.3, 6, 1, true);
    skullcap.rotateX(-0.1).translate(0, headY + 0.74, -0.06);
    parts.push(coloredPart(skullcap, COLOR.gown));

    const board = new BoxGeometry(1.75, 0.07, 1.75);
    board.rotateY(Math.PI / 4).rotateX(-0.1).translate(0, headY + 0.91, -0.08);
    parts.push(coloredPart(board, COLOR.gown));

    const cord = new BoxGeometry(1.15, 0.05, 0.05);
    cord.translate(0.58, 0.21, 0).rotateX(-0.1).translate(0, headY + 0.74, -0.06);
    parts.push(coloredPart(cord, COLOR.gold));

    const tassel = new BoxGeometry(0.11, 0.72, 0.11);
    tassel.translate(1.16, -0.14, 0).rotateX(-0.1).translate(0, headY + 0.74, -0.06);
    parts.push(coloredPart(tassel, COLOR.gold));
  }

  if (diploma) {
    const roll = new CylinderGeometry(0.14, 0.14, 1.6, 5, 1, false);
    roll.rotateZ(1.15).translate(0.45, 5.75, 0.85);
    parts.push(coloredPart(roll, COLOR.paper));
  }

  const geometry = mergeGeometries(parts).scale(GRADUATE_SCALE, GRADUATE_SCALE, GRADUATE_SCALE);
  parts.forEach((part) => part.dispose());
  return geometry;
}

const figures = new Map<string, BufferGeometry>();
/** A graduate for the world, dressed as at station 1. Facing +z, 1.8 tall, one draw call. */
export function graduateModel(gender: Gender, satin = COLORS.gold, diploma = false) {
  const key = `${gender} ${satin} ${diploma}`;
  let geometry = figures.get(key);
  if (!geometry) figures.set(key, (geometry = buildFigure(gender, satin, diploma)));
  return geometry;
}
