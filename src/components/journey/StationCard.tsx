import type { ReactNode } from 'react';
import { Backpack, CalendarClock, Check, ChevronDown, ChevronRight, Ticket, TriangleAlert, X } from 'lucide-react';
import { GoogleMapsLogo } from '@/components/GoogleMapsLogo';
import { mapsLink, stations } from '@/lib/data';
import { factsFor, perkFor, pickedFacts } from '@/lib/facts';
import { arabicList, gateName } from '@/lib/guests';
import { stationStatus } from '@/lib/journey';
import { pickedMarkerStore } from '@/lib/stores';
import { formatDay, formatShortDay, formatTime, fromRiyadh, timeLeft } from '@/lib/time';
import type { Profile, Station } from '@/lib/types';
import { MoreBelow } from './MoreBelow';
import styles from './StationCard.module.css';

interface Props {
  station: Station;
  profile: Profile | null;
  now: number | null;
  isToday: boolean;
  /** Anything this station adds under its answer and date, before the details. */
  children?: ReactNode;
}

/** Where this step stands today. It names the step, so its start date isn't read as the date of the event itself. */
function statusText(station: Station, now: number | null, isToday: boolean) {
  if (now === null || stationStatus(station, now) === 'upcoming') return `تبدأ الخطوة ${formatShortDay(fromRiyadh(station.opens_at))}`;
  if (stationStatus(station, now) === 'closed') return 'خطوة منتهية';
  // When it ends is the deadline below, with its countdown.
  return isToday ? 'الخطوة الحالية' : 'جارية الآن';
}

function List({ items, icon }: { items: string[]; icon: ReactNode }) {
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item}>
          {icon}
          {item}
        </li>
      ))}
    </ul>
  );
}

/** A fold for what only some graduates need at this station, named for what it holds. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.fold}>
      <summary>
        {title}
        <ChevronDown size={18} aria-hidden />
      </summary>
      {children}
    </details>
  );
}

/** The card's top line: where the station sits in the journey, and where its step stands today. */
export function StationHead({ station, now, isToday }: Omit<Props, 'profile'>) {
  const status = now === null ? 'upcoming' : stationStatus(station, now);
  // One countdown at a time: to the step's start until it opens, then to its deadline, further down the card.
  const untilStart = status === 'upcoming' && now !== null ? timeLeft(now, fromRiyadh(station.opens_at)) : null;
  return (
    <div className={styles.head}>
      <p className={styles.place}>
        المحطة {station.order} من {stations.length}
        <span>{station.phase}</span>
      </p>
      <p className={styles.status} data-status={isToday ? 'today' : status}>
        {statusText(station, now, isToday)}
        {untilStart && <span className={styles.count}>بعد {untilStart}</span>}
      </p>
    </div>
  );
}

/**
 * One station, in the order a graduate asks: the answer, the next date, what to do now and what to bring. What only
 * some need, such as the dress code or the guests' gates, folds away under its own name. On a phone the card has half
 * the screen, so the answer and the date come first, where they show without scrolling.
 */
export function StationCard({ station, profile, now, isToday, children }: Props) {
  const picked = pickedMarkerStore.use();
  // A car park or bus stop picked on the map takes the card's answer over, until it is let go.
  const pick = profile ? pickedFacts(station.id, profile.gender, picked?.label) : null;
  const placesName = station.id === 'parking' ? 'المواقف' : 'المحطات';
  const facts = pick ? pick.facts : factsFor(station, profile);
  const perk = perkFor(station, profile);
  const details = profile && (profile.gender === 'ذكر' ? station.male : station.female);
  const deadline = station.next_deadline && { ...station.next_deadline, time: fromRiyadh(station.next_deadline.at) };
  const status = now === null ? 'upcoming' : stationStatus(station, now);
  const left = deadline && status === 'open' && now !== null ? timeLeft(now, deadline.time) : null;

  return (
    <article className={styles.card} data-card>
      <StationHead station={station} now={now} isToday={isToday} />
      <h2 className={styles.question}>{station.question}</h2>

      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map((fact) => (
            <div key={fact.label} className={styles.fact}>
              <dt>{fact.label}</dt>
              <dd>
                {fact.places ? (
                  <>
                    <ul className={styles.chips}>
                      {fact.places.map((place) => (
                        <li key={place.label}>
                          <a href={mapsLink(place)} target="_blank" rel="noreferrer">
                            <GoogleMapsLogo size={15} />
                            {place.label}
                          </a>
                        </li>
                      ))}
                    </ul>
                    <small>اضغط على أيٍّ منها لفتحه في خرائط Google</small>
                  </>
                ) : (
                  fact.value
                )}
                {fact.detail && <small>{fact.detail}</small>}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {pick && (
        <div className={styles.stopActions}>
          <a className={styles.openMaps} href={mapsLink(pick.place)} target="_blank" rel="noreferrer">
            <GoogleMapsLogo size={18} />
            افتح في خرائط Google
          </a>
          <button type="button" onClick={() => pickedMarkerStore.set(null)}>
            <ChevronRight size={18} aria-hidden />
            كل {placesName}
          </button>
        </div>
      )}

      {perk && (
        <p className={styles.perk}>
          <Ticket size={26} aria-hidden />
          {perk}
        </p>
      )}

      {deadline && (
        <p className={styles.deadline}>
          <CalendarClock size={20} aria-hidden />
          <span>
            {deadline.label}
            <strong>
              {formatDay(deadline.time)}، {formatTime(deadline.time)}
            </strong>
          </span>
          {left && <em>باقي {left}</em>}
        </p>
      )}

      {children}

      {station.steps.length > 0 && (
        <section className={styles.steps} aria-labelledby={`${station.id}-steps`}>
          <h3 id={`${station.id}-steps`}>ماذا تفعل</h3>
          <ol>
            {station.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>
      )}

      {station.bring.length > 0 && (
        <div className={styles.bring}>
          <Backpack size={18} aria-hidden />
          <span>أحضر معك</span>
          <ul>
            {station.bring.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {station.note && (
        <p className={styles.warning}>
          <TriangleAlert size={18} aria-hidden />
          {station.note}
        </p>
      )}

      {details?.dress_code && (
        <Fold title="الزي المعتمد">
          <List items={details.dress_code} icon={<Check size={16} aria-hidden />} />
          {details.not_allowed && (
            <>
              <h4>غير مسموح</h4>
              <List items={details.not_allowed} icon={<X size={16} aria-hidden />} />
            </>
          )}
        </Fold>
      )}

      {station.rules && (
        <Fold title="قواعد الدخول">
          <List items={station.rules} icon={<X size={16} aria-hidden />} />
        </Fold>
      )}

      {station.guests && (
        <Fold title="بوابات ضيوفك">
          <dl className={styles.gates}>
            {station.guests.stadium_gates.map((kind) => (
              <div key={kind.kind}>
                <dt>{kind.group}</dt>
                <dd>{gateName(kind)}</dd>
              </div>
            ))}
          </dl>
          <p>يبدأ استقبال الضيوف والفعاليات الساعة {formatTime(fromRiyadh(station.guests.arrival))}.</p>
          <p>
            {station.guests.activities.where}: {arabicList(station.guests.activities.items)}.
          </p>
        </Fold>
      )}
      <MoreBelow />
    </article>
  );
}
