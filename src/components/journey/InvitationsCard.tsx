import { CalendarClock, ChevronDown, Users } from 'lucide-react';
import { useRef } from 'react';
import { cleanCopy, factsFor } from '@/lib/facts';
import { bonusOf, isNamed, useGuests } from '@/lib/guests';
import { checklistStore } from '@/lib/stores';
import { formatDay, formatTime, fromRiyadh, timeLeft } from '@/lib/time';
import type { Profile, Station } from '@/lib/types';
import { GuestsDialog } from './GuestsDialog';
import styles from './InvitationsCard.module.css';
import { statusText } from './StationCard';
import cardStyles from './StationCard.module.css';

interface Props {
  station: Station;
  profile: Profile;
  now: number | null;
  isToday: boolean;
}

/** The graduate's own list of the station's steps, ticked on this device. */
function Checklist({ station, owner }: { station: Station; owner: string | null }) {
  const key = owner && `${owner}:${station.id}`;
  const saved = checklistStore.use();
  const ticked = (key && saved?.[key]) || [];
  const toggle = (index: number) => {
    if (!key) return;
    const all = checklistStore.read() ?? {};
    const current = all[key] ?? [];
    const next = current.includes(index) ? current.filter((i) => i !== index) : [...current, index];
    checklistStore.set({ ...all, [key]: next });
  };
  return (
    <ul className={styles.steps}>
      {station.steps.map((step, i) => (
        <li key={step}>
          <label data-done={ticked.includes(i) || undefined}>
            <input type="checkbox" checked={ticked.includes(i)} disabled={!key} onChange={() => toggle(i)} />
            <span>{step}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Station 4: how many invitations the graduate has, that each is for one person, and naming a guest for each. */
export function InvitationsCard({ station, profile, now, isToday }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [fact] = factsFor(station, profile);
  const graduate = profile.graduate;
  const { guests } = useGuests(graduate);
  const named = guests.filter(isNamed).length;
  const bonus = bonusOf(station);
  const deadline = station.next_deadline && { ...station.next_deadline, time: fromRiyadh(station.next_deadline.at) };
  const left = deadline && now !== null ? timeLeft(now, deadline.time) : null;

  return (
    <article className={cardStyles.card} data-card>
      <p className={cardStyles.status} data-now={isToday || undefined}>
        {statusText(station, now, isToday)}
      </p>
      <h2 className={cardStyles.question}>{station.question}</h2>

      {fact && graduate && (
        <div className={styles.fact}>
          <strong className={styles.count}>{fact.value}</strong>
          <p>
            <b>{fact.label}</b>
            {fact.detail}
          </p>
          <span className={styles.tickets} aria-hidden>
            {guests.map((_, i) => (
              <i key={i} />
            ))}
            {bonus && Array.from({ length: bonus.count }, (_, i) => <i key={`bonus-${i}`} data-locked />)}
          </span>
        </div>
      )}

      <Checklist station={station} owner={graduate?.graduate_id ?? null} />

      {station.rules && (
        <ul className={styles.rules} aria-label="قواعد الدعوات">
          {station.rules.map((rule) => (
            <li key={rule}>{rule.replace(/\.$/, '')}</li>
          ))}
        </ul>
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
          <button type="button" className={styles.name} aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
            <Users size={18} aria-hidden />
            {named ? `ضيوفي · ${named} من ${guests.length}` : 'سمِّ ضيوفك'}
          </button>
        )}
      </div>

      <details className={cardStyles.more}>
        <summary>
          تفاصيل أكثر
          <ChevronDown size={18} aria-hidden />
        </summary>
        <p>{cleanCopy(station.summary)}</p>
      </details>

      {graduate && <GuestsDialog dialogRef={dialogRef} station={station} profile={profile} />}
    </article>
  );
}
