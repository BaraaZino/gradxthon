'use client';

import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, DoorClosed, DoorOpen, Eye, LocateFixed, Lock, Map as MapIcon, Minus, Plus, ZoomIn } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StadiumViewMode } from '@/components/world/layout';
import { StadiumMap2D } from '@/components/world/StadiumMap2D';
import { collegeByCode, GOWN_ROOM_STATION, GRADUATE_STATION, INVITATIONS_STATION, phases, satinOf, shortCollegeName, stations, wardrobeOf } from '@/lib/data';
import { currentStationIndex } from '@/lib/journey';
import { JourneyMotion } from '@/lib/motion';
import { movedStationsStore, previewTimeStore, profileStore, ribbonTipStore, useNow, useReducedMotion } from '@/lib/stores';
import { ceremonyStart, formatShortDay, timeLeft } from '@/lib/time';
import type { Piece, Profile } from '@/lib/types';
import { DateDialog, StationListDialog } from './Dialogs';
import { GraduateCard } from './GraduateCard';
import { InvitationsCard } from './InvitationsCard';
import styles from './Journey.module.css';
import { LockerPieces } from './LockerPieces';
import { RibbonBar } from './RibbonBar';
import { RibbonTip } from './RibbonTip';
import { SceneBoundary } from './SceneBoundary';
import { StationCard } from './StationCard';
import { useJourneyPager } from './useJourneyPager';
import { useSceneGestures } from './useSceneGestures';
import { Welcome } from './Welcome';

/** Loaded after the text, so a slow connection can read the page first. */
const World = dynamic(() => import('@/components/world/World'), { ssr: false });
const WelcomeRoom = dynamic(() => import('@/components/world/WelcomeRoom'), { ssr: false });

/** Where a graduate lands once their ID is found. Stop 0 is the welcome screen, so station i is stop i + 1. */
const GRADUATE_STOP = stations.findIndex(({ id }) => id === GRADUATE_STATION) + 1;
const STADIUM_STATIONS = new Set(['rehearsal', 'gate', 'seating', 'certificate', 'after']);
/** Stations 8–11 support Google Maps-style free camera with a single recenter button to return to auto-follow. */
const FREE_CAMERA_STATIONS = new Set(['gate', 'seating', 'certificate', 'after']);
/** Stations on the campus map, which can be moved and zoomed. */
const MAP_STATIONS = new Set(['parking', 'buses']);
/** Where a drag moves the view, so buttons above the card lead to the next and previous stations. */
const STEP_BUTTON_STATIONS = new Set([...MAP_STATIONS, ...FREE_CAMERA_STATIONS]);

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
  /**
   * The campus world loads behind the welcome room as soon as the graduate reaches for the form, so its pre-drawn cut
   * frame is ready before the entrance reaches the cut.
   */
  const [warm, setWarm] = useState(false);
  /** Heavy later-station scenes (CampusBoard 2048px map, Stadium + 2,986 seats) mount after the landing entrance settles so 0 -> 1 never hitches. */
  const [allScenesReady, setAllScenesReady] = useState(false);
  /** Station 3 takes you into the gown room. This is set while you have stepped back out to see the building. */
  const [leftRoom, setLeftRoom] = useState(false);
  /** The piece in your locker the camera has come up to, if any. */
  const [focus, setFocus] = useState<Piece | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const fadeBandRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDialogElement>(null);
  const dateRef = useRef<HTMLDialogElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const worldReadyRef = useRef(false);
  const canCrossCutRef = useRef(false);

  const reducedMotion = useReducedMotion();
  const tucked = cardsTucked;
  const profile = profileStore.use();
  const previewTime = previewTimeStore.use();
  const now = useNow();
  const today = now === null ? null : currentStationIndex(stations, now);

  useEffect(() => motion.onFreeCameraChange(setFreeCamera), [motion]);

  // If 3D fails or reduced motion is on, never hold at the cut; otherwise wait for World's first cut frame.
  useEffect(() => {
    canCrossCutRef.current = worldReadyRef.current || sceneFailed || reducedMotion;
  }, [sceneFailed, reducedMotion]);

  const onWorldReady = useCallback(() => {
    worldReadyRef.current = true;
    canCrossCutRef.current = true;
  }, []);

  const { mainRef, pullRef, pull, active, flying, goTo } = useJourneyPager(motion, reducedMotion, {
    headerRef,
    fadeRef: fadeBandRef,
    canCrossCutRef,
  });
  useSceneGestures(rootRef, motion);
  const movedStations = movedStationsStore.use();
  const ribbonTipSeen = ribbonTipStore.use();
  const lastStop = useRef(active);

  const intro = active === 0;
  const keepRoom = reducedMotion ? active === 0 : active <= 1;
  const loadAllScenes = allScenesReady || flying || active >= 2 || reducedMotion;

  // Once the user arrives on Station 1, wait for the landing glide to finish (~1.8s past active=1) before mounting later scenes.
  useEffect(() => {
    if (allScenesReady || active === 0) return;
    if (flying || active >= 2 || reducedMotion) return;
    const timer = setTimeout(() => setAllScenesReady(true), 1900);
    return () => clearTimeout(timer);
  }, [active, allScenesReady, flying, reducedMotion]);
  const activeStation = active > 0 ? stations[active - 1] : null;
  const activeStationId = activeStation?.id ?? null;
  const onStadium = activeStationId !== null && STADIUM_STATIONS.has(activeStationId);
  const onFreeStadium = activeStationId !== null && FREE_CAMERA_STATIONS.has(activeStationId);
  const onMap = activeStationId !== null && MAP_STATIONS.has(activeStationId) && !sceneFailed;
  const showOsmCredit = onMap || activeStationId === 'gate';
  const effectiveStadiumView: StadiumViewMode = activeStationId === 'seating' && profile ? stadiumView : 'default';
  const showFlatMap = onStadium && (flatMap || sceneFailed);
  const showRecenter = freeCamera && onFreeStadium && !showFlatMap && !flying && !sceneFailed;
  /**
   * Until someone has moved from one station to another, a cue says the journey goes on below. Not on the last station,
   * nor on the campus map, where a drag moves the map and its own buttons step on.
   * Until this graduate has used the top bar once, a tip under it says what it does. One hint at a time, so it waits
   * for the swipe cue to be done with and hides while the free-camera banner occupies the top of the viewport.
   */
  const tipKey = profile ? (profile.graduate?.graduate_id ?? 'guest') : null;
  const showRibbonTip = tipKey !== null && active > 0 && movedStations === true && !ribbonTipSeen?.includes(tipKey) && !showRecenter;
  const showSwipeCue =
    movedStations !== true && activeStation !== null && active < stations.length && !MAP_STATIONS.has(activeStation.id) && !flying && !pull && !freeCamera;
  const atGownRoom = activeStationId === GOWN_ROOM_STATION && profile !== null && !sceneFailed;
  // Coming back to station 3 always takes you in again, to the whole locker.
  if (leftRoom && !atGownRoom) setLeftRoom(false);
  const inRoom = atGownRoom && !leftRoom;
  if (focus && !inRoom) setFocus(null);
  /** Choosing a piece from outside walks you in to it. */
  const focusOn = useCallback((piece: Piece | null) => {
    if (piece) setLeftRoom(false);
    setFocus(piece);
  }, []);

  // Stop 0 is the welcome screen, so station i is stop i + 1.
  const goToStation = useCallback((index: number) => goTo(index + 1), [goTo]);
  /** Leaves the free camera first, so the trip starts from the station's own view. */
  const stepTo = (index: number) => {
    motion.exitFreeCamera();
    goToStation(index);
  };

  // Moving from one station to another, by any means, shows the journey goes on, so the cue isn't needed again.
  useEffect(() => {
    if (lastStop.current > 0 && active > 0 && active !== lastStop.current) movedStationsStore.set(true);
    lastStop.current = active;
  }, [active]);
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

  const ribbonUsed = () => {
    const seen = ribbonTipStore.read() ?? [];
    if (tipKey && !seen.includes(tipKey)) ribbonTipStore.set([...seen, tipKey]);
  };

  const toggleRoom = () => {
    motion.resetView();
    setLeftRoom((left) => !left);
  };

  const toggleStadiumView = (mode: Exclude<StadiumViewMode, 'default'>) => {
    setFlatMap(false);
    motion.resetView();
    setStadiumView((prev) => (prev === mode ? 'default' : mode));
  };

  const identify = (next: Profile) => {
    const studentId = next.graduate?.student_id;
    const returning = studentId !== undefined && profile?.graduate?.student_id === studentId;
    setWarm(true);
    profileStore.set(next);
    // Someone coming back goes on to today's station, or to the one the link names.
    if (returning) {
      const linked = stations.findIndex(({ id }) => `#${id}` === location.hash);
      goToStation(linked === -1 ? (today ?? 0) : linked);
      return;
    }
    // The confetti waits for the camera to reach the building, where the graduate celebrates too.
    motion.celebrateOnArrival(GRADUATE_STOP);
    setArrivals((count) => count + 1);
  };

  // Once the ID is found the stations are on the page, so the camera can set off for station 1.
  useEffect(() => {
    if (arrivals) goTo(GRADUATE_STOP);
  }, [arrivals, goTo]);

  // Preload and mount the 3D world right after the landing room's first paint so its cut frame is already ready before ابدأ.
  useEffect(() => {
    void import('@/components/world/World');
    const frame = requestAnimationFrame(() => setWarm(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const changeDate = (time: number | null) => {
    previewTimeStore.set(time);
    goToStation(currentStationIndex(stations, time ?? Date.now()));
  };

  const phase = active === 0 ? 0 : phases.indexOf(stations[active - 1].phase);
  const college = profile && collegeByCode(profile.collegeCode);
  const daysLeft = now === null ? null : timeLeft(now, ceremonyStart);

  return (
    <div
      ref={rootRef}
      onFocusCapture={() => setWarm(true)}
      onPointerDownCapture={() => setWarm(true)}
      className={styles.journey} data-phase={phase} data-flying={flying || undefined} data-flat={showFlatMap || undefined} data-intro={intro || undefined}>
      <div className={styles.world} aria-hidden={!showFlatMap}>
        {showFlatMap && (
          <StadiumMap2D
            stationId={activeStationId}
            profile={profile}
            reducedMotion={reducedMotion}
            onZoneInspect={() => setZoneHintSeen(true)}
          />
        )}
        {(profile || warm) && !showFlatMap && !sceneFailed && (
          <SceneBoundary onFail={() => setSceneFailed(true)}>
            <World
              motion={motion}
              profile={profile}
              stadiumView={effectiveStadiumView}
              reducedMotion={reducedMotion}
              onZoneInspect={() => setZoneHintSeen(true)}
              paused={intro && !reducedMotion}
              loadAllScenes={loadAllScenes}
              onReady={onWorldReady}
              gownRoom={{ inside: inRoom, focus }}
              onFocus={focusOn}
            />
          </SceneBoundary>
        )}
        <div ref={fadeBandRef} className={styles.fade} />
      </div>

      {keepRoom && (
        <div ref={roomRef} className={styles.welcomeRoom} data-no-page data-parked={!intro || undefined} aria-hidden>
          <div className={styles.welcomeScene}>
            <SceneBoundary onFail={() => {}}>
              <WelcomeRoom motion={motion} reducedMotion={reducedMotion} roomRef={roomRef} satin={satinOf(profile)} />
            </SceneBoundary>
          </div>
        </div>
      )}

      <header ref={headerRef} className={styles.header}>
        <RibbonBar
          stations={stations}
          active={active - 1}
          today={today}
          locked={!profile}
          onSelect={(index) => {
            ribbonUsed();
            goToStation(index);
          }}
          onOpenList={() => {
            ribbonUsed();
            listRef.current?.showModal();
          }}
        />
        {profile && <RibbonTip open={showRibbonTip} active={active} onClose={ribbonUsed} />}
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
            {/* Keyed by the graduate, so a returning one finds their ID already filled in once it loads from storage. */}
            <Welcome key={profile?.graduate?.student_id ?? 'new'} profile={profile} onIdentify={identify} />
          </div>
        </section>
        {/* The stations are only on the page once a graduate is found, so before that nothing can scroll, swipe, tap or link to one. */}
        {profile &&
          stations.map((station, i) => (
            <section key={station.id} id={station.id} className={styles.stop}>
              {showSwipeCue && i === active - 1 && (
                <div className={styles.cueSlot}>
                  <button type="button" className={styles.swipeCue} onClick={() => goTo(active + 1)}>
                    <span className={styles.onTouch}>
                      <ChevronUp size={18} aria-hidden />
                      اسحب للأعلى للمحطة التالية
                    </span>
                    <span className={styles.onPointer}>
                      مرّر للأسفل للمحطة التالية
                      <ChevronDown size={18} aria-hidden />
                    </span>
                  </button>
                </div>
              )}
              {station.id === 'seating' && !zoneHintSeen && !tucked && !showSwipeCue && !showRibbonTip && (
                <p className={styles.zoneHint}>اضغط على أي منطقة لترى كليتها</p>
              )}
              <div className={styles.toggleRow} data-card>
                <div className={styles.steps}>
                  {station.id === GOWN_ROOM_STATION &&
                    atGownRoom &&
                    !flying &&
                    (focus ? (
                      <button type="button" className={styles.stepButton} aria-label="رجوع إلى الخزانة كاملة" onClick={() => setFocus(null)}>
                        <ChevronRight size={18} aria-hidden />
                        رجوع
                      </button>
                    ) : (
                      <button type="button" className={styles.stepButton} data-call={!inRoom || undefined} onClick={toggleRoom}>
                        {inRoom ? <DoorClosed size={17} aria-hidden /> : <DoorOpen size={17} aria-hidden />}
                        {inRoom ? 'اخرج من الغرفة' : 'ادخل غرفة الاستلام'}
                      </button>
                    ))}
                  {STEP_BUTTON_STATIONS.has(station.id) && i > 0 && (
                    <button type="button" className={styles.stepButton} onClick={() => stepTo(i - 1)}>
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
                  {STEP_BUTTON_STATIONS.has(station.id) && i < stations.length - 1 && (
                    <button type="button" className={styles.stepButton} onClick={() => stepTo(i + 1)}>
                      التالي
                      <ChevronLeft size={18} aria-hidden />
                    </button>
                  )}
                </div>
                {STADIUM_STATIONS.has(station.id) && !sceneFailed && (
                  <div className={styles.stadiumTools}>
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
                  </div>
                )}
              </div>
              <div id={`${station.id}-card`} className={styles.cardWrap} data-tucked={tucked || undefined} inert={tucked}>
                {station.id === GRADUATE_STATION ? (
                  <GraduateCard station={station} profile={profile} now={now} onConfirm={() => motion.celebrate()} />
                ) : station.id === INVITATIONS_STATION ? (
                  <InvitationsCard station={station} profile={profile} now={now} isToday={i === today} />
                ) : station.id === GOWN_ROOM_STATION ? (
                  <StationCard station={station} profile={profile} now={now} isToday={i === today}>
                    <LockerPieces profile={profile} pieces={wardrobeOf(profile.gender)} focus={focus} onFocus={focusOn} reducedMotion={reducedMotion} />
                  </StationCard>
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
