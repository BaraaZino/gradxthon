import { Billboard, Html } from '@react-three/drei';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  MeshLambertMaterial,
  type PerspectiveCamera,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GoogleMapsLogo } from '@/components/GoogleMapsLogo';
import board from '@/data/board.json';
import { mapsLink, stations, transport } from '@/lib/data';
import { placesOn } from '@/lib/facts';
import { pickedMarkerStore } from '@/lib/stores';
import type { JourneyMotion } from '@/lib/motion';
import type { Gender } from '@/lib/types';
import { drawCampusMap, fontFamily } from '../campusMap';
import { boardExtrasFade, MAP_CUT } from '../gateTransition';
import { BRAND, mix, model, YOUR_ARROWS } from '../kit';
import { BOARD, fromBoardMetres, onBoard, PLACES, type Point } from '../layout';

/** Your places are KFUPM Green and where everyone gathers is yellow. Every marker also carries an icon, so colour is never the only cue. */
const YOURS = BRAND.green;
const GATHER = BRAND.yellow;
/** Marked areas are tinted, not painted over, so the map underneath stays readable. */
const FILL_OPACITY = 0.5;
const TOP = BOARD.height;
const TEXTURE_SIZE = 2048;
/** Bus lines are narrower than the roads they run on, so they never spill over the road's edge. In units. */
const LINE_WIDTH = 0.17;
const WALK_WIDTH = 0.12;
const STADIUM = { lat: 26.30762, lon: 50.15167 };

const parkingStop = stations.findIndex(({ id }) => id === 'parking') + 1;
const busesStop = stations.findIndex(({ id }) => id === 'buses') + 1;

const gather = onBoard(transport.gather.lat, transport.gather.lon);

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
}/** The building everyone gathers at, as drawn on the map. */
const gatherBuilding = board.buildings.map(([, ...flat]) => pairs(flat)).filter((outline) => insidePolygon(gather, outline));

type Icon = 'parking' | 'bus' | 'gather' | 'gate' | 'stadium';

/** Draws one icon, white on the marker's coloured square, centred at (x, y) and size wide. */
function drawIcon(context: CanvasRenderingContext2D, icon: Icon, x: number, y: number, size: number) {
  context.fillStyle = context.strokeStyle = BRAND.white;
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
    context.fillStyle = BRAND.white;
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
  context.fillStyle = BRAND.white;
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
  context.fillStyle = BRAND.white;
  context.beginPath();
  context.roundRect(0, 0, canvas.width, height, height * 0.3);
  context.fill();
  context.fillStyle = BRAND.black;
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.direction = 'rtl';
  context.fillText(label, canvas.width / 2, height / 2 + 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return { texture, aspect: canvas.width / height };
}

/** Whether an object and everything it hangs from are shown. */
const shownInScene = (object: Object3D | null) => {
  for (let at = object; at; at = at.parent) if (!at.visible) return false;
  return object !== null;
};

/**
 * On a phone the link to a car park or bus stop in Google Maps sits beside its marker, mirroring the name tag on the other side: just the logo
 * on a white disc as tall as the tag. A clear border around it makes it easier to tap than it looks.
 */
const MAPS_LINK: React.CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  marginLeft: -8,
  boxSizing: 'content-box',
  border: '8px solid transparent',
  borderRadius: 99,
  background: BRAND.white,
  backgroundClip: 'padding-box',
  translate: '0 -50%',
};

/**
 * How the latest press came, a finger or a mouse, for the click that follows it. Read from the press itself: a phone's browser
 * can report the click that follows a tap as a mouse click.
 */
let pressedBy = 'mouse';
if (typeof window !== 'undefined') window.addEventListener('pointerdown', (event) => (pressedBy = event.pointerType), { capture: true, passive: true });

/**
 * A marker on a short pin, facing the camera and the same size on screen at any distance. Its name shows while a mouse points at
 * it and stays once it is picked, by a click or a tap, until the next one. On a phone a picked car park or bus stop also offers Google Maps.
 */
function Marker({ point: [x, z], icon, label, color, pixels = 30, href }: { point: Point; icon: Icon; label: string; color: string; pixels?: number; href?: string }) {
  const picture = useMemo(() => iconTexture(icon, color), [icon, color]);
  const tag = useMemo(() => tagTexture(label), [label]);
  const [hovered, setHovered] = useState(false);
  const picked = pickedMarkerStore.use();
  const mine = picked?.label === label;
  const holder = useRef<Group>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const { width: screenWidth, height: screenHeight } = useThree((state) => state.size);
  const spot = useMemo(() => new Vector3(x, TOP, z), [x, z]);
  useFrame(({ camera }) => {
    const unitsPerPixel = (2 * camera.position.distanceTo(spot) * Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360)) / screenHeight;
    holder.current?.scale.setScalar(pixels * unitsPerPixel);
    // Let go once its layer hides, so no tag, link or card details are left behind on another station.
    if (mine && !shownInScene(holder.current)) pickedMarkerStore.set(null);
    if (link.current) {
      // Too near the screen's right edge, the link drops below the marker and slides left until it fits.
      const right = ((spot.clone().project(camera).x + 1) / 2) * screenWidth + pixels * 0.56 + link.current.offsetWidth;
      const over = right + 8 - screenWidth;
      link.current.style.translate = over > 0 ? `${-over}px ${pixels / 2 + 6}px` : '0 -50%';
    }
  });
  const pointAt = (show: boolean) => (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    // A finger has no hover: a tap picks the marker and the next one lets it go.
    if (event.pointerType !== 'mouse') return;
    setHovered(show);
    document.body.style.cursor = show ? 'pointer' : '';
  };
  const tagWidth = tag.aspect * 0.78;
  return (
    <group position={spot}>
      <group ref={holder}>
        <mesh position-y={0.35}>
          <cylinderGeometry args={[0.05, 0.05, 0.7, 6]} />
          <meshBasicMaterial color={color} />
        </mesh>
        <Billboard position-y={1.2}>
          <mesh
            renderOrder={5}
            onPointerOver={pointAt(true)}
            onPointerOut={pointAt(false)}
            // A click anywhere else on the map lets this one go, in the same moment another marker is picked. No pointer-down
            // handler: with one, the others would be let go on pointer-down, before the click, and the card would flash.
            onPointerMissed={() => pickedMarkerStore.read()?.label === label && pickedMarkerStore.set(null)}
            onClick={(event) => {
              event.stopPropagation();
              pickedMarkerStore.set(mine ? null : { label, touch: pressedBy !== 'mouse' });
            }}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={picture} toneMapped={false} transparent depthWrite={false} />
          </mesh>
          {(hovered || mine) && (
            <mesh position={[-(0.56 + tagWidth / 2), 0, 0.01]} renderOrder={6}>
              <planeGeometry args={[tagWidth, 0.78]} />
              <meshBasicMaterial map={tag.texture} toneMapped={false} transparent depthWrite={false} />
            </mesh>
          )}
          {/* Held at its left edge: on this right-to-left page it would otherwise grow leftwards, over the marker. */}
          {mine && picked.touch && href && (
            <Html position={[0.56, 0, 0]} zIndexRange={[10, 0]} style={{ left: 0 }}>
              <a
                ref={link}
                href={href}
                target="_blank"
                rel="noreferrer"
                data-card
                style={{ ...MAPS_LINK, width: pixels * 0.78, height: pixels * 0.78 }}
                aria-label={`افتح ${label} في خرائط Google`}
              >
                <GoogleMapsLogo size={pixels * 0.52} />
              </a>
            </Html>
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

/** The graduate's car parks: tinted on the map, with a P marker on each. */
function Lots({ gender, shown }: { gender: Gender; shown: RefObject<number> }) {
  // Each lot is tinted by the whole shapes it covers on the map, worked out by scripts/board.py.
  const lots = board.lots[gender];
  const outlines = useMemo(() => lots.flatMap(({ outlines }) => outlines.map(pairs)), [lots]);
  const inGoogleMaps = new Map(placesOn('parking', gender).map((place) => [place.label, mapsLink(place)]));
  return (
    <>
      <Tint outlines={outlines} color={YOURS} shown={shown} />
      <Shown shown={shown} above={0.6}>
        {lots.map(({ name, pin: [x, z] }) => (
          <Marker key={`${name}-${x}-${z}`} point={fromBoardMetres(x, z)} icon="parking" label={`مواقف ${name}`} color={YOURS} pixels={26} href={inGoogleMaps.get(`مواقف ${name}`)} />
        ))}
      </Shown>
    </>
  );
}

/** The graduate's bus lines: moving dashes along the roads, a marker at each stop and drop-off, then the walk to gather. */
function Buses({ gender, shown }: { gender: Gender; shown: RefObject<number> }) {
  const lines = board.routes[gender];
  const [ride, walk] = useMemo(() => [dashMaterial(YOURS), dashMaterial(YOUR_ARROWS.base)], []);
  const routes = useMemo(() => lines.map(({ path }) => band(pairs(path), LINE_WIDTH, TOP + 0.04)), [lines]);
  const walks = useMemo(() => board.walks[gender].map((path) => band(pairs(path), WALK_WIDTH, TOP + 0.05)), [gender]);
  // Lines that end at the same place share one drop-off marker.
  const inGoogleMaps = new Map(placesOn('buses', gender).map((place) => [place.label, mapsLink(place)]));
  const dropoffs = lines.map(({ dropoff }) => dropoff).filter((dropoff, i, all) => all.findIndex(({ at }) => at[0] === dropoff.at[0] && at[1] === dropoff.at[1]) === i);
  useFrame(({ clock }) => {
    for (const material of [ride, walk]) {
      material.uniforms.time.value = clock.elapsedTime;
      material.uniforms.opacity.value = shown.current;
    }
  });
  return (
    <>
      <Tint outlines={gatherBuilding} color={GATHER} shown={shown} />
      <Shown shown={shown}>
        {routes.map((geometry, i) => (
          <mesh key={i} geometry={geometry} material={ride} renderOrder={4} />
        ))}
        {walks.map((geometry, i) => (
          <mesh key={i} geometry={geometry} material={walk} renderOrder={4} />
        ))}
      </Shown>
      <Shown shown={shown} above={0.4}>
        {lines.flatMap(({ stops }) => stops).map(({ label, at: [x, z] }) => (
          <Marker key={label} point={fromBoardMetres(x, z)} icon="bus" label={label} color={YOURS} href={inGoogleMaps.get(label)} />
        ))}
        {dropoffs.map(({ label, at: [x, z] }) => (
          <Marker key={label} point={fromBoardMetres(x, z)} icon="bus" label={label} color={BRAND.turquoise} pixels={24} />
        ))}
        <Marker point={gather} icon="gather" label={transport.gather.label} color={GATHER} />
      </Shown>
    </>
  );
}

/** How much a station's layer shows, from 0 away from it to 1 on it. */
const nearness = (position: number, stop: number) => MathUtils.smoothstep(1 - Math.abs(position - stop) * 1.4, 0, 1);

/** Rounded rectangle shape centred on (0, 0) for the tactile floating 3D map slab. */
function roundedRectShape(width: number, height: number, radius: number) {
  const [hw, hh] = [width / 2, height / 2];
  const r = Math.min(radius, hw, hh);
  const s = new Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

const SLAB_PAD = 1.6;
const SLAB_RADIUS = 3.4;

/** Two-tier tactile architectural map slab hovering gracefully above the grass (1 draw call). */
const boardSlabGeometry = (() => {
  // Slim recessed dark-turquoise chassis underneath for a crisp floating architectural profile.
  const baseGeo = new ExtrudeGeometry(roundedRectShape(BOARD.size + SLAB_PAD - 0.8, BOARD.size + SLAB_PAD - 0.8, SLAB_RADIUS - 0.3), {
    depth: 0.48,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 12,
  }).rotateX(-Math.PI / 2);

  // Cream-sandstone beveled upper tabletop bezel framing the printed map sheet cleanly.
  const bezelGeo = new ExtrudeGeometry(roundedRectShape(BOARD.size + SLAB_PAD, BOARD.size + SLAB_PAD, SLAB_RADIUS), {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.14,
    bevelSegments: 2,
    curveSegments: 12,
  }).rotateX(-Math.PI / 2);

  return model([
    { shape: baseGeo, color: BRAND.turquoise, position: [0, 0.56, 0] },
    { shape: bezelGeo, color: mix(BRAND.beige, BRAND.white, 0.2), position: [0, 1.04, 0] },
  ]);
})();

/** Soft rounded ambient drop-shadow plate resting on the lawn beneath the floating slab. */
const boardShadowGeometry = new ShapeGeometry(
  roundedRectShape(BOARD.size + SLAB_PAD + 2.2, BOARD.size + SLAB_PAD + 2.2, SLAB_RADIUS + 1.0),
  12,
).rotateX(-Math.PI / 2);

/** Stations 6 and 7: the real campus map on a tactile floating 3D architectural slab, with car parks and buses marked on it. */
export function CampusBoard({ motion, gender, reducedMotion }: { motion: JourneyMotion; gender: Gender; reducedMotion: boolean }) {
  const texture = useMemo(() => drawCampusMap(TEXTURE_SIZE), []);
  const boardGroup = useRef<Group>(null);
  const slabHolder = useRef<Group>(null);
  const slabMaterial = useRef<MeshLambertMaterial>(null);
  const boardMaterial = useRef<MeshBasicMaterial>(null);
  const shadowMaterial = useRef<MeshBasicMaterial>(null);
  const smoothAlpha = useRef(0);
  const wasCutHidden = useRef(false);
  const parking = useRef(0);
  const buses = useRef(0);
  const stadiumPin = useRef(1);

  useFrame((_, frameTime) => {
    const delta = Math.min(frameTime, 0.05);
    const pos = motion.current;

    // Solid on stations 6-7 (and through the 7->8 cut), smoothly fading and settling in/out in both directions elsewhere.
    const inGateScroll = !reducedMotion && motion.flyingTo === null && pos > busesStop && pos < busesStop + 1;
    const cutHidden = inGateScroll && pos >= busesStop + MAP_CUT;
    let targetAlpha: number;
    if (reducedMotion) {
      const stop = Math.round(pos);
      targetAlpha = stop === parkingStop || stop === busesStop ? 1 : 0;
    } else if (pos < parkingStop) {
      targetAlpha = MathUtils.smoothstep(pos, parkingStop - 0.85, parkingStop - 0.15);
    } else if (pos <= busesStop) {
      targetAlpha = 1;
    } else if (inGateScroll) {
      targetAlpha = cutHidden ? 0 : 1;
    } else {
      targetAlpha = 1 - MathUtils.smoothstep(pos, busesStop + 0.1, busesStop + 0.85);
    }

    // Snap only at the invisible 7<->8 scale cut (or reduced motion); everywhere else glide smoothly so it never pops.
    if (reducedMotion || cutHidden !== wasCutHidden.current) {
      smoothAlpha.current = targetAlpha;
    } else {
      const rate = targetAlpha > smoothAlpha.current ? 4.0 : 2.8;
      smoothAlpha.current = MathUtils.damp(smoothAlpha.current, targetAlpha, rate, delta);
      if (Math.abs(smoothAlpha.current - targetAlpha) < 0.002) smoothAlpha.current = targetAlpha;
    }
    wasCutHidden.current = cutHidden;

    const alpha = smoothAlpha.current;
    const eased = alpha * alpha * (3 - 2 * alpha);
    if (boardGroup.current) boardGroup.current.visible = alpha > 0.005;
    if (slabHolder.current) slabHolder.current.position.y = (1 - eased) * -1.45;
    if (slabMaterial.current) {
      slabMaterial.current.opacity = eased;
      slabMaterial.current.depthWrite = eased > 0.94;
    }
    if (boardMaterial.current) boardMaterial.current.opacity = eased;
    if (shadowMaterial.current) shadowMaterial.current.opacity = 0.24 * eased;

    const fade = boardExtrasFade(motion, reducedMotion) * eased;
    parking.current = nearness(pos, parkingStop) * fade;
    buses.current = nearness(pos, busesStop) * fade;
    stadiumPin.current = fade;
    motion.setOnMap(Math.max(parking.current, buses.current) > 0.5);
  });

  return (
    <group ref={boardGroup}>
      {/* Soft ambient shadow on the grass underneath the hovering map slab */}
      <mesh
        geometry={boardShadowGeometry}
        position={[PLACES.board[0] + 0.8, 0.025, PLACES.board[1] + 1.0]}
        renderOrder={0}
      >
        <meshBasicMaterial ref={shadowMaterial} color="#0b2c22" transparent opacity={0.24} depthWrite={false} fog={false} />
      </mesh>
      <group ref={slabHolder}>
        {/* Tactile floating 3D architectural slab with its own fadeable material (dark turquoise chassis + beveled cream bezel) */}
        <mesh geometry={boardSlabGeometry} position={[PLACES.board[0], 0, PLACES.board[1]]} castShadow receiveShadow>
          <meshLambertMaterial ref={slabMaterial} vertexColors transparent opacity={0} />
        </mesh>
        {/* Crisp printed campus map inset flush on top of the tabletop */}
        <mesh position={[PLACES.board[0], TOP, PLACES.board[1]]} rotation-x={-Math.PI / 2} renderOrder={1}>
          <planeGeometry args={[BOARD.size, BOARD.size]} />
          <meshBasicMaterial ref={boardMaterial} map={texture} toneMapped={false} transparent depthWrite={false} fog={false} />
        </mesh>
        <Shown shown={stadiumPin} above={0.4}>
          <Marker point={onBoard(STADIUM.lat, STADIUM.lon)} icon="stadium" label="الاستاد الرياضي" color={BRAND.turquoise} pixels={28} />
        </Shown>
        <Lots gender={gender} shown={parking} />
        <Buses gender={gender} shown={buses} />
      </group>
    </group>
  );
}
