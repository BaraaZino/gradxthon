import { CalendarClock, ChevronDown, ChevronRight, X } from 'lucide-react';
import { GoogleMapsLogo } from '@/components/GoogleMapsLogo';
import { mapsLink } from '@/lib/data';
import { cleanCopy, factsFor, pickedFacts, placesOn } from '@/lib/facts';
import { stationStatus } from '@/lib/journey';
import { pickedMarkerStore } from '@/lib/stores';
import { formatDay, formatShortDay, formatTime, fromRiyadh, timeLeft } from '@/lib/time';
import type { Profile, Station } from '@/lib/types';
import styles from './StationCard.module.css';

interface Props {
  station: Station;
  profile: Profile | null;
  now: number | null;
  isToday: boolean;
}

function statusText(station: Station, now: number | null, isToday: boolean) {
  if (now === null || stationStatus(station, now) === 'upcoming') return `تفتح ${formatShortDay(fromRiyadh(station.opens_at))}`;
  if (stationStatus(station, now) === 'closed') return 'انتهت';
  return isToday ? 'محطتك الآن' : `مفتوحة حتى ${formatShortDay(fromRiyadh(station.closes_at))}`;
}

/** Everything one station says: the answer first, then the next date, then the details for those who want them. */
export function StationCard({ station, profile, now, isToday }: Props) {
  const picked = pickedMarkerStore.use();
  // A car park or bus stop picked on the map takes the card's answer over, until it is let go.
  const pick = profile ? pickedFacts(station.id, profile.gender, picked?.label) : null;
  const places = profile ? placesOn(station.id, profile.gender) : [];
  const placesName = station.id === 'parking' ? 'المواقف' : 'المحطات';
  const [mainFact, ...otherFacts] = pick ? pick.facts : factsFor(station, profile);
  const details = profile && (profile.gender === 'ذكر' ? station.male : station.female);
  const deadline = station.next_deadline && { ...station.next_deadline, time: fromRiyadh(station.next_deadline.at) };
  const left = deadline && now !== null ? timeLeft(now, deadline.time) : null;

  return (
    <article className={styles.card} data-card>
      <p className={styles.status} data-now={isToday || undefined}>
        {statusText(station, now, isToday)}
      </p>
      <h2 className={styles.question}>{station.question}</h2>

      {mainFact && (
        <dl className={styles.facts}>
          {[mainFact, ...otherFacts].map((fact) => (
            <div key={fact.label} className={styles.fact}>
              <dt>{fact.label}</dt>
              <dd>
                {fact.value}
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

      {places.length > 0 && !pick && (
        <div className={styles.maps}>
          <p>{placesName} في خرائط Google</p>
          <ul>
            {places.map((place) => (
              <li key={place.label}>
                <a href={mapsLink(place)} target="_blank" rel="noreferrer">
                  <GoogleMapsLogo />
                  {place.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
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

      <details className={styles.more}>
        <summary>
          تفاصيل أكثر
          <ChevronDown size={18} aria-hidden />
        </summary>
        <p>{cleanCopy(station.summary)}</p>
        {station.bring.length > 0 && <p>أحضر معك: {station.bring.join('، ')}</p>}
        {details?.dress_code && <p>الزي المعتمد: {details.dress_code}</p>}
        {[details?.not_allowed, station.rules].map(
          (items, i) =>
            items && (
              <ul key={i} className={styles.rules}>
                {items.map((item) => (
                  <li key={item}>
                    <X size={16} aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            ),
        )}
        {station.note && <p className={styles.note}>{station.note}</p>}
        {station.links.map((link) => (
          <p key={link.url} className={styles.note}>
            {link.label}: رابط تجريبي في هذا النموذج
          </p>
        ))}
      </details>
    </article>
  );
}
