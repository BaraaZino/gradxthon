'use client';

import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, LocateFixed, Lock, Map as MapIcon, Minus, Plus, ZoomIn } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StadiumViewMode } from '@/components/world/layout';
import { StadiumMap2D } from '@/components/world/StadiumMap2D';
import { collegeByCode, GRADUATE_STATION, phases, shortCollegeName, stations } from '@/lib/data';
import { currentStationIndex } from '@/lib/journey';
import { JourneyMotion } from '@/lib/motion';
import { previewTimeStore, profileStore, useNow, useReducedMotion } from '@/lib/stores';
import { ceremonyStart, formatShortDay, timeLeft } from '@/lib/time';
import type { Profile } from '@/lib/types';
import { DateDialog, StationListDialog } from './Dialogs';
import { GraduateCard } from './GraduateCard';
import styles from './Journey.module.css';
import { RibbonBar } from './RibbonBar';
import { SceneBoundary } from './SceneBoundary';
import { StationCard } from './StationCard';
import { useJourneyPager } from './useJourneyPager';
import { useSceneGestures } from './useSceneGestures';
import { Welcome } from './Welcome';

/** Loaded after the text, so a slow connection can read the page first. */
const World = dynamic(() => import('@/components/world/World'), { ssr: false });

/** Where a graduate lands once their ID is found. Stop 0 is the welcome screen, so station i is stop i + 1. */
const GRADUATE_STOP = stations.findIndex(({ id }) => id === GRADUATE_STATION) + 1;
const STADIUM_STATIONS = new Set(['rehearsal', 'gate', 'seating', 'certificate', 'after']);
/** Stations 8–11 support Google Maps-style free camera with a single recenter button to return to auto-follow. */
const FREE_CAMERA_STATIONS = new Set(['gate', 'seating', 'certificate', 'after']);
/** Stations on the campus map, which can be moved and zoomed. */
const MAP_STATIONS = new Set(['parking', 'buses']);

export function Journey() {
  const [motion] = useState(() => new JourneyMotion());
  const [stadiumView, setStadiumView] = useState<StadiumViewMode>('default');
  const [flatMap, setFlatMap] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
  /** The graduate can tuck the station cards away to see the scene; the choice holds from station to station. */
  const [cardsTucked, setCardsTucked] = useState(false);
  /** Quiet hint on station 9 disappears once the graduate taps a block to inspect its college. */
  const [zoneHintSeen, setZoneHintSeen] = useState(false);
  /** True while the graduate is freely moving the 3D camera on stations 8–11 (shows the single recenter pill). */
  const [freeCamera, setFreeCamera] = useState(false);
  /** Counts the IDs found, so each one sends the camera to station 1 for the celebration. */
  const [arrivals, setArrivals] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDialogElement>(null);
  const dateRef = useRef<HTMLDialogElement>(null);
  const opened = useRef(false);

  const reducedMotion = useReducedMotion();
  const tucked = cardsTucked;
  const profile = profileStore.use();
  const previewTime = previewTimeStore.use();
  const now = useNow();
  const today = now === null ? null : currentStationIndex(stations, now);
  const { mainRef, pullRef, pull, active, flying, goTo } = useJourneyPager(motion, reducedMotion);
  useSceneGestures(rootRef, motion);

  useEffect(() => motion.onFreeCameraChange(setFreeCamera), [motion]);

  const activeStation = active > 0 ? stations[active - 1] : null;
  const activeStationId = activeStation?.id ?? null;
  const onStadium = activeStationId !== null && STADIUM_STATIONS.has(activeStationId);
  const onFreeStadium = activeStationId !== null && FREE_CAMERA_STATIONS.has(activeStationId);
  const onMap = activeStationId !== null && MAP_STATIONS.has(activeStationId) && !sceneFailed;
  const showOsmCredit = onMap || activeStationId === 'gate';
  const effectiveStadiumView: StadiumViewMode = activeStationId === 'seating' && profile ? stadiumView : 'default';
  const showFlatMap = onStadium && (flatMap || sceneFailed);
  const showRecenter = freeCamera && onFreeStadium && !showFlatMap && !flying && !sceneFailed;

  // Stop 0 is the welcome screen, so station i is stop i + 1.
  const goToStation = useCallback((index: number) => goTo(index + 1), [goTo]);

  // Someone who has been here before lands on today's station, or on the one the link names.
  useEffect(() => {
    if (opened.current || today === null) return;
    opened.current = true;
    const linked = stations.findIndex(({ id }) => `#${id}` === location.hash);
    if (profile) goToStation(linked === -1 ? today : linked);
  }, [goToStation, profile, today]);

  // The band's fade continues below the header, behind the cards, so it needs to know where the header ends.
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const observer = new ResizeObserver(() => rootRef.current?.style.setProperty('--header-height', `${header.offsetHeight}px`));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as Element).closest('input, select, dialog')) return;
      // The journey runs right to left, so the left arrow moves forward.
      if (event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'PageDown') goTo(active + 1);
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'PageUp') goTo(active - 1);
      if (event.key.startsWith('Arrow') || event.key.startsWith('Page')) event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, goTo]);

  const toggleStadiumView = (mode: Exclude<StadiumViewMode, 'default'>) => {
    setFlatMap(false);
    motion.resetView();
    setStadiumView((prev) => (prev === mode ? 'default' : mode));
  };

  const identify = (next: Profile) => {
    profileStore.set(next);
    // The confetti waits for the camera to reach the building, where the graduate celebrates too.
    motion.celebrateOnArrival(GRADUATE_STOP);
    setArrivals((count) => count + 1);
  };

  // Once the ID is found the stations are on the page, so the camera can set off for station 1.
  useEffect(() => {
    if (arrivals) goTo(GRADUATE_STOP);
  }, [arrivals, goTo]);

  const changeDate = (time: number | null) => {
    previewTimeStore.set(time);
    goToStation(currentStationIndex(stations, time ?? Date.now()));
  };

  const phase = active === 0 ? 0 : phases.indexOf(stations[active - 1].phase);
  const college = profile && collegeByCode(profile.collegeCode);
  const daysLeft = now === null ? null : timeLeft(now, ceremonyStart);

  return (
    <div ref={rootRef} className={styles.journey} data-phase={phase} data-flying={flying || undefined} data-flat={showFlatMap || undefined}>
      <div className={styles.world} aria-hidden={!showFlatMap}>
        {showFlatMap && (
          <StadiumMap2D
            stationId={activeStationId}
            profile={profile}
            reducedMotion={reducedMotion}
            onZoneInspect={() => setZoneHintSeen(true)}
          />
        )}
        {!showFlatMap && !sceneFailed && (
          <SceneBoundary onFail={() => setSceneFailed(true)}>
            <World
              motion={motion}
              profile={profile}
              stadiumView={effectiveStadiumView}
              reducedMotion={reducedMotion}
              onZoneInspect={() => setZoneHintSeen(true)}
            />
          </SceneBoundary>
        )}
        <div className={styles.fade} />
      </div>

      <header ref={headerRef} className={styles.header}>
        <RibbonBar
          stations={stations}
          active={active - 1}
          today={today}
          locked={!profile}
          onSelect={goToStation}
          onOpenList={() => listRef.current?.showModal()}
        />
        <div className={styles.info}>
          <p>
            {profile ? (
              <>
                {profile.graduate && <strong>{profile.graduate.name}</strong>}
                {college && <span>{shortCollegeName(college.name)}</span>}
              </>
            ) : (
              <span className={styles.locked}>
                <Lock size={14} aria-hidden />
                المحطات مقفلة
              </span>
            )}
          </p>
          {profile ? (
            <button type="button" data-preview={previewTime !== null || undefined} onClick={() => dateRef.current?.showModal()}>
              <CalendarDays size={16} aria-hidden />
              {previewTime !== null && `${formatShortDay(previewTime)}، `}
              {daysLeft ? `باقي ${daysLeft} على الحفل` : 'تغيير اليوم'}
            </button>
          ) : (
            daysLeft && <span className={styles.countdown}>باقي {daysLeft} على الحفل</span>
          )}
        </div>
      </header>

      {showRecenter && (
        <div className={styles.freeCamBar} role="status" data-card>
          <span className={styles.freeCamText}>
            <strong>وضع الاستكشاف الحر</strong>
            <span className={styles.freeCamSub}>اخرج للانتقال بين المحطات</span>
          </span>
          <button
            type="button"
            className={styles.recenterButton}
            aria-label="العودة للحركة التلقائية"
            onClick={() => motion.exitFreeCamera()}
          >
            <LocateFixed size={17} aria-hidden />
            <span>العودة للحركة</span>
          </button>
        </div>
      )}
      {onMap && (
        <div className={styles.mapControls} role="group" aria-label="التحكم في الخريطة">
          <button type="button" aria-label="تكبير الخريطة" onClick={() => motion.zoomBy(0.75)}>
            <Plus size={18} aria-hidden />
          </button>
          <button type="button" aria-label="تصغير الخريطة" onClick={() => motion.zoomBy(1 / 0.75)}>
            <Minus size={18} aria-hidden />
          </button>
          <button type="button" aria-label="إعادة الخريطة إلى مكانها" onClick={() => motion.resetView()}>
            <LocateFixed size={18} aria-hidden />
          </button>
          <p>اسحب لتحريك الخريطة</p>
        </div>
      )}
      {showOsmCredit && (
        <p className={styles.mapCredit}>
          <bdi dir="ltr">© OpenStreetMap contributors</bdi>
        </p>
      )}

      {/* While a pull is under way: how far it has come, and what letting go will do. */}
      <div ref={pullRef} className={styles.pullHint} data-shown={pull ? true : undefined} data-ready={pull?.ready || undefined} aria-hidden>
        {pull && (
          <>
            <span className={styles.pullText}>
              {pull.ready && <Check size={16} aria-hidden />}
              {pull.ready
                ? `${pull.direction > 0 ? 'أفلت للانتقال إلى' : 'أفلت للرجوع إلى'}: ${pull.to === 0 ? 'البداية' : stations[pull.to - 1].title}`
                : `${pull.source === 'wheel' ? 'مرّر' : 'اسحب'} ${pull.direction > 0 ? 'للمحطة التالية' : 'للمحطة السابقة'}`}
            </span>
            <span className={styles.pullBar} />
          </>
        )}
      </div>

      <main ref={mainRef} className={styles.main}>
        <section className={styles.stop}>
          <div className={styles.cardWrap}>
            <Welcome profile={profile} onIdentify={identify} />
          </div>
        </section>
        {/* The stations are only on the page once a graduate is found, so before that nothing can scroll, swipe, tap or link to one. */}
        {profile &&
          stations.map((station, i) => (
            <section key={station.id} id={station.id} className={styles.stop}>
              {station.id === 'seating' && !zoneHintSeen && !tucked && (
                <p className={styles.zoneHint}>اضغط على أي منطقة لترى كليتها</p>
              )}
              <div className={styles.toggleRow} data-card>
                {MAP_STATIONS.has(station.id) && i > 0 && (
                  <button type="button" className={styles.stepButton} onClick={() => goToStation(i - 1)}>
                    <ChevronRight size={18} aria-hidden />
                    السابق
                  </button>
                )}
                <button
                  type="button"
                  className={styles.cardToggle}
                  data-card
                  aria-expanded={!tucked}
                  aria-controls={`${station.id}-card`}
                  onClick={() => setCardsTucked((value) => !value)}
                >
                  {tucked ? (
                    <>
                      <ChevronUp size={18} className={styles.onPhone} aria-hidden />
                      <ChevronLeft size={18} className={styles.onLaptop} aria-hidden />
                      <span className={styles.toggleTitle}>
                        <b>{station.order}</b> {station.title}
                      </span>
                      <span className={styles.toggleAction}>عرض</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown size={18} className={styles.onPhone} aria-hidden />
                      <ChevronRight size={18} className={styles.onLaptop} aria-hidden />
                      <span>
                        إخفاء<span className={styles.toggleWord}> البطاقة</span>
                      </span>
                    </>
                  )}
                </button>
                {MAP_STATIONS.has(station.id) && i < stations.length - 1 && (
                  <button type="button" className={styles.stepButton} onClick={() => goToStation(i + 1)}>
                    التالي
                    <ChevronLeft size={18} aria-hidden />
                  </button>
                )}
                {STADIUM_STATIONS.has(station.id) && !sceneFailed && (
                  <>
                    {station.id === 'seating' && !flatMap && (
                      <>
                        <button
                          type="button"
                          className={styles.toolButton}
                          aria-label="قرّب مقعدي"
                          aria-pressed={effectiveStadiumView === 'seat'}
                          onClick={() => toggleStadiumView('seat')}
                        >
                          <ZoomIn size={16} aria-hidden />
                          <span className={styles.toolLabel}>مقعدي</span>
                        </button>
                        <button
                          type="button"
                          className={styles.toolButton}
                          aria-label="المنصة من مقعدي"
                          aria-pressed={effectiveStadiumView === 'pov'}
                          onClick={() => toggleStadiumView('pov')}
                        >
                          <Eye size={16} aria-hidden />
                          <span className={styles.toolLabel}>المنصة</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className={styles.toolButton}
                      aria-label="مخطط مبسّط"
                      aria-pressed={showFlatMap}
                      onClick={() => setFlatMap((prev) => !prev)}
                    >
                      <MapIcon size={17} aria-hidden />
                      <span className={styles.toolLabel}>المخطط</span>
                    </button>
                  </>
                )}
              </div>
              <div id={`${station.id}-card`} className={styles.cardWrap} data-tucked={tucked || undefined} inert={tucked}>
                {station.id === GRADUATE_STATION ? (
                  <GraduateCard station={station} profile={profile} now={now} onConfirm={() => motion.celebrate()} />
                ) : (
                  <StationCard station={station} profile={profile} now={now} isToday={i === today} />
                )}
              </div>
            </section>
          ))}
      </main>

      <StationListDialog dialogRef={listRef} stations={stations} active={active - 1} now={now} onSelect={goToStation} />
      <DateDialog dialogRef={dateRef} stations={stations} now={now} isPreview={previewTime !== null} onChange={changeDate} />
    </div>
  );
}
