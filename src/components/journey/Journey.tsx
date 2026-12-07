'use client';

import { CalendarDays, LocateFixed, Minus, Plus } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { collegeByCode, phases, shortCollegeName, stations } from '@/lib/data';
import { currentStationIndex } from '@/lib/journey';
import { JourneyMotion } from '@/lib/motion';
import { previewTimeStore, profileStore, useNow, useReducedMotion } from '@/lib/stores';
import { ceremonyStart, formatShortDay, timeLeft } from '@/lib/time';
import type { Profile } from '@/lib/types';
import { DateDialog, StationListDialog } from './Dialogs';
import styles from './Journey.module.css';
import { RibbonBar } from './RibbonBar';
import { SceneBoundary } from './SceneBoundary';
import { StationCard } from './StationCard';
import { useJourneyScroll } from './useJourneyScroll';
import { useSceneGestures } from './useSceneGestures';
import { Welcome } from './Welcome';

/** Loaded after the text, so a slow connection can read the page first. */
const World = dynamic(() => import('@/components/world/World'), { ssr: false });

const GREETING_TIME = 2200;
const MAP_STATIONS = new Set(['parking', 'buses']);

export function Journey() {
  const [motion] = useState(() => new JourneyMotion());
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDialogElement>(null);
  const dateRef = useRef<HTMLDialogElement>(null);
  const openedOnToday = useRef(false);
  const greeting = useRef<ReturnType<typeof setTimeout>>(undefined);

  const reducedMotion = useReducedMotion();
  const profile = profileStore.use();
  const previewTime = previewTimeStore.use();
  const now = useNow();
  const today = now === null ? null : currentStationIndex(stations, now);
  const { mainRef, active, flying, goTo } = useJourneyScroll(motion, reducedMotion);
  useSceneGestures(rootRef, motion);

  // Stop 0 is the welcome screen, so station i is stop i + 1.
  const goToStation = useCallback((index: number) => goTo(index + 1), [goTo]);

  // Someone who has been here before lands on today's station, unless the link names one.
  useEffect(() => {
    if (openedOnToday.current || today === null) return;
    openedOnToday.current = true;
    if (profile && !location.hash) goToStation(today);
  }, [goToStation, profile, today]);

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
    motion.celebrate();
    clearTimeout(greeting.current);
    greeting.current = setTimeout(() => goToStation(today ?? 0), reducedMotion ? 0 : GREETING_TIME);
  };

  const start = () => {
    clearTimeout(greeting.current);
    goToStation(today ?? 0);
  };

  const changeDate = (time: number | null) => {
    previewTimeStore.set(time);
    goToStation(currentStationIndex(stations, time ?? Date.now()));
  };

  const phase = active === 0 ? 0 : phases.indexOf(stations[active - 1].phase);
  // The parking and bus stations show the campus map, which can be moved and zoomed.
  const onMap = active > 0 && MAP_STATIONS.has(stations[active - 1].id);
  const college = profile && collegeByCode(profile.collegeCode);
  const daysLeft = now === null ? null : timeLeft(now, ceremonyStart);

  return (
    <div ref={rootRef} className={styles.journey} data-phase={phase} data-flying={flying || undefined}>
      <div className={styles.world} aria-hidden>
        <SceneBoundary>
          <World motion={motion} profile={profile} reducedMotion={reducedMotion} />
        </SceneBoundary>
      </div>

      <header className={styles.header}>
        <RibbonBar
          stations={stations}
          active={active - 1}
          today={today}
          onSelect={goToStation}
          onOpenList={() => listRef.current?.showModal()}
        />
        <div className={styles.info}>
          <p>
            {college ? (
              <>
                {profile.graduate && <strong>{profile.graduate.name}</strong>}
                <span>{shortCollegeName(college.name)}</span>
              </>
            ) : (
              <strong>رحلة الخريج</strong>
            )}
          </p>
          <button type="button" data-preview={previewTime !== null || undefined} onClick={() => dateRef.current?.showModal()}>
            <CalendarDays size={16} aria-hidden />
            {previewTime !== null && `${formatShortDay(previewTime)}، `}
            {daysLeft ? `باقي ${daysLeft} على الحفل` : 'تغيير اليوم'}
          </button>
        </div>
      </header>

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

      <main ref={mainRef}>
        <section className={styles.stop}>
          <Welcome
            profile={profile}
            todayTitle={today === null ? null : stations[today].title}
            onIdentify={identify}
            onStart={start}
            onForget={() => {
              clearTimeout(greeting.current);
              profileStore.set(null);
            }}
          />
        </section>
        {stations.map((station, i) => (
          <section key={station.id} id={station.id} className={styles.stop}>
            <StationCard station={station} profile={profile} now={now} isToday={i === today} />
          </section>
        ))}
      </main>

      <StationListDialog dialogRef={listRef} stations={stations} active={active - 1} now={now} onSelect={goToStation} />
      <DateDialog dialogRef={dateRef} stations={stations} now={now} isPreview={previewTime !== null} onChange={changeDate} />
    </div>
  );
}
