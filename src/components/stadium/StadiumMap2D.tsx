'use client';

// The simple fallback: a flat SVG plan drawn from the same layout and data as the 3D scene, with no WebGL.
// Used when the device has no WebGL, when the 3D scene runs too slowly, or when the user picks it.
import { useMemo, type ReactNode } from 'react';
import { collegeBy, digits, exitIndex, exitName, type Graduate, type Lang } from '@/lib/ceremony';
import { strings } from '@/lib/i18n';
import {
  EXITS, GATES, PITCH, ROUTE, STAGE_OUTLINE, TRACK, bowlLoop, bowlPoint, buildSeating, pinsFor, tripFor, zoneLabels, type Vec,
} from '@/lib/stadium-layout';
import s from './stadium.module.css';

const SEATING = buildSeating();
const VB = { x: 110, z: 72 }; // half extents of the drawing in metres: the stands' front edge plus a margin
/** where a point of the ground plane sits inside the map box, for the HTML labels drawn over the SVG */
const place = ([x, , z]: Vec) => ({ left: `${((x + VB.x) / (2 * VB.x)) * 100}%`, top: `${((z + VB.z) / (2 * VB.z)) * 100}%` });
const line = (pts: Vec[], close = false) => `M${pts.map(([x, , z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;
const box = (x0: number, x1: number, z0: number, z1: number, r: number) =>
  `M${x0 + r} ${z0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${z0 + r}V${z1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${z1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${z1 - r}V${z0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${z0}Z`;
const STANDS = `${line(bowlLoop(14), true)}${line(bowlLoop(0), true)}`;
const BLOCK = {
  x0: Math.min(...SEATING.zones.map((z) => z.x0)) - 1, x1: Math.max(...SEATING.zones.map((z) => z.x1)) + 1,
  z0: Math.min(...SEATING.zones.map((z) => z.z0)) - 1, z1: Math.max(...SEATING.zones.map((z) => z.z1)) + 1,
};

export default function StadiumMap2D({ graduate, phase, lang, children }: { graduate: Graduate; phase: number; lang: Lang; children?: ReactNode }) {
  const { walk, zone, at } = useMemo(() => tripFor(SEATING, graduate), [graduate]);
  const legs = useMemo(() => walk.starts.map((st, i) => line(walk.pts.slice(st, (walk.starts[i + 1] ?? walk.pts.length - 1) + 1))), [walk]);
  const labels = useMemo(() => zoneLabels(SEATING, lang), [lang]);
  const pins = pinsFor(graduate, at, zone.code, lang);
  const mine = exitIndex(graduate.stadium_exit);
  const t = strings(lang);

  return (
    <div className={s.flat}>
      {children}
      <div className={s.flatBox}>
        <div className={s.flatMap}>
          <svg viewBox={`${-VB.x} ${-VB.z} ${2 * VB.x} ${2 * VB.z}`} role="img" aria-label={t.mapLabel}>
            <path d={STANDS} fill="#e3e5ea" fillRule="evenodd" />
            <path d={line(bowlLoop(0), true)} fill="none" stroke="#c6a41a" strokeWidth={0.5} />
            <path d={box(-TRACK.outer.hx, TRACK.outer.hx, -TRACK.outer.hz, TRACK.outer.hz, TRACK.outer.r)} fill="#cf8a70" />
            <path d={box(-TRACK.inner.hx, TRACK.inner.hx, -TRACK.inner.hz, TRACK.inner.hz, TRACK.inner.r)} fill="#78ad84" />
            <rect x={-PITCH.hx} y={-PITCH.hz} width={PITCH.hx * 2} height={PITCH.hz * 2} fill="none" stroke="rgba(255,255,255,.7)" strokeWidth={0.3} />
            <path d={box(ROUTE.x0, ROUTE.x1, ROUTE.z0, ROUTE.z1, ROUTE.r)} fill="none" stroke="#003e51" strokeWidth={2.6} opacity={0.85} />
            <polygon points={STAGE_OUTLINE.map((p) => p.join(' ')).join(' ')} fill="#003e51" stroke="#dac961" strokeWidth={0.5} />
            <rect x={BLOCK.x0} y={BLOCK.z0} width={BLOCK.x1 - BLOCK.x0} height={BLOCK.z1 - BLOCK.z0} rx={1} fill="#ffffff" opacity={0.92} />
            {SEATING.zones.map((z) => (
              <rect
                key={z.code}
                x={z.x0} y={z.z0} width={z.x1 - z.x0} height={z.z1 - z.z0} rx={0.4}
                fill={collegeBy(z.college).color}
                opacity={z === zone ? 1 : 0.35}
                stroke={z === zone ? '#373938' : 'none'} strokeWidth={0.8}
              />
            ))}
            {legs.map((d, i) => (
              <path
                key={i} d={d} fill="none" strokeLinecap="round" strokeLinejoin="round"
                className={i === phase ? s.flatNow : undefined}
                stroke={i < phase ? '#008540' : i === phase ? '#003e51' : '#7d838a'}
                strokeWidth={i === phase ? 1.4 : 0.9}
                strokeDasharray={i < phase ? undefined : '2.4 1.6'}
                opacity={i <= phase ? 1 : 0.45}
              />
            ))}
            <circle cx={at.x} cy={at.z} r={1.6} fill="#dac961" stroke="#373938" strokeWidth={0.4} />
            <circle key={phase} r={1.7} className={s.flatDot}>
              <animateMotion dur="5s" repeatCount={3} fill="freeze" path={legs[phase]} />
            </circle>
          </svg>
          {labels.map((l) => (
            <div key={l.text} className={`${s.at} ${s.tag}`} style={{ ...place([BLOCK.x0 - 1, 0, l.at[2]]), translate: '-100% -50%', ['--c' as string]: l.color }}>{l.text}</div>
          ))}
          {GATES.map((g) => (
            <div key={g.id} className={`${s.at} ${s.gateBadge}`} style={place(bowlPoint(g.deg, 3))}>{digits(String(g.id), lang)}</div>
          ))}
          {EXITS.map((e, i) => i !== mine && (
            <div key={i} className={`${s.at} ${s.exitBadge}`} style={place(bowlPoint(e.deg, 3))}>{exitName(i, lang)}</div>
          ))}
          {pins.map((p, i) => (
            <div key={i} className={s.at} style={place(p.at)}>
              {/* other stops shrink to their number so the plan stays readable; the seat keeps its name */}
              <div className={`${s.pin} ${i === phase ? s.pinOn : ''} ${i === 3 ? s.pinSeat : ''} ${i === phase || i === 3 ? '' : s.pinDot}`}>
                <b>{digits(String(i + 1), lang)}</b>{(i === phase || i === 3) && p.text}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
