import { CalendarClock, CircleCheck } from 'lucide-react';
import { stations } from '@/lib/data';
import { graduateFacts } from '@/lib/facts';
import { attendanceStore } from '@/lib/stores';
import { ceremonyStart, formatDay, formatTime, fromRiyadh } from '@/lib/time';
import type { Graduate, Profile, Station } from '@/lib/types';
import styles from './GraduateCard.module.css';
import { MoreBelow } from './MoreBelow';

interface AttendanceProps {
  graduate: Graduate;
  deadline: { label: string; at: string };
  now: number | null;
  onConfirm: () => void;
}

/** Confirming attendance, until the deadline in the data. The prototype has no server, so the answer stays on this device. */
function Attendance({ graduate, deadline, now, onConfirm }: AttendanceProps) {
  const confirmed = attendanceStore.use()?.[graduate.graduate_id];
  const until = fromRiyadh(deadline.at);
  const closed = now !== null && now > until;

  const setConfirmed = (yes: boolean) => {
    const all = { ...attendanceStore.read() };
    if (yes) all[graduate.graduate_id] = Date.now();
    else delete all[graduate.graduate_id];
    attendanceStore.set(all);
    if (yes) onConfirm();
  };

  if (confirmed) {
    return (
      <div className={styles.attendance}>
        <CircleCheck size={20} aria-hidden />
        <p role="status">
          أكّدت حضورك للحفل
          <strong>
            نراك {formatDay(ceremonyStart)}، {formatTime(ceremonyStart)}
          </strong>
        </p>
        {!closed && (
          <button type="button" className={styles.undo} onClick={() => setConfirmed(false)}>
            تراجع
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={styles.attendance}>
      <CalendarClock size={20} aria-hidden />
      <p>
        {closed ? 'انتهى موعد تأكيد الحضور' : deadline.label}
        <strong>
          {formatDay(until)}، {formatTime(until)}
        </strong>
      </p>
      {!closed && (
        <button type="button" className={styles.confirm} onClick={() => setConfirmed(true)}>
          أكّد حضورك
        </button>
      )}
    </div>
  );
}

interface Props {
  station: Station;
  profile: Profile;
  now: number | null;
  onConfirm: () => void;
}

/** Station 1, "am I a graduate?", answered with the graduate's own record, then confirming attendance. */
export function GraduateCard({ station, profile, now, onConfirm }: Props) {
  const name = profile.graduate?.name.split(' ')[0];
  return (
    <article className={styles.card} data-card>
      <p className={styles.place}>
        المحطة {station.order} من {stations.length}
        <span>{station.phase}</span>
      </p>
      <h2>{name ? `مبارك يا ${name}` : 'مبارك لك'}</h2>
      <dl className={styles.facts}>
        {graduateFacts(profile).map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {profile.graduate && station.next_deadline && (
        <Attendance graduate={profile.graduate} deadline={station.next_deadline} now={now} onConfirm={onConfirm} />
      )}
      <MoreBelow />
    </article>
  );
}
