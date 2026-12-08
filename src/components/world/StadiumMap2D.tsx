'use client';

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import {
  BUILDING_54_M,
  CAR_PARK_54_POLY_M,
  CROSSING_M,
  NEIGHBOR_BUILDINGS_M,
  REAL_ROADS_M,
  UNIVERSITY_GATE_M,
} from '@/lib/campusCoord';
import { collegeByCode } from '@/lib/data';
import {
  PROCESSION_M,
  ROADS_M,
  SE_TUNNEL,
  SIDEWALK_M,
  STADIUM_EXITS,
  STADIUM_GATES,
  STADIUM_M,
  SW_TUNNEL,
  type MetrePoint,
} from '@/lib/routes';
import { seatZones, STAGE_METRES, zoneAt, zoneOf, type FieldArea, type ZoneBox } from '@/lib/seating';
import { stadiumMapView } from '@/lib/stadiumMap';
import type { Profile } from '@/lib/types';
import { INK } from './campusMap';
import { BRAND, COLORS, mix } from './kit';
import styles from './StadiumMap2D.module.css';

interface Props {
  stationId: string;
  profile: Profile | null;
  reducedMotion: boolean;
  onZoneInspect?: () => void;
}

/** Quiet map tints derived from `INK` and `BRAND` so the 2D stadium map is a sibling of the Stations 6–7 campus map. */
const MAP_COLORS = {
  paper: INK.paper,
  road: INK.road,
  roadEdge: INK.roadEdge,
  sidewalk: BRAND.beige,
  sidewalkEdge: mix(BRAND.sand, BRAND.beige, 0.32),
  carPark: INK.carPark,
  building: INK.building,
  building54: mix(BRAND.beige, BRAND.sand, 0.25),
  buildingEdge: INK.buildingEdge,
  number: INK.number,
  standsFill: mix(BRAND.blue, BRAND.white, 0.56),
  standsLine: mix(BRAND.blue, BRAND.turquoise, 0.28),
  standsRim: mix(BRAND.sand, BRAND.turquoise, 0.28),
  concourse: mix(BRAND.beige, BRAND.white, 0.2),
  track: mix(COLORS.track, BRAND.beige, 0.44),
  trackLine: mix(BRAND.beige, BRAND.white, 0.45),
  lane: mix(BRAND.turquoise, BRAND.beige, 0.42),
  pitchA: mix(COLORS.pitch, BRAND.beige, 0.44),
  pitchB: mix(COLORS.pitch, BRAND.beige, 0.52),
  pitchLine: mix(BRAND.white, BRAND.beige, 0.15),
  stageDeck: BRAND.turquoise,
  stageInner: mix(BRAND.turquoise, BRAND.blue, 0.35),
  stageScreen: '#082b2e',
  stageFace: BRAND.green,
  vip: BRAND.yellow,
  faculty: mix(BRAND.turquoise, BRAND.beige, 0.45),
};

const pathD = (points: MetrePoint[], close = false) =>
  `M${points.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;

function ovalD(radius: number) {
  const { straight } = STADIUM_M;
  return `M${-straight} ${-radius}H${straight}A${radius} ${radius} 0 0 1 ${straight} ${radius}H${-straight}A${radius} ${radius} 0 0 1 ${-straight} ${-radius}Z`;
}

/** Point on the stadium oval at clockwise parameter `t` in [0, 1) (matching 3D `ovalPoint` in metres). */
function ovalMetre(t: number, radius: number): MetrePoint {
  const { straight } = STADIUM_M;
  const arc = Math.PI * 69.44;
  const total = straight * 4 + arc * 2;
  let d = (((t % 1) + 1) % 1) * total;
  if (d < straight) return [d, -radius];
  d -= straight;
  if (d < arc) return [straight + Math.sin((d / arc) * Math.PI) * radius, -Math.cos((d / arc) * Math.PI) * radius];
  d -= arc;
  if (d < straight * 2) return [straight - d, radius];
  d -= straight * 2;
  if (d < arc) return [-straight - Math.sin((d / arc) * Math.PI) * radius, Math.cos((d / arc) * Math.PI) * radius];
  return [-straight + d - arc, -radius];
}

/** Concentric stepped bowl rings and radial concrete stair aisles, skipping the SE & SW driveway gaps. */
const STAND_RINGS = [0.22, 0.44, 0.66, 0.86].map((share) => STADIUM_M.standsInner + (STADIUM_M.standsOuter - STADIUM_M.standsInner) * share);
const TRACK_LANES = [0.28, 0.54, 0.78].map((share) => STADIUM_M.trackInner + (STADIUM_M.trackOuter - STADIUM_M.trackInner) * share);
const STAND_AISLES: [MetrePoint, MetrePoint][] = Array.from({ length: 24 }, (_, i) => {
  const t = i / 24;
  const outer = ovalMetre(t, STADIUM_M.standsOuter);
  const nearGap = [SE_TUNNEL.outer, SW_TUNNEL.outer].some(([gx, gz]) => Math.hypot(outer[0] - gx, outer[1] - gz) < 12);
  if (nearGap) return null;
  return [ovalMetre(t, STADIUM_M.standsInner + 2), outer] as [MetrePoint, MetrePoint];
}).filter((pair): pair is [MetrePoint, MetrePoint] => pair !== null);

/** Building 36 west sports complex blocks curving behind the stage (from stands.ts in metres). */
const WEST_B36_BLOCKS: { x: number; z: number; w: number; d: number; deg: number }[] = [
  { x: -(STADIUM_M.straight + STADIUM_M.standsOuter + 7), z: -7, w: 12.2, d: 43, deg: 0 },
  { x: -(STADIUM_M.straight + STADIUM_M.standsOuter - 1.1), z: -35.5, w: 11.1, d: 25, deg: -20.6 },
  { x: -(STADIUM_M.straight + STADIUM_M.standsOuter - 3.3), z: 25.5, w: 11.1, d: 23.6, deg: 19.5 },
];

/** One dashed SVG path per seating zone representing its real chair strips — light on slow phones (24 paths total). */
function zoneRowsPath(box: ZoneBox): string {
  const parts: string[] = [];
  const x0 = box.x0 + 0.55;
  const x1 = box.x1 - 0.55;
  if (x1 <= x0) return '';
  for (const stripZ of box.stripZs) {
    parts.push(`M${x0.toFixed(1)} ${(stripZ + 0.55).toFixed(1)}H${x1.toFixed(1)}`);
    parts.push(`M${x0.toFixed(1)} ${(stripZ + 1.5).toFixed(1)}H${x1.toFixed(1)}`);
  }
  return parts.join('');
}

const ZONE_ROW_PATHS = new Map(seatZones.map((zone) => [zone.zone, zoneRowsPath(zone)]));

/** VIP and Faculty chair row paths in stadium metres. */
const VIP_ROWS_D = [-42.0, -39.5, -37.0]
  .map((x, idx) => {
    const h = 13.4 - idx * 1.1;
    return `M${x} ${-h}V${h}`;
  })
  .join('');

const FACULTY_ROWS_D = (() => {
  const k = Math.SQRT1_2;
  const cx = -31.5;
  const cz = 20.0;
  const out: string[] = [];
  for (let row = -8; row <= 8; row += 2.2) {
    const a0 = -6.0;
    const a1 = 6.0;
    const x0 = cx + k * a0 + k * row;
    const z0 = cz - k * a0 + k * row;
    const x1 = cx + k * a1 + k * row;
    const z1 = cz - k * a1 + k * row;
    out.push(`M${x0.toFixed(1)} ${z0.toFixed(1)}L${x1.toFixed(1)} ${z1.toFixed(1)}`);
  }
  return out.join('');
})();

const FACULTY_OUTLINE: MetrePoint[] = (() => {
  const k = Math.SQRT1_2;
  const cx = -31.5;
  const cz = 20.0;
  const c = (a: number, b: number): MetrePoint => [cx + k * a + k * b, cz - k * a + k * b];
  return [c(-6.8, -8.8), c(6.8, -8.8), c(6.8, 8.8), c(-6.8, 8.8)];
})();

/** Mown pitch stripe X intervals covering the grass inside the procession loop. */
const { west, east, north, south, corner } = PROCESSION_M;
const STRIPE_W = 10;
const PITCH_STRIPES = Array.from({ length: Math.ceil((east - west) / STRIPE_W) }, (_, i) => west + i * STRIPE_W).filter((_, i) => i % 2 === 0);

/** Pitch line dimensions in stadium metres (matching 3D buildPitchMarkings, strictly inside the grass). */
const PITCH = { cx: 8.9, hx: 48.9, hz: 33.6, circleR: 9.2, boxDepth: 15.6, boxHalfW: 20 };

const UNI_GATE_DEG = (-UNIVERSITY_GATE_M.rotationY * 180) / Math.PI;

/** Everything that looks the same at every station, in stadium metres. */
const ground = (
  <>
    <defs>
      <clipPath id="stadium-pitch-clip">
        <rect x={west + 2.8} y={north + 2.8} width={east - west - 5.6} height={south - north - 5.6} rx={Math.max(2, corner - 2.8)} />
      </clipPath>
    </defs>

    {/* Building 54 car park apron */}
    <path d={pathD(CAR_PARK_54_POLY_M, true)} fill={MAP_COLORS.carPark} stroke={MAP_COLORS.roadEdge} strokeWidth={1.2} />

    {/* Roads in two passes (sand edge, then crisp white fill), identical to the campus map */}
    <g fill="none" stroke={MAP_COLORS.roadEdge} strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(ROADS_M.schools)} strokeWidth={12.4} />
      {REAL_ROADS_M.extra.map((road, i) => (
        <path key={i} d={pathD(road.points)} strokeWidth={road.widthM + 2.2} />
      ))}
    </g>
    <g fill="none" stroke={MAP_COLORS.road} strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(ROADS_M.schools)} strokeWidth={9.8} />
      {REAL_ROADS_M.extra.map((road, i) => (
        <path key={i} d={pathD(road.points)} strokeWidth={road.widthM} />
      ))}
    </g>

    {/* Perimeter pedestrian sidewalk + branches to gates 1, 2 and 4 */}
    <g fill="none" stroke={MAP_COLORS.sidewalkEdge} strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(SIDEWALK_M.main)} strokeWidth={4.8} />
      {SIDEWALK_M.branches.map((branch, i) => (
        <path key={i} d={pathD(branch)} strokeWidth={4.2} />
      ))}
    </g>
    <g fill="none" stroke={MAP_COLORS.sidewalk} strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(SIDEWALK_M.main)} strokeWidth={3.1} />
      {SIDEWALK_M.branches.map((branch, i) => (
        <path key={i} d={pathD(branch)} strokeWidth={2.7} />
      ))}
    </g>

    {/* Pedestrian zebra crossing across Schools Rd */}
    <line
      x1={CROSSING_M.from[0]}
      y1={CROSSING_M.from[1]}
      x2={CROSSING_M.to[0]}
      y2={CROSSING_M.to[1]}
      stroke={MAP_COLORS.standsRim}
      strokeWidth={7.5}
      strokeDasharray="1.8 1.8"
    />

    {/* KFUPM Main University Gate canopy footprint spanning Schools Rd */}
    <g transform={`translate(${UNIVERSITY_GATE_M.center[0]} ${UNIVERSITY_GATE_M.center[1]}) rotate(${UNI_GATE_DEG})`}>
      <rect x={-15} y={-4.8} width={30} height={9.6} rx={1.6} fill={MAP_COLORS.building54} stroke={MAP_COLORS.stageDeck} strokeWidth={1.3} />
    </g>

    {/* Quiet neighbouring buildings (including Building 60) */}
    {NEIGHBOR_BUILDINGS_M.map((bldg) => (
      <path
        key={bldg.id}
        d={pathD(bldg.outline, true)}
        fill={MAP_COLORS.building}
        stroke={MAP_COLORS.buildingEdge}
        strokeWidth={1.1}
      />
    ))}

    {/* Real Building 54 (gathering hall) with campus-map-style number */}
    <path d={pathD(BUILDING_54_M.corners, true)} fill={MAP_COLORS.building54} stroke={MAP_COLORS.number} strokeWidth={1.5} />
    <text
      x={BUILDING_54_M.centre[0]}
      y={BUILDING_54_M.centre[1]}
      fill={MAP_COLORS.number}
      fontSize={16}
      fontWeight={700}
      textAnchor="middle"
      dominantBaseline="central"
    >
      54
    </text>

    {/* Building 36 west sports complex blocks behind the stage */}
    {WEST_B36_BLOCKS.map((b, i) => (
      <rect
        key={i}
        x={b.x - b.w / 2}
        y={b.z - b.d / 2}
        width={b.w}
        height={b.d}
        rx={1.8}
        transform={b.deg ? `rotate(${b.deg} ${b.x} ${b.z})` : undefined}
        fill={MAP_COLORS.building}
        stroke={MAP_COLORS.buildingEdge}
        strokeWidth={1.2}
      />
    ))}

    {/* North Main Grandstand */}
    <g>
      <rect x={-44} y={-STADIUM_M.standsOuter - 15} width={88} height={16} rx={2.5} fill={MAP_COLORS.building} stroke={MAP_COLORS.buildingEdge} strokeWidth={1.3} />
      <rect x={-40} y={-STADIUM_M.standsOuter - 11} width={80} height={7} rx={1.2} fill={MAP_COLORS.standsFill} opacity={0.75} />
      <rect x={-17} y={-STADIUM_M.standsOuter - 14.5} width={34} height={5} rx={1} fill={MAP_COLORS.standsRim} opacity={0.7} />
    </g>

    {/* Stepped stadium seating bowl: soft blue fill, concentric row rings, and thin radial stair aisles */}
    <path
      d={`${ovalD(STADIUM_M.standsOuter)}${ovalD(STADIUM_M.standsInner)}`}
      fill={MAP_COLORS.standsFill}
      fillRule="evenodd"
      stroke={MAP_COLORS.standsRim}
      strokeWidth={1.6}
    />
    <g fill="none" stroke={MAP_COLORS.standsLine} strokeWidth={0.7} opacity={0.65}>
      {STAND_RINGS.map((r) => (
        <path key={r} d={ovalD(r)} />
      ))}
      {STAND_AISLES.map(([a, b], i) => (
        <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
      ))}
    </g>

    {/* SE & SW driveway tunnel openings */}
    {[SE_TUNNEL, SW_TUNNEL].map(({ end, inner, outer }) => (
      <line key={end} x1={inner[0]} y1={inner[1]} x2={outer[0]} y2={outer[1]} stroke={MAP_COLORS.concourse} strokeWidth={13} strokeLinecap="square" />
    ))}

    {/* Inner concourse, running track with lanes, procession ring, mown pitch stripes & white field markings */}
    <path d={ovalD(STADIUM_M.standsInner)} fill={MAP_COLORS.concourse} stroke={MAP_COLORS.buildingEdge} strokeWidth={0.9} />
    <path d={ovalD(STADIUM_M.trackOuter)} fill={MAP_COLORS.track} />
    <g fill="none" stroke={MAP_COLORS.trackLine} strokeWidth={0.55} opacity={0.55}>
      {TRACK_LANES.map((r) => (
        <path key={r} d={ovalD(r)} />
      ))}
    </g>
    <rect x={west} y={north} width={east - west} height={south - north} rx={corner} fill={MAP_COLORS.pitchA} stroke={MAP_COLORS.lane} strokeWidth={5.4} />
    <g clipPath="url(#stadium-pitch-clip)">
      {PITCH_STRIPES.map((sx) => (
        <rect key={sx} x={sx} y={north} width={STRIPE_W} height={south - north} fill={MAP_COLORS.pitchB} />
      ))}
    </g>
    {/* Crisp white pitch lines: perimeter, halfway line, centre circle, penalty boxes */}
    <g fill="none" stroke={MAP_COLORS.pitchLine} strokeWidth={0.7} opacity={0.8}>
      <rect x={PITCH.cx - PITCH.hx} y={-PITCH.hz} width={PITCH.hx * 2} height={PITCH.hz * 2} />
      <line x1={PITCH.cx} y1={-PITCH.hz} x2={PITCH.cx} y2={PITCH.hz} />
      <circle cx={PITCH.cx} cy={0} r={PITCH.circleR} />
      <rect x={PITCH.cx - PITCH.hx} y={-PITCH.boxHalfW} width={PITCH.boxDepth} height={PITCH.boxHalfW * 2} />
      <rect x={PITCH.cx + PITCH.hx - PITCH.boxDepth} y={-PITCH.boxHalfW} width={PITCH.boxDepth} height={PITCH.boxHalfW * 2} />
    </g>

    {/* Stage: architectural deck, inner tier, east front steps, and 3 curved backdrop LED screens */}
    <g>
      <path d={pathD(STAGE_METRES.outline, true)} fill={MAP_COLORS.stageDeck} stroke={MAP_COLORS.stageScreen} strokeWidth={0.9} />
      <rect x={-64.5} y={-11.5} width={10.2} height={23} rx={1.8} fill={MAP_COLORS.stageInner} opacity={0.65} />
      {/* Front steps facing east */}
      <rect x={-54.2} y={-5.2} width={2.3} height={10.4} fill={MAP_COLORS.sidewalk} opacity={0.85} />
      {/* Curved three-screen backdrop on west edge */}
      <rect x={-70.2} y={-14} width={2.4} height={28} rx={0.8} fill={MAP_COLORS.stageScreen} />
      <rect x={-69.4} y={-9.5} width={1.2} height={19} rx={0.4} fill={MAP_COLORS.stageFace} />
      <rect x={-67.4} y={-19.5} width={2.2} height={7} rx={0.6} transform="rotate(26 -66.3 -16)" fill={MAP_COLORS.stageScreen} />
      <rect x={-67.4} y={12.5} width={2.2} height={7} rx={0.6} transform="rotate(-26 -66.3 16)" fill={MAP_COLORS.stageScreen} />
    </g>

    {/* VIP and diagonal Faculty seating sections (dashed rows, interactive on tap/hover) */}
    <rect x={-43.4} y={-14.6} width={7.8} height={29.2} rx={1} fill={MAP_COLORS.vip} opacity={0.22} />
    <path d={VIP_ROWS_D} fill="none" stroke={MAP_COLORS.vip} strokeWidth={1.3} strokeDasharray="1.1 0.85" />
    <path d={pathD(FACULTY_OUTLINE, true)} fill={MAP_COLORS.faculty} opacity={0.2} />
    <path d={FACULTY_ROWS_D} fill="none" stroke={MAP_COLORS.faculty} strokeWidth={1.1} strokeDasharray="1.1 0.8" />
  </>
);

let pen: CanvasRenderingContext2D | null = null;
function textWidth(text: string, size: number) {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return text.length * size * 0.6;
  pen.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width;
}

/**
 * The stadium as a flat map, styled as a beige-paper sibling of the campus map and built from the same seats
 * and routes as the 3D world: light enough for slow phones and automatic WebGL fallback.
 */
export function StadiumMap2D({ stationId, profile, reducedMotion, onZoneInspect }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [screen, setScreen] = useState<{ width: number; height: number } | null>(null);
  const [hovered, setHovered] = useState<FieldArea | null>(null);
  const [tapped, setTapped] = useState<{ stationId: string; area: FieldArea } | null>(null);

  useLayoutEffect(() => {
    if (!wrap.current) return;
    const observer = new ResizeObserver(([{ contentRect }]) => setScreen({ width: contentRect.width, height: contentRect.height }));
    observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);

  const view = useMemo(() => screen && stadiumMapView(stationId, profile, screen, textWidth), [profile, screen, stationId]);
  const yourZone = view?.seat && profile ? zoneOf(profile) : null;
  const inspected = hovered ?? (tapped?.stationId === stationId ? tapped.area : null);

  const pickAt = (clientX: number, clientY: number): FieldArea | null => {
    if (!view || !svgRef.current) return null;
    const rect = svgRef.current.getBoundingClientRect();
    const mx = (clientX - rect.left - view.offset[0]) / view.scale;
    const mz = (clientY - rect.top - view.offset[1]) / view.scale;
    return zoneAt(mx, mz);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType !== 'mouse') return;
    const found = pickAt(event.clientX, event.clientY);
    setHovered((prev) => (prev?.id === found?.id ? prev : found));
  };

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    const found = pickAt(event.clientX, event.clientY);
    setTapped(found ? { stationId, area: found } : null);
    if (found) onZoneInspect?.();
  };

  const toScreen = (pt: MetrePoint): [number, number] =>
    view ? [view.offset[0] + pt[0] * view.scale, view.offset[1] + pt[1] * view.scale] : [0, 0];

  const inspectedTip = useMemo(() => {
    if (!inspected || !view || !screen) return null;
    const [sx, sy] = [view.offset[0] + inspected.center[0] * view.scale, view.offset[1] + inspected.center[1] * view.scale];
    const lines = inspected.subtitle ? [inspected.name, inspected.subtitle] : [inspected.name];
    const padX = 12;
    const padY = 7;
    const fontSize = Math.max(12, view.textSize - 1);
    const width = Math.max(...lines.map((line) => textWidth(line, fontSize))) + padX * 2;
    const height = lines.length * fontSize * 1.35 + padY * 2;
    const x = Math.max(10, Math.min(screen.width - width - 10, sx - width / 2));
    const y = Math.max(108, sy - height - 14);
    return { lines, x, y, width, height, fontSize };
  }, [inspected, screen, view]);

  const userGender = profile?.gender ?? null;

  return (
    <div ref={wrap} className={styles.wrap} style={{ background: MAP_COLORS.paper }}>
      {view && (
        <svg
          ref={svgRef}
          className={styles.map}
          role="img"
          aria-label={`مخطط الاستاد: ${view.title}`}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHovered(null)}
          onClick={handleClick}
        >
          <g transform={`translate(${view.offset}) scale(${view.scale})`}>
            {ground}

            {/* Graduate seating blocks: soft tint + one dashed chair-row path per block */}
            {seatZones.map((zone) => {
              const color = collegeByCode(zone.collegeCode)?.color ?? BRAND.turquoise;
              const isYours = yourZone !== null && zone.zone === yourZone;
              const isOther = yourZone !== null && zone.zone !== yourZone;
              return (
                <g
                  key={zone.zone}
                  className={styles.block}
                  data-yours={isYours ? 'true' : isOther ? 'false' : undefined}
                  style={{ '--college': color } as CSSProperties}
                >
                  <rect
                    x={zone.x0}
                    y={zone.z0}
                    width={zone.x1 - zone.x0}
                    height={zone.z1 - zone.z0}
                    rx={0.6}
                    className={styles.blockBg}
                  />
                  <path d={ZONE_ROW_PATHS.get(zone.zone) ?? ''} className={styles.blockRows} />
                </g>
              );
            })}

            {/* Crisp outline around the currently tapped or hovered block */}
            {inspected && (
              <path d={pathD(inspected.outline, true)} className={styles.inspectedOutline} />
            )}
          </g>

          {view.routes.map(({ path, wayBack, arrows }) => (
            <g key={path} className={styles.route} data-way-back={wayBack || undefined}>
              <path d={path} strokeWidth={8.5 * view.weight} />
              <path d={path} strokeWidth={5.5 * view.weight} />
              {arrows.map(({ at, degrees }) => (
                <polyline key={`${at}`} points="-2,-3 1.5,0 -2,3" transform={`translate(${at}) rotate(${degrees}) scale(${view.weight})`} />
              ))}
            </g>
          ))}

          {/* Round numbered gate markers (1–4) as on the organizers' map: yours strong, the rest quiet */}
          {STADIUM_GATES.map((gate) => {
            if (gate.isGraduates && stationId === 'after') return null;
            const [gx, gy] = toScreen(gate.at);
            const r = (gate.isGraduates ? 12 : 9.5) * Math.min(1.15, Math.max(0.9, view.weight * 0.85));
            return (
              <g key={gate.id} className={styles.gate} data-yours={gate.isGraduates || undefined} transform={`translate(${gx} ${gy})`}>
                <circle r={r} />
                <text fontSize={Math.round(r * 1.15)}>{gate.id}</text>
              </g>
            );
          })}

          {/* Two stadium exit markers: yours strong, the other quiet */}
          {(['ذكر', 'أنثى'] as const).map((g) => {
            const exit = STADIUM_EXITS[g];
            if (g === 'أنثى' && stationId !== 'after') return null;
            const [ex, ey] = toScreen(exit.outer);
            const isYours = stationId === 'after' && (userGender === null || userGender === g);
            return (
              <g key={g} className={styles.exitMarker} data-yours={isYours || undefined} transform={`translate(${ex} ${ey})`}>
                <circle r={isYours ? 10 : 7.5} />
                <text fontSize={isYours ? 11 : 8.5}>خ</text>
              </g>
            );
          })}
          {view.seat && <circle cx={view.seat[0]} cy={view.seat[1]} r={6 * view.weight} className={styles.seat} />}
          {!reducedMotion &&
            view.walks.map(({ path, seconds }) => (
              <circle key={path} r={4.8 * view.weight} className={styles.walker}>
                <animateMotion dur={`${seconds}s`} repeatCount="indefinite" path={path} />
              </circle>
            ))}

          {view.labels.map(({ anchor, x, y, width, height }) => (
            <line key={`${anchor}`} x1={anchor[0]} y1={anchor[1]} x2={x + width / 2} y2={y + height / 2} className={styles.leader} />
          ))}
          {view.labels.map(({ lines, yours, x, y, width, height }) => (
            <g key={lines.join()} className={styles.label} data-yours={yours || undefined} transform={`translate(${x} ${y})`}>
              <rect width={width} height={height} rx={8} />
              {lines.map((line, i) => (
                <text key={line} x={width / 2} y={(height * (i + 0.5)) / lines.length} fontSize={view.textSize}>
                  {line}
                </text>
              ))}
            </g>
          ))}

          {/* Floating tooltip for the tapped or hovered block */}
          {inspectedTip && (
            <g className={styles.inspectTip} transform={`translate(${inspectedTip.x} ${inspectedTip.y})`}>
              <rect width={inspectedTip.width} height={inspectedTip.height} rx={8} />
              {inspectedTip.lines.map((line, i) => (
                <text
                  key={line}
                  x={inspectedTip.width / 2}
                  y={(inspectedTip.height * (i + 0.5)) / inspectedTip.lines.length}
                  fontSize={i === 0 ? inspectedTip.fontSize : inspectedTip.fontSize - 2}
                  data-sub={i > 0 || undefined}
                >
                  {line}
                </text>
              ))}
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
