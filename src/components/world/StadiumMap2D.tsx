'use client';

import { useMemo } from 'react';
import { collegeByCode } from '@/lib/data';
import {
  gateArrivalMetres,
  gateToSeatMetres,
  PROCESSION_GATE_M,
  PROCESSION_M,
  processionLoopMetres,
  processionToStageAndBackMetres,
  SE_TUNNEL,
  seatToExitMetres,
  STADIUM_EXITS,
  STADIUM_GATES,
  STADIUM_M,
  SURROUNDINGS_M,
  SW_TUNNEL,
  type MetrePoint,
} from '@/lib/routes';
import { bandLabels, seatOf, seatZones, STAGE_METRES, zoneOf } from '@/lib/seating';
import type { Profile } from '@/lib/types';
import styles from './StadiumMap2D.module.css';

interface Props {
  stationId: string | null;
  profile: Profile | null;
  reducedMotion: boolean;
}

const VB = { x: 162, z: 136 };

const pathD = (pts: MetrePoint[], close = false) =>
  pts.length
    ? `M${pts.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`
    : '';

function ovalPathD(radius: number): string {
  const { straight } = STADIUM_M;
  return `M${-straight} ${-radius} H${straight} A${radius} ${radius} 0 0 1 ${straight} ${radius} H${-straight} A${radius} ${radius} 0 0 1 ${-straight} ${-radius} Z`;
}

function roundedRectD(x0: number, x1: number, z0: number, z1: number, r: number) {
  return `M${x0 + r} ${z0} H${x1 - r} A${r} ${r} 0 0 1 ${x1} ${z0 + r} V${z1 - r} A${r} ${r} 0 0 1 ${x1 - r} ${z1} H${x0 + r} A${r} ${r} 0 0 1 ${x0} ${z1 - r} V${z0 + r} A${r} ${r} 0 0 1 ${x0 + r} ${z0} Z`;
}

const STANDS_RING_D = `${ovalPathD(STADIUM_M.standsOuter)} ${ovalPathD(STADIUM_M.standsInner)}`;
const TRACK_D = ovalPathD(STADIUM_M.trackOuter);
const INFIELD_D = ovalPathD(STADIUM_M.trackInner);
const ROUTE_D = roundedRectD(PROCESSION_M.west, PROCESSION_M.east, PROCESSION_M.north, PROCESSION_M.south, PROCESSION_M.corner);
const STAGE_D = pathD(STAGE_METRES.outline, true);
const SCHOOLS_RD_D = pathD(SURROUNDINGS_M.schoolsRoad);
const WEST_RD_D = pathD(SURROUNDINGS_M.westRoad);

/**
 * Lightweight 2D SVG stadium map drawn from the exact same seating and route data as the 3D world.
 * Serves both as the WebGL error fallback and as an instant low-power view for slower phones.
 */
export function StadiumMap2D({ stationId, profile, reducedMotion }: Props) {
  const yourZone = profile ? zoneOf(profile) : null;
  const seat = useMemo(() => (profile ? seatOf(profile) : null), [profile]);

  const activeRoute = useMemo(() => {
    if (stationId === 'rehearsal') return { pts: processionLoopMetres(), label: 'مسار البروفة' };
    if (stationId === 'gate') return { pts: gateArrivalMetres(), label: 'الطريق من البوابة الشرقية (3)' };
    if (stationId === 'seating') return { pts: gateToSeatMetres(profile), label: 'طريقك من البوابة إلى مقعدك' };
    if (stationId === 'certificate') return { pts: processionToStageAndBackMetres(profile).points, label: 'المسيرة إلى المنصة ثم العودة لمقعدك' };
    if (stationId === 'after') {
      const gender = profile?.gender ?? 'ذكر';
      return { pts: seatToExitMetres(gender, profile), label: `الطريق إلى ${STADIUM_EXITS[gender].name}` };
    }
    return { pts: gateToSeatMetres(profile), label: 'مخطط استاد الجامعة (المبنى 36)' };
  }, [profile, stationId]);

  const routePath = useMemo(() => pathD(activeRoute.pts), [activeRoute.pts]);
  const mapTitle = `مخطط استاد الجامعة المبنى 36: ${activeRoute.label}`;

  return (
    <div className={styles.wrap}>
      <svg className={styles.svg} viewBox={`${-VB.x} ${-VB.z} ${VB.x * 2} ${VB.z * 2}`} role="img" aria-label={mapTitle}>
        <title>{mapTitle}</title>

        {/* Surrounding roads: Schools Rd and Stadium Access Rd */}
        <path d={SCHOOLS_RD_D} fill="none" stroke="#4c5a66" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
        <path d={WEST_RD_D} fill="none" stroke="#4c5a66" strokeWidth={8.5} strokeLinecap="round" strokeLinejoin="round" />
        <path d={SCHOOLS_RD_D} fill="none" stroke="#eef4f0" strokeWidth={0.9} strokeDasharray="4 4" opacity={0.65} />

        {/* Nearby parking lots 60, 54 and 59 */}
        {[SURROUNDINGS_M.parking60, SURROUNDINGS_M.parking54, SURROUNDINGS_M.parking59].map((lot) => (
          <g key={lot.label} transform={`translate(${lot.x} ${lot.z}) rotate(${(-lot.rotationY * 180) / Math.PI})`}>
            <rect x={-lot.width / 2} y={-lot.depth / 2} width={lot.width} height={lot.depth} rx={3} fill="#5c6b77" stroke="#d9ccb1" strokeWidth={1.2} />
            <text y={2} textAnchor="middle" className={styles.lotLabel}>
              {lot.label}
            </text>
          </g>
        ))}

        {/* Stadium bowl, North Main Grandstand, and real SE & SW tunnel cutouts */}
        <path d={STANDS_RING_D} fill="#1f9db0" fillRule="evenodd" stroke="#ebd8b7" strokeWidth={2.2} />
        <rect x={-44} y={-STADIUM_M.standsOuter - 12} width={88} height={13} rx={2.5} fill="#f3dfc0" stroke="#003e51" strokeWidth={1.4} />
        <text x={0} y={-STADIUM_M.standsOuter - 3.5} textAnchor="middle" className={styles.bldgLabel}>
          المدرج الرئيسي (شمال)
        </text>
        {/* SE & SW driveway tunnel corridors */}
        <line x1={SE_TUNNEL.inner[0]} y1={SE_TUNNEL.inner[1]} x2={SE_TUNNEL.outer[0] + 6} y2={SE_TUNNEL.outer[1] + 3} stroke="#e5dac2" strokeWidth={14} />
        <line x1={SW_TUNNEL.inner[0]} y1={SW_TUNNEL.inner[1]} x2={SW_TUNNEL.outer[0] - 6} y2={SW_TUNNEL.outer[1] + 3} stroke="#e5dac2" strokeWidth={14} />

        {/* Running track, infield pitch, and procession loop */}
        <path d={TRACK_D} fill="#ee5a3a" />
        <path d={INFIELD_D} fill="#35a648" />
        <rect x={-52} y={-33.6} width={104} height={67.2} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={0.7} />
        <line x1={0} y1={-33.6} x2={0} y2={33.6} stroke="rgba(255,255,255,0.55)" strokeWidth={0.7} />
        <path d={ROUTE_D} fill="none" stroke="#0a6b80" strokeWidth={4.2} opacity={0.85} />

        {/* Octagonal Stage, VIP (75), and diagonal Faculty (300) areas */}
        <path d={STAGE_D} fill="#003e51" stroke="#ffd23f" strokeWidth={1.2} />
        <text x={-60.5} y={1.5} textAnchor="middle" className={styles.stageLabel}>
          المنصة
        </text>
        <rect x={-43.5} y={-14.5} width={8} height={29} rx={1.2} fill="#ffd23f" opacity={0.88} />
        <polygon points="-41,19 -33,10.5 -22,21 -30,29.5" fill="#fff4dc" opacity={0.88} />

        {/* Procession gate (بوابة المسيرة) */}
        <rect x={PROCESSION_GATE_M[0] - 5} y={PROCESSION_GATE_M[1] - 4} width={10} height={8} rx={1.2} fill="#ffd23f" stroke="#003e51" strokeWidth={0.9} />
        <text x={PROCESSION_GATE_M[0]} y={PROCESSION_GATE_M[1] - 7} textAnchor="middle" className={styles.smallTag}>
          بوابة المسيرة
        </text>

        {/* All 24 graduate seating zones, driven directly from src/data/seating.json */}
        {seatZones.map((zone) => {
          const college = collegeByCode(zone.collegeCode);
          const isMine = zone.zone === yourZone;
          return (
            <rect
              key={zone.zone}
              x={zone.x0}
              y={zone.z0}
              width={zone.x1 - zone.x0}
              height={zone.z1 - zone.z0}
              rx={0.8}
              fill={college?.color ?? '#97a5b9'}
              opacity={yourZone ? (isMine ? 1 : 0.35) : 0.9}
              stroke={isMine ? '#ffd23f' : 'none'}
              strokeWidth={isMine ? 1.8 : 0}
            />
          );
        })}

        {/* Non-overlapping college band labels centered cleanly over each band */}
        {bandLabels.map((band) => (
          <text key={band.id} x={16} y={band.z + 1.5} textAnchor="middle" className={styles.bandLabel}>
            {band.text}
          </text>
        ))}

        {/* Active station route */}
        <path
          d={routePath}
          fill="none"
          stroke="#ffd23f"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="5 3"
          className={reducedMotion ? undefined : styles.animatedRoute}
        />

        {/* Your exact seat pin */}
        {seat && (
          <g transform={`translate(${seat.x} ${seat.z})`}>
            <circle r={4.2} fill="none" stroke="#ffd23f" strokeWidth={1.3} opacity={0.8} />
            <circle r={2.3} fill="#ffd23f" stroke="#002a37" strokeWidth={0.9} />
          </g>
        )}

        {/* Gates 1 to 4 badges */}
        {STADIUM_GATES.map((gate) => (
          <g key={gate.id} transform={`translate(${gate.at[0]} ${gate.at[1]})`}>
            <circle r={6.2} fill={gate.isGraduates ? '#008540' : '#003e51'} stroke="#ffd23f" strokeWidth={1.3} />
            <text y={2.5} textAnchor="middle" className={styles.gateNum}>
              {gate.id}
            </text>
          </g>
        ))}

        {/* Accurate Male (SW) and Female (SE) exit labels */}
        <g transform={`translate(${STADIUM_EXITS.ذكر.outside[0] + 6} ${STADIUM_EXITS.ذكر.outside[1] + 5})`}>
          <rect x={-26} y={-7.5} width={52} height={14} rx={4} fill="#002a37" stroke="#ffd23f" strokeWidth={1} />
          <text y={2} textAnchor="middle" className={styles.exitTag}>
            {STADIUM_EXITS.ذكر.name}
          </text>
        </g>
        <g transform={`translate(${STADIUM_EXITS.أنثى.outside[0] - 8} ${STADIUM_EXITS.أنثى.outside[1] + 10})`}>
          <rect x={-26} y={-7.5} width={52} height={14} rx={4} fill="#002a37" stroke="#ffd23f" strokeWidth={1} />
          <text y={2} textAnchor="middle" className={styles.exitTag}>
            {STADIUM_EXITS.أنثى.name}
          </text>
        </g>
      </svg>
    </div>
  );
}
