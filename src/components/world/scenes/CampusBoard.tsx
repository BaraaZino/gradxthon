import { Billboard } from '@react-three/drei';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import board from '@/data/board.json';
import transport from '@/data/transport.json';
import { stations } from '@/lib/data';
import type { JourneyMotion } from '@/lib/motion';
import type { Gender } from '@/lib/types';
import { COLORS } from '../kit';
import { BOARD, boardGroups, fromBoardMetres, onBoard, PLACES, type Point } from '../layout';

/** Men's places in blue and women's in pink. Every marker also carries an icon, so colour is never the only cue. */
const GROUP_COLORS: Record<Gender, string> = { ذكر: '#2f7de1', أنثى: '#e0457b' };
/** Marked areas are tinted, not painted over, so the map underneath stays readable. */
const FILL_OPACITY = 0.26;
const TOP = BOARD.height;
const TEXTURE_SIZE = 2048;
/** Map pixels over which the map's edge fades into the ground around it. */
const EDGE_FADE = 220;
/** Road widths on the map in metres, by class, as in board.json. */
const ROAD_WIDTHS = [16, 14, 12, 11, 10, 8, 7, 5, 4];
const MISSING_ROAD_WIDTH = 8;
/** Bus lines are narrower than the roads they run on, so they never spill over the road's edge. In units. */
const LINE_WIDTH = 0.17;
const WALK_WIDTH = 0.12;
const STADIUM = { lat: 26.30762, lon: 50.15167 };

const parkingStop = stations.findIndex(({ id }) => id === 'parking') + 1;
const busesStop = stations.findIndex(({ id }) => id === 'buses') + 1;

const pairs = (flat: number[]): Point[] => {
  const points: Point[] = [];
  for (let i = 0; i < flat.length; i += 2) points.push(fromBoardMetres(flat[i], flat[i + 1]));
  return points;
};
function insidePolygon([x, z]: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const fontFamily = () => getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'sans-serif';

/**
 * The campus drawn flat, like a printed map: lawns, roads, buildings with their numbers. North is up.
 * It has no background and its edges fade out, so the campus looks drawn on the ground of the world.
 */
function drawMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE_SIZE;
  const context = canvas.getContext('2d')!;
  const perMetre = TEXTURE_SIZE / (2 * board.half);
  const at = (x: number, z: number): [number, number] => [(x + board.half) * perMetre, (z + board.half) * perMetre];
  const trace = (flat: number[], close: boolean) => {
    context.beginPath();
    for (let i = 0; i < flat.length; i += 2) context[i ? 'lineTo' : 'moveTo'](...at(flat[i], flat[i + 1]));
    if (close) context.closePath();
  };

  // No background: the roads and buildings are drawn straight onto the world's ground.
  context.fillStyle = '#d6ebd9';
  for (const green of board.greens) {
    trace(green, true);
    context.fill();
  }
  context.lineCap = context.lineJoin = 'round';
  for (const [edge, extra] of [['#b9acdf', 3], ['#fbfaff', 0]] as const) {
    context.strokeStyle = edge;
    for (const [kind, ...line] of board.roads) {
      context.lineWidth = ROAD_WIDTHS[kind] * perMetre + extra;
      trace(line, false);
      context.stroke();
    }
    // Roads the buses use on the official map that the map data lacks.
    context.lineWidth = MISSING_ROAD_WIDTH * perMetre + extra;
    for (const line of board.missingRoads) {
      trace(line, false);
      context.stroke();
    }
  }
  // Car parks: a flat grey-lilac with a soft edge, under the buildings.
  context.fillStyle = '#ddd6ef';
  context.strokeStyle = '#b4a8d8';
  context.lineWidth = 1.5;
  for (const parking of board.parkings) {
    trace(parking, true);
    context.fill();
    context.stroke();
  }
  context.fillStyle = '#ebe6f8';
  context.strokeStyle = '#a99cd2';
  context.lineWidth = 1.5;
  for (const [, ...outline] of board.buildings) {
    trace(outline, true);
    context.fill();
    context.stroke();
  }
  context.fillStyle = '#4a4466';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `700 19px ${fontFamily()}`;
  for (const [number, ...outline] of board.buildings) {
    if (!number) continue;
    let [x, z] = [0, 0];
    for (let i = 0; i < outline.length; i += 2) [x, z] = [x + outline[i], z + outline[i + 1]];
    context.fillText(String(number), ...at((x * 2) / outline.length, (z * 2) / outline.length));
  }
  context.font = `400 18px ${fontFamily()}`;
  context.fillText(`Map data ${board.attribution}`, TEXTURE_SIZE / 2, TEXTURE_SIZE - EDGE_FADE * 0.75);

  // Fade the edges: full inside, nothing at the border, with rounded corners.
  const image = context.getImageData(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  const inner = EDGE_FADE * 1.2;
  for (let y = 0; y < TEXTURE_SIZE; y++) {
    const dy = Math.max(0, inner - y, y - (TEXTURE_SIZE - 1 - inner));
    for (let x = 0; x < TEXTURE_SIZE; x++) {
      const dx = Math.max(0, inner - x, x - (TEXTURE_SIZE - 1 - inner));
      if (!dx && !dy) continue;
      const fade = Math.min(1, Math.hypot(dx, dy) / EDGE_FADE);
      image.data[(y * TEXTURE_SIZE + x) * 4 + 3] *= 1 - fade * fade * (3 - 2 * fade);
    }
  }
  context.putImageData(image, 0, 0);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

type Icon = 'parking' | 'bus' | 'gather' | 'gate' | 'stadium';

/** Draws one icon, white on the marker's coloured square, centred at (x, y) and size wide. */
function drawIcon(context: CanvasRenderingContext2D, icon: Icon, x: number, y: number, size: number) {
  context.fillStyle = context.strokeStyle = '#ffffff';
  context.lineWidth = size * 0.09;
  if (icon === 'parking') {
    context.font = `800 ${size * 0.78}px ${fontFamily()}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('P', x, y + size * 0.04);
  } else if (icon === 'bus') {
    context.beginPath();
    context.roundRect(x - size * 0.34, y - size * 0.32, size * 0.68, size * 0.56, size * 0.1);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.45)';
    context.fillRect(x - size * 0.26, y - size * 0.22, size * 0.52, size * 0.2);
    context.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      context.beginPath();
      context.arc(x + side * size * 0.2, y + size * 0.3, size * 0.08, 0, Math.PI * 2);
      context.fill();
    }
  } else if (icon === 'gather') {
    for (const [dx, scale] of [[-0.2, 0.8], [0.2, 0.8], [0, 1]] as const) {
      context.beginPath();
      context.arc(x + dx * size, y - size * 0.16 * scale, size * 0.11 * scale, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(x + dx * size, y + size * 0.2, size * 0.15 * scale, size * 0.16 * scale, 0, Math.PI, 0);
      context.fill();
    }
  } else if (icon === 'gate') {
    context.beginPath();
    context.moveTo(x - size * 0.28, y + size * 0.32);
    context.lineTo(x - size * 0.28, y - size * 0.05);
    context.arc(x, y - size * 0.05, size * 0.28, Math.PI, 0);
    context.lineTo(x + size * 0.28, y + size * 0.32);
    context.stroke();
  } else {
    context.beginPath();
    context.ellipse(x, y, size * 0.36, size * 0.24, 0, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.ellipse(x, y, size * 0.18, size * 0.1, 0, 0, Math.PI * 2);
    context.fill();
  }
}


/** An icon on a coloured, rounded square with a white rim: the whole marker until someone points at it. */
function iconTexture(icon: Icon, color: string) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(4, 4, size - 8, size - 8, size * 0.26);
  context.fill();
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(12, 12, size - 24, size - 24, size * 0.2);
  context.fill();
  drawIcon(context, icon, size / 2, size / 2, size * 0.62);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** The marker's name on a white tag, shown when someone points at or taps the marker. */
function tagTexture(label: string) {
  const height = 96;
  const canvas = document.createElement('canvas');
  const font = `700 ${height * 0.44}px ${fontFamily()}`;
  const measure = canvas.getContext('2d')!;
  measure.font = font;
  canvas.width = Math.ceil(measure.measureText(label).width + height * 0.7);
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.roundRect(0, 0, canvas.width, height, height * 0.3);
  context.fill();
  context.fillStyle = '#20242c';
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.direction = 'rtl';
  context.fillText(label, canvas.width / 2, height / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / height };
}

/** A marker on a short pin, facing the camera and the same size on screen at any distance. Its name shows on hover or tap. */
function Marker({ point, icon, label, color, pixels = 30 }: { point: Point; icon: Icon; label: string; color: string; pixels?: number }) {
  const picture = useMemo(() => iconTexture(icon, color), [icon, color]);
  const tag = useMemo(() => tagTexture(label), [label]);
  const [open, setOpen] = useState(false);
  const holder = useRef<Group>(null);
  const screenHeight = useThree((state) => state.size.height);
  const spot = useMemo(() => new Vector3(point[0], TOP, point[1]), [point]);
  useFrame(({ camera }) => {
    const unitsPerPixel = (2 * camera.position.distanceTo(spot) * Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360)) / screenHeight;
    holder.current?.scale.setScalar(pixels * unitsPerPixel);
  });
  const point_ = (show: boolean) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setOpen(show);
    document.body.style.cursor = show ? 'pointer' : '';
  };
  const tagWidth = tag.aspect * 0.78;
  return (
    <group position={[point[0], TOP, point[1]]}>
      <group ref={holder}>
        <mesh position-y={0.35}>
          <cylinderGeometry args={[0.05, 0.05, 0.7, 6]} />
          <meshBasicMaterial color={color} />
        </mesh>
        <Billboard position-y={1.2}>
          <mesh
            onPointerOver={point_(true)}
            onPointerOut={point_(false)}
            onClick={(event) => {
              event.stopPropagation();
              setOpen((shown) => !shown);
            }}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={picture} toneMapped={false} transparent />
          </mesh>
          {open && (
            <mesh position={[-(0.56 + tagWidth / 2), 0, 0.01]}>
              <planeGeometry args={[tagWidth, 0.78]} />
              <meshBasicMaterial map={tag.texture} toneMapped={false} transparent />
            </mesh>
          )}
        </Billboard>
      </group>
    </group>
  );
}

/** Areas tinted on the map with a crisp outline: a group's car parks, or the gathering building. */
function Tint({ outlines, color, shown }: { outlines: Point[][]; color: string; shown: RefObject<number> }) {
  const { fill, edges, fillMaterial, edgeMaterial } = useMemo(() => {
    const fill = mergeGeometries(
      outlines.map((outline) => new ShapeGeometry(new Shape(outline.map(([x, z]) => new Vector2(x, -z)))).rotateX(-Math.PI / 2)),
    );
    const positions: number[] = [];
    for (const outline of outlines) {
      outline.forEach(([x, z], i) => {
        const [nx, nz] = outline[(i + 1) % outline.length];
        positions.push(x, 0, z, nx, 0, nz);
      });
    }
    const edges = new BufferGeometry();
    edges.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    return {
      fill,
      edges,
      fillMaterial: new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }),
      edgeMaterial: new LineBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false }),
    };
  }, [outlines, color]);
  const holder = useRef<Group>(null);
  const area = useRef<Mesh>(null);
  const border = useRef<LineSegments>(null);
  useFrame(() => {
    const weight = shown.current ?? 0;
    if (holder.current) holder.current.visible = weight > 0.01;
    if (area.current) (area.current.material as MeshBasicMaterial).opacity = FILL_OPACITY * weight;
    if (border.current) (border.current.material as LineBasicMaterial).opacity = weight;
  });
  return (
    <group ref={holder} position-y={TOP + 0.02}>
      <mesh ref={area} geometry={fill} material={fillMaterial} renderOrder={2} />
      <lineSegments ref={border} geometry={edges} material={edgeMaterial} renderOrder={3} />
    </group>
  );
}

const dashMaterial = (color: string) =>
  new ShaderMaterial({
    uniforms: { color: { value: new Color(color) }, time: { value: 0 }, opacity: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float along; varying float vAlong; void main() { vAlong = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 color; uniform float time; uniform float opacity; varying float vAlong;
      void main() { if (fract((vAlong - time * 1.2) / 1.1) > 0.62) discard; gl_FragColor = vec4(color, opacity);
      #include <colorspace_fragment>
      }`,
  });

/** A flat band along a path on the map, measured along its length for the moving dashes. */
function band(points: Point[], width: number, y: number) {
  const positions: number[] = [];
  const along: number[] = [];
  const indices: number[] = [];
  let distance = 0;
  points.forEach(([x, z], i) => {
    const [px, pz] = points[Math.max(0, i - 1)];
    const [nx, nz] = points[Math.min(points.length - 1, i + 1)];
    if (i) distance += Math.hypot(x - px, z - pz);
    const length = Math.hypot(nx - px, nz - pz) || 1;
    const [sideX, sideZ] = [(-(nz - pz) / length) * (width / 2), ((nx - px) / length) * (width / 2)];
    positions.push(x + sideX, y, z + sideZ, x - sideX, y, z - sideZ);
    along.push(distance, distance);
    if (i) indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('along', new BufferAttribute(new Float32Array(along), 1));
  geometry.setIndex(indices);
  return geometry;
}

/** Shows its children only while a layer is shown, so hidden markers can't be pointed at. */
function Shown({ shown, above = 0.01, children }: { shown: RefObject<number>; above?: number; children: React.ReactNode }) {
  const holder = useRef<Group>(null);
  useFrame(() => {
    if (holder.current) holder.current.visible = (shown.current ?? 0) > above;
  });
  return <group ref={holder}>{children}</group>;
}

/** One group's car parks: tinted on the map, with a P marker on each. */
function Lots({ group, shown }: { group: Gender; shown: RefObject<number> }) {
  const color = GROUP_COLORS[group];
  // Each lot is tinted by the whole shapes it covers on the map, worked out by scripts/board.py.
  const lots = board.lots[group];
  const outlines = useMemo(() => lots.flatMap(({ outlines }) => outlines.map(pairs)), [lots]);
  return (
    <>
      <Tint outlines={outlines} color={color} shown={shown} />
      <Shown shown={shown} above={0.6}>
        {lots.map(({ name, pin: [x, z] }) => (
          <Marker key={`${name}-${x}-${z}`} point={fromBoardMetres(x, z)} icon="parking" label={`مواقف ${name}`} color={color} pixels={26} />
        ))}
      </Shown>
    </>
  );
}

/** One group's bus lines: moving dashes along the roads, a marker at each stop and drop-off, then the walk to gather. */
function Buses({ group, shown, materials }: { group: Gender; shown: RefObject<number>; materials: ShaderMaterial[] }) {
  const color = GROUP_COLORS[group];
  const lines = board.routes[group];
  const routes = useMemo(() => lines.map(({ path }) => band(pairs(path), LINE_WIDTH, TOP + 0.04)), [lines]);
  const walks = useMemo(() => board.walks[group].map((path) => band(pairs(path), WALK_WIDTH, TOP + 0.05)), [group]);
  const gather = useMemo(() => onBoard(transport[group].gather.lat, transport[group].gather.lon), [group]);
  const building = useMemo(() => {
    const footprint = board.buildings.map(([, ...flat]) => pairs(flat)).find((outline) => insidePolygon(gather, outline));
    return footprint ? [footprint] : [];
  }, [gather]);
  // Lines that end at the same place share one drop-off marker.
  const dropoffs = lines.map(({ dropoff }) => dropoff).filter((dropoff, i, all) => all.findIndex(({ at }) => at[0] === dropoff.at[0] && at[1] === dropoff.at[1]) === i);
  return (
    <>
      <Tint outlines={building} color={COLORS.gold} shown={shown} />
      <Shown shown={shown}>
        {routes.map((geometry, i) => (
          <mesh key={i} geometry={geometry} material={materials[0]} renderOrder={4} />
        ))}
        {walks.map((geometry, i) => (
          <mesh key={i} geometry={geometry} material={materials[1]} renderOrder={4} />
        ))}
        {lines.flatMap(({ stops }) => stops).map(({ label, at: [x, z] }) => (
          <Marker key={label} point={fromBoardMetres(x, z)} icon="bus" label={label} color={color} />
        ))}
        {dropoffs.map(({ label, at: [x, z] }) => (
          <Marker key={label} point={fromBoardMetres(x, z)} icon="bus" label={label} color={COLORS.deep} pixels={24} />
        ))}
        <Marker point={gather} icon="gather" label={transport[group].gather.label} color={COLORS.gold} />
      </Shown>
    </>
  );
}

/** How much a station's layer shows, from 0 away from it to 1 on it. */
const nearness = (position: number, stop: number) => MathUtils.smoothstep(1 - Math.abs(position - stop) * 1.4, 0, 1);

/** Stations 6 and 7: the real campus map on the ground, with the graduate's car parks, then their buses, marked on it. */
export function CampusBoard({ motion, gender }: { motion: JourneyMotion; gender: Gender | null }) {
  const texture = useMemo(() => drawMap(), []);
  const parking = useRef(0);
  const buses = useRef(0);
  const groups = boardGroups(gender);
  const materials = useMemo(
    () => Object.fromEntries(boardGroups(gender).map((group) => [group, [dashMaterial(GROUP_COLORS[group]), dashMaterial(COLORS.gold)]])) as Record<Gender, ShaderMaterial[]>,
    [gender],
  );
  useFrame(({ clock }) => {
    parking.current = nearness(motion.current, parkingStop);
    buses.current = nearness(motion.current, busesStop);
    motion.setOnMap(Math.max(parking.current, buses.current) > 0.5);
    for (const pair of Object.values(materials)) {
      for (const material of pair) {
        material.uniforms.time.value = clock.elapsedTime;
        material.uniforms.opacity.value = buses.current;
      }
    }
  });

  return (
    <group>
      <mesh position={[PLACES.board[0], TOP, PLACES.board[1]]} rotation-x={-Math.PI / 2} renderOrder={1}>
        <planeGeometry args={[BOARD.size, BOARD.size]} />
        <meshBasicMaterial map={texture} toneMapped={false} transparent depthWrite={false} />
      </mesh>
      <Marker point={onBoard(STADIUM.lat, STADIUM.lon)} icon="stadium" label="الاستاد الرياضي" color={COLORS.purple} pixels={28} />
      {groups.map((group) => (
        <Lots key={group} group={group} shown={parking} />
      ))}
      {groups.map((group) => (
        <Buses key={group} group={group} shown={buses} materials={materials[group]} />
      ))}
    </group>
  );
}
