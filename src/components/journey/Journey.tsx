'use client';

import { CalendarDays, Lock } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useJourneyScroll } from './useJourneyScroll';
import { useSceneGestures } from './useSceneGestures';
import { Welcome } from './Welcome';

/** Loaded after the text, so a slow connection can read the page first. */
const World = dynamic(() => import('@/components/world/World'), { ssr: false });

/** Where a graduate lands once their ID is found. Stop 0 is the welcome screen, so station i is stop i + 1. */
const GRADUATE_STOP = stations.findIndex(({ id }) => id === GRADUATE_STATION) + 1;

export function Journey() {
  const [motion] = useState(() => new JourneyMotion());
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDialogElement>(null);
  const dateRef = useRef<HTMLDialogElement>(null);
  /** Counts the IDs found, so each one sends the camera to station 1 for the celebration. */
  const [arrivals, setArrivals] = useState(0);

  const reducedMotion = useReducedMotion();
  /** Set only once a student ID is found, and forgotten on reload, so every visit starts at the ID check. */
  const profile = profileStore.use();
  const previewTime = previewTimeStore.use();
  const now = useNow();
  const today = now === null ? null : currentStationIndex(stations, now);
  const { mainRef, active, flying, goTo } = useJourneyScroll(motion, reducedMotion);
  useSceneGestures(rootRef, motion);

  // Stop 0 is the welcome screen, so station i is stop i + 1.
  const goToStation = useCallback((index: number) => goTo(index + 1), [goTo]);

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
      if (event.key === 'ArrowLeft') goTo(active + 1);
      if (event.key === 'ArrowRight') goTo(active - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, goTo]);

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
    <div ref={rootRef} className={styles.journey} data-phase={phase} data-flying={flying || undefined}>
      <div className={styles.world} aria-hidden>
        <SceneBoundary>
          <World motion={motion} profile={profile} reducedMotion={reducedMotion} />
        </SceneBoundary>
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

      <main ref={mainRef}>
        <section className={styles.stop}>
          <Welcome profile={profile} onIdentify={identify} />
        </section>
        {/* The stations are only on the page once a graduate is found, so before that nothing can scroll, swipe, tap or link to one. */}
        {profile &&
          stations.map((station, i) => (
            <section key={station.id} id={station.id} className={styles.stop}>
              {station.id === GRADUATE_STATION ? (
                <GraduateCard station={station} profile={profile} now={now} onConfirm={() => motion.celebrate()} />
              ) : (
                <StationCard station={station} profile={profile} now={now} isToday={i === today} />
              )}
            </section>
          ))}
      </main>

      <StationListDialog dialogRef={listRef} stations={stations} active={active - 1} now={now} onSelect={goToStation} />
      <DateDialog dialogRef={dateRef} stations={stations} now={now} isPreview={previewTime !== null} onChange={changeDate} />
    </div>
  );
}
