'use client';

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BUILDING_54_M, CAR_PARK_54_POLY_M, CROSSING_M, NEIGHBOR_BUILDINGS_M, REAL_ROADS_M } from '@/lib/campusCoord';
import { collegeByCode } from '@/lib/data';
import { PROCESSION_M, ROADS_M, SE_TUNNEL, SIDEWALK_M, STADIUM_M, SW_TUNNEL, type MetrePoint } from '@/lib/routes';
import { seatZones, STAGE_METRES, zoneOf } from '@/lib/seating';
import { stadiumMapView } from '@/lib/stadiumMap';
import type { Profile } from '@/lib/types';
import styles from './StadiumMap2D.module.css';

interface Props {
  stationId: string;
  profile: Profile | null;
  reducedMotion: boolean;
}

const pathD = (points: MetrePoint[], close = false) => `M${points.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;

function ovalD(radius: number) {
  const { straight } = STADIUM_M;
  return `M${-straight} ${-radius}H${straight}A${radius} ${radius} 0 0 1 ${straight} ${radius}H${-straight}A${radius} ${radius} 0 0 1 ${-straight} ${-radius}Z`;
}

const { west, east, north, south, corner } = PROCESSION_M;

/** Everything that looks the same at every station, in stadium metres. */
const ground = (
  <>
    {/* Building 54 car park apron */}
    <path d={pathD(CAR_PARK_54_POLY_M, true)} fill="#66737d" opacity={0.55} />
    <g fill="none" stroke="#4c5a66" strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(ROADS_M.schools)} strokeWidth={11} />
      {REAL_ROADS_M.extra.map((road, i) => (
        <path key={i} d={pathD(road.points)} strokeWidth={road.widthM} opacity={0.85} />
      ))}
    </g>
    {/* Perimeter pedestrian sidewalk and branches to gates 1, 2 and 4 */}
    <g fill="none" stroke="#dfd2ba" strokeLinecap="round" strokeLinejoin="round">
      <path d={pathD(SIDEWALK_M.main)} strokeWidth={3.6} />
      {SIDEWALK_M.branches.map((branch, i) => (
        <path key={i} d={pathD(branch)} strokeWidth={3.2} />
      ))}
    </g>
    {/* Pedestrian crossing across Schools Rd */}
    <line
      x1={CROSSING_M.from[0]}
      y1={CROSSING_M.from[1]}
      x2={CROSSING_M.to[0]}
      y2={CROSSING_M.to[1]}
      stroke="#ffffff"
      strokeWidth={7}
      strokeDasharray="2.2 2.2"
    />
    {/* Closed Building 60 & neighbouring blocks in quiet muted stone */}
    {NEIGHBOR_BUILDINGS_M.map((bldg) => (
      <path
        key={bldg.id}
        d={pathD(bldg.outline, true)}
        fill={bldg.isClosedB60 ? '#c4c2bd' : '#d6cab6'}
        stroke="#9b978f"
        strokeWidth={1}
      />
    ))}
    {/* Real Building 54 (gathering hall) */}
    <path d={pathD(BUILDING_54_M.corners, true)} fill="#e6cfa4" stroke="var(--deep)" strokeWidth={1.8} />
    <path d={`${ovalD(STADIUM_M.standsOuter)}${ovalD(STADIUM_M.standsInner)}`} fill="var(--blue)" fillRule="evenodd" stroke="var(--sand)" strokeWidth={1.6} />
    <rect x={-44} y={-STADIUM_M.standsOuter - 12} width={88} height={13} rx={2.5} fill="var(--sand)" />
    {/* The two openings people walk through */}
    {[SE_TUNNEL, SW_TUNNEL].map(({ end, inner, outer }) => (
      <line key={end} x1={inner[0]} y1={inner[1]} x2={outer[0]} y2={outer[1]} stroke="var(--beige)" strokeWidth={13} strokeLinecap="square" />
    ))}
    <path d={ovalD(STADIUM_M.standsInner)} fill="var(--beige)" />
    <path d={ovalD(STADIUM_M.trackOuter)} fill="#bf6248" />
    <rect x={west} y={north} width={east - west} height={south - north} rx={corner} fill="#2a8c4e" stroke="var(--turquoise)" strokeWidth={5.6} />
    <path d={pathD(STAGE_METRES.outline, true)} fill="var(--deep)" />
    {/* VIP and faculty seats */}
    <path d="M-43.5 -14.5h8v29h-8zM-41 19l8 -8.5l11 10.5l-8 8.5z" fill="var(--beige)" opacity={0.75} />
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
 * The stadium as a flat map, from the same seats and routes as the 3D world: a light view for slow phones,
 * and what the stadium stations show when 3D can't run. What each station shows is in `src/lib/stadiumMap.ts`.
 */
export function StadiumMap2D({ stationId, profile, reducedMotion }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<{ width: number; height: number } | null>(null);

  useLayoutEffect(() => {
    if (!wrap.current) return;
    const observer = new ResizeObserver(([{ contentRect }]) => setScreen({ width: contentRect.width, height: contentRect.height }));
    observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);

  const view = useMemo(() => screen && stadiumMapView(stationId, profile, screen, textWidth), [profile, screen, stationId]);
  const yourZone = view?.seat && profile ? zoneOf(profile) : null;

  return (
    <div ref={wrap} className={styles.wrap}>
      {view && (
        <svg className={styles.map} role="img" aria-label={`مخطط الاستاد: ${view.title}`}>
          <g transform={`translate(${view.offset}) scale(${view.scale})`}>
            {ground}
            {seatZones.map(({ zone, collegeCode, x0, x1, z0, z1 }) => (
              <rect
                key={zone}
                x={x0}
                y={z0}
                width={x1 - x0}
                height={z1 - z0}
                rx={0.5}
                className={styles.block}
                data-yours={yourZone ? zone === yourZone : undefined}
                style={{ '--college': collegeByCode(collegeCode)?.color } as CSSProperties}
              />
            ))}
          </g>

          {view.routes.map(({ path, wayBack, arrows }) => (
            <g key={path} className={styles.route} data-way-back={wayBack || undefined}>
              <path d={path} strokeWidth={9 * view.weight} />
              <path d={path} strokeWidth={6 * view.weight} />
              {arrows.map(({ at, degrees }) => (
                <polyline key={`${at}`} points="-2,-3 1.5,0 -2,3" transform={`translate(${at}) rotate(${degrees}) scale(${view.weight})`} />
              ))}
            </g>
          ))}
          {view.seat && <circle cx={view.seat[0]} cy={view.seat[1]} r={6 * view.weight} className={styles.seat} />}
          {!reducedMotion &&
            view.walks.map(({ path, seconds }) => (
              <circle key={path} r={5 * view.weight} className={styles.walker}>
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
        </svg>
      )}
    </div>
  );
}
