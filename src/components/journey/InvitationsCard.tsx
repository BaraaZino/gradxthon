import { CalendarClock, Users } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { factsFor } from '@/lib/facts';
import { bonusOf, isNamed, useGuests } from '@/lib/guests';
import { stationStatus } from '@/lib/journey';
import { formatDay, formatTime, fromRiyadh, timeLeft } from '@/lib/time';
import type { Profile, Station } from '@/lib/types';
import { GuestCardPreview, GuestPager } from './GuestsPanel';
import styles from './InvitationsCard.module.css';
import { MoreBelow } from './MoreBelow';
import { StationHead } from './StationCard';
import cardStyles from './StationCard.module.css';

interface Props {
  station: Station;
  profile: Profile;
  now: number | null;
  isToday: boolean;
}

/** What the card shows: the station itself, one guest's invitation, or the card made for that guest. */
type View = { name: 'station' } | { name: 'guest'; index: number } | { name: 'card'; index: number };

/**
 * Station 4: how many invitations the graduate has, what matters about them, and naming a guest for each. Naming
 * guests and making their cards happen inside this same card, which changes what it shows rather than opening a sheet.
 */
export function InvitationsCard({ station, profile, now, isToday }: Props) {
  const [view, setView] = useState<View>({ name: 'station' });
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Set once the graduate moves between views: the first render neither blurs in nor takes focus.
  const [moved, setMoved] = useState(false);
  const [fact] = factsFor(station, profile);
  const graduate = profile.graduate;
  const { guests } = useGuests(graduate);
  const named = guests.filter(isNamed).length;
  const bonus = bonusOf(station);
  const deadline = station.next_deadline && { ...station.next_deadline, time: fromRiyadh(station.next_deadline.at) };
  const open = now !== null && stationStatus(station, now) === 'open';
  const left = deadline && open ? timeLeft(now, deadline.time) : null;

  // A screen reader follows the change to the new view's heading. Stepping between invitations keeps focus on the arrows.
  const shown = view.name === 'card' ? `card-${view.index}` : view.name;
  useEffect(() => {
    if (moved) headingRef.current?.focus();
  }, [shown, moved]);

  const show = (next: View) => {
    setMoved(true);
    setView(next);
  };
  const back = () => show(view.name === 'card' ? { name: 'guest', index: view.index } : { name: 'station' });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && view.name !== 'station') back();
  };
  // Pick up where the naming stopped: the first invitation without a guest.
  const firstEmpty = Math.max(0, guests.findIndex((guest) => !isNamed(guest)));

  return (
    <article className={`${cardStyles.card} ${styles.card}`} data-card onKeyDown={onKeyDown}>
      {/* A new key for each view replays its blur-in, so the card visibly changes in place. */}
      <div key={view.name} className={styles.view} data-changed={moved || undefined}>
        {view.name === 'guest' && (
          <GuestPager
            station={station}
            profile={profile}
            index={view.index}
            onIndex={(index) => setView({ name: 'guest', index })}
            onCard={(index) => show({ name: 'card', index })}
            onBack={back}
            headingRef={headingRef}
          />
        )}

        {view.name === 'card' && (
          <GuestCardPreview
            key={view.index}
            station={station}
            profile={profile}
            index={view.index}
            onCard={(index) => setView({ name: 'card', index })}
            onBack={back}
            headingRef={headingRef}
          />
        )}

        {view.name === 'station' && (
          <>
            <StationHead station={station} now={now} isToday={isToday} />
            <h2 ref={headingRef} tabIndex={-1} className={`${cardStyles.question} ${styles.question}`}>
              {station.question}
            </h2>

            {fact && graduate && (
              <div className={styles.fact}>
                <strong className={styles.count}>{fact.value}</strong>
                <b>{fact.label}</b>
                <span className={styles.tickets} aria-hidden>
                  {guests.map((_, i) => (
                    <i key={i} />
                  ))}
                  {bonus && Array.from({ length: bonus.count }, (_, i) => <i key={`bonus-${i}`} data-locked />)}
                </span>
                {fact.detail && <small>{fact.detail}</small>}
              </div>
            )}

            {station.important && (
              <section className={`${cardStyles.steps} ${styles.important}`} aria-labelledby={`${station.id}-important`}>
                <h3 id={`${station.id}-important`}>معلومات مهمة</h3>
                <ol>
                  {station.important.map(({ text }) => (
                    <li key={text}>{text}</li>
                  ))}
                </ol>
              </section>
            )}

            <div className={styles.next}>
              {deadline && (
                <p>
                  <CalendarClock size={20} aria-hidden />
                  <span>
                    {deadline.label}
                    {left && <em> · باقي {left}</em>}
                    <strong>
                      {formatDay(deadline.time)}، {formatTime(deadline.time)}
                    </strong>
                  </span>
                </p>
              )}
              {graduate && (
                <button type="button" className={styles.name} onClick={() => show({ name: 'guest', index: firstEmpty })}>
                  <Users size={18} aria-hidden />
                  {named ? `ضيوفي · ${named} من ${guests.length}` : 'سمِّ ضيوفك'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      <MoreBelow />
    </article>
  );
}
