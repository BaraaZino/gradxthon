'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { ArrowRight, Box, ChevronUp, DoorOpen, Flag, LayoutGrid, Map as MapIcon, MapPin, Navigation, Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import {
  collegeBy, collegeName, collegeShort, colleges, digits, graduateText, graduates, groupLabel, marchFor, marchText, meta, num, station, stationText, zoneGroup,
} from '@/lib/ceremony';
import { setLang, strings, useLang } from '@/lib/i18n';
import StadiumMap2D from '@/components/stadium/StadiumMap2D';
import type { StopKind, View } from '@/components/stadium/StadiumScene';
import type { Quality } from '@/components/stadium/Venue';
import s from '@/components/stadium/stadium.module.css';

const StadiumScene = dynamic(() => import('@/components/stadium/StadiumScene'), {
  ssr: false,
  loading: () => <Loading />,
});
function Loading() {
  const { t } = useLang();
  return <div className={s.loading}>{t.loading}</div>;
}

type Mode = View | 'flat';
const VIEWS = [['3d', Box], ['map', MapIcon], ['follow', Navigation], ['flat', LayoutGrid]] as const;

// keep in step with the bottom-sheet media query in stadium.module.css
const isPhone = () => matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)').matches;
function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  return small || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 ? 'low' : 'high';
}
function hasWebGL() {
  if (typeof window === 'undefined') return true;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export default function Page() {
  return <Suspense fallback={<div className={s.page}><div className={s.loading}>{strings('ar').loading}</div></div>}><StadiumPage /></Suspense>;
}

function StadiumPage() {
  const { lang, t } = useLang();
  const asked = useSearchParams().get('g');
  const [webgl] = useState(hasWebGL);
  const [id, setId] = useState(() => (graduates.some((g) => g.graduate_id === asked) ? asked! : graduates[0].graduate_id));
  const [view, setView] = useState<Mode>(() => (webgl ? '3d' : 'flat'));
  const [playing, setPlaying] = useState(false);
  const [phase, setPhase] = useState(0);
  const [stop, setStop] = useState<StopKind | 'pause' | null>(null);
  const [seek, setSeek] = useState({ phase: 0, n: 0 });
  const [open, setOpen] = useState(false); // the bottom sheet on phones
  const [quality] = useState(detectQuality);
  // 'watch': the scene reports if it runs slowly; 'slow': it did, so the 2D map is showing; 'ignore': the user chose 3D anyway
  const [heavy, setHeavy] = useState<'watch' | 'slow' | 'ignore'>('watch');
  const flat = view === 'flat';

  const g = graduates.find((x) => x.graduate_id === id)!;
  const shown = graduateText(g, lang);
  const college = collegeBy(g.college_code);
  const march = marchFor(g);
  const marchLabel = marchText(march.group, march.flags, lang);
  const byCollege = useMemo(() => colleges.map((c) => ({ c, list: graduates.filter((x) => x.college_code === c.code) })), []);
  const seating = stationText('seating', lang), gate = stationText('gate', lang), certificate = stationText('certificate', lang), after = stationText('after', lang);

  const steps = [
    { icon: DoorOpen, title: t.stepEnter(shown.gate), hint: digits(gate.summary, lang) },
    { icon: Flag, title: t.stepMarch, hint: t.stepMarchHint(t.ordinals[march.index], marchLabel.group) },
    { icon: Flag, title: t.stepStage, hint: certificate.steps[2] },
    { icon: MapPin, title: t.stepSeat(num(g.seat_row, lang), num(g.seat_number, lang)), hint: t.stepSeatHint(groupLabel(zoneGroup(g.seat_zone), lang), g.seat_zone) },
    { icon: DoorOpen, title: t.stepExit(shown.exit), hint: after.steps[1] },
  ];

  const reset = () => { setSeek((x) => ({ phase: 0, n: x.n + 1 })); setPhase(0); setStop(null); setPlaying(false); };
  const jump = (p: number) => {
    if (flat) return setPhase(p); // the 2D map has no playback: a step highlights its leg of the route
    setSeek((x) => ({ phase: p, n: x.n + 1 }));
    setStop(null);
    setPlaying(true);
  };
  const pick = (next: string) => { setId(next); reset(); };
  const show = (next: Mode) => {
    if ((next === 'flat') !== flat) reset(); // the 3D scene starts over when it comes back, so the steps do too
    if (next !== 'flat' && heavy === 'slow') setHeavy('ignore');
    setView(next);
  };
  const toggle = () => {
    if (flat) return setPhase((p) => (p + 1) % steps.length);
    if (stop === 'end') return jump(0);
    if (!playing && isPhone() && view !== 'follow') setView('follow'); // the overview is too small to follow on a phone
    setStop(playing ? 'pause' : null);
    setPlaying(!playing);
  };

  const last = phase === steps.length - 1;
  const label = flat
    ? (last ? t.play.restart : t.play.next)
    : playing ? t.play.pause : stop === 'end' ? t.play.again : stop === 'seat' ? t.play.toExit : stop === 'pause' ? t.play.resume : t.play.start;
  const Icon = flat ? (last ? RotateCcw : StepForward) : playing ? Pause : stop === 'end' ? RotateCcw : Play;

  return (
    <main className={s.page}>
      <div className={s.canvas}>
        {flat ? (
          <StadiumMap2D graduate={g} phase={phase} lang={lang}>
            {!webgl && <p className={s.flatNote}>{t.noWebgl}</p>}
            {webgl && heavy === 'slow' && <p className={s.flatNote}>{t.heavy}<button onClick={() => show('3d')}>{t.try3d}</button></p>}
          </StadiumMap2D>
        ) : (
          <StadiumScene
            graduate={g}
            view={view}
            playing={playing}
            seek={seek}
            quality={quality}
            lang={lang}
            onPhase={setPhase}
            onStop={(k) => { setPlaying(false); setStop(k); }}
            onHeavy={heavy === 'watch' ? () => { setHeavy('slow'); show('flat'); } : undefined}
          />
        )}
      </div>

      <Link className={s.brand} href="/"><ArrowRight size={16} strokeWidth={1.75} />{t.appName} <span>{t.classOf} {digits(String(meta.batch), lang)}</span></Link>

      <aside className={s.panel} data-open={open}>
        <button className={s.lang} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} lang={lang === 'ar' ? 'en' : 'ar'} aria-label={t.switchLabel}>{t.switchTo}</button>
        <button className={s.grip} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? t.collapse : t.expand}>
          <i /><ChevronUp size={16} strokeWidth={1.75} />
        </button>

        <div className={s.more}>
          <p className={s.kicker}>{t.station(num(station('seating').order, lang), seating.title)}</p>
          <h1>{seating.question}</h1>
          <p className={s.lead}>{seating.summary}</p>
        </div>

        <label className={s.label} htmlFor="graduate">{t.pickLabel} <small>{t.sample}</small></label>
        <select id="graduate" className={s.select} value={id} onChange={(e) => pick(e.target.value)}>
          {byCollege.map(({ c, list }) => (
            <optgroup key={c.code} label={collegeName(c.code, lang)}>
              {list.map((x) => {
                const o = graduateText(x, lang);
                return <option key={x.graduate_id} value={x.graduate_id}>{o.name} · {o.degree} · {o.major}</option>;
              })}
            </optgroup>
          ))}
        </select>

        <div className={s.card} style={{ ['--c' as string]: college.color }}>
          <div className={s.who}>
            <i />
            <div><strong>{shown.name}</strong><span>{shown.college} · {shown.degree}</span></div>
          </div>
          <dl className={s.facts}>
            <div><dt>{t.facts.zone}</dt><dd>{g.seat_zone}</dd></div>
            <div><dt>{t.facts.seat}</dt><dd>{num(g.seat_row, lang)} · {num(g.seat_number, lang)}</dd></div>
            <div><dt>{t.facts.entry}</dt><dd>{shown.gate}</dd></div>
            <div><dt>{t.facts.exit}</dt><dd>{shown.exit}</dd></div>
          </dl>
        </div>

        <ol className={s.steps}>
          {steps.map((st, i) => (
            <li key={i} className={i === phase ? '' : s.more}>
              <button className={`${s.step} ${i === phase ? s.stepOn : ''} ${i < phase || stop === 'end' ? s.stepDone : ''}`} onClick={() => jump(i)} aria-current={i === phase ? 'step' : undefined}>
                <b>{num(i + 1, lang)}</b>
                <span><strong>{st.title}</strong><small>{st.hint}</small></span>
              </button>
            </li>
          ))}
        </ol>
        <button className={s.play} onClick={toggle}><Icon size={18} strokeWidth={1.75} />{label}</button>

        <section className={`${s.lineup} ${s.more}`} aria-label={t.lineupLabel}>
          <h2 className={s.label}>{t.lineup(marchLabel.group)} <small>{t.graduatesCount(num(march.total, lang))}</small></h2>
          <ol>
            {march.lineup.map((c, i) => (
              <li key={c.code} aria-current={i === march.index ? 'true' : undefined} style={{ ['--c' as string]: c.color }}>
                <b>{num(i + 1, lang)}</b><span>{collegeShort(c.code, lang)}</span><small>{num(c.count, lang)}</small>
              </li>
            ))}
          </ol>
          <p>
            {march.ahead ? <>{t.ahead} <strong>{collegeShort(march.ahead.code, lang)}</strong></> : t.leads}
            {' · '}
            {march.behind ? <>{t.behind} <strong>{collegeShort(march.behind.code, lang)}</strong></> : t.last}
          </p>
          <p className={s.note}>{marchLabel.flags}.</p>
        </section>
      </aside>

      <div className={s.views} role="group" aria-label={t.viewsLabel}>
        {VIEWS.filter(([v]) => webgl || v === 'flat').map(([v, I]) => (
          <button key={v} aria-pressed={view === v} onClick={() => show(v)}>
            <I size={16} strokeWidth={1.75} />{t.views[v]}
          </button>
        ))}
      </div>
      {!flat && <p className={s.hint}>{t.hint}</p>}
    </main>
  );
}
