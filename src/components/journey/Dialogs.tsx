import { X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { phases } from '@/lib/data';
import { stationStatus } from '@/lib/journey';
import { formatShortDay, fromRiyadh, toRiyadhInput } from '@/lib/time';
import type { Station } from '@/lib/types';
import styles from './Dialogs.module.css';

type DialogRef = RefObject<HTMLDialogElement | null>;

function Dialog({ dialogRef, title, children }: { dialogRef: DialogRef; title: string; children: ReactNode }) {
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label={title}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
    >
      <div className={styles.content}>
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="إغلاق" onClick={() => dialogRef.current?.close()}>
            <X size={22} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

const STATUS_LABELS = { upcoming: 'تبدأ', open: 'جارية حتى', closed: 'منتهية' };

interface ListProps {
  dialogRef: DialogRef;
  stations: Station[];
  active: number;
  now: number | null;
  onSelect: (index: number) => void;
}

/** All stations by name, opened from the ribbon. */
export function StationListDialog({ dialogRef, stations, active, now, onSelect }: ListProps) {
  return (
    <Dialog dialogRef={dialogRef} title="كل المحطات">
      {phases.map((phase) => (
        <section key={phase}>
          <h3>{phase}</h3>
          {stations.map((station, i) => {
            if (station.phase !== phase) return null;
            const status = now === null ? 'upcoming' : stationStatus(station, now);
            const date = status === 'upcoming' ? station.opens_at : station.closes_at;
            return (
              <button
                key={station.id}
                type="button"
                className={styles.station}
                aria-current={i === active ? 'step' : undefined}
                onClick={() => {
                  dialogRef.current?.close();
                  onSelect(i);
                }}
              >
                <b>{station.order}</b>
                {station.title}
                <small>
                  {STATUS_LABELS[status]} {status !== 'closed' && formatShortDay(fromRiyadh(date))}
                </small>
              </button>
            );
          })}
        </section>
      ))}
    </Dialog>
  );
}

interface DateProps {
  dialogRef: DialogRef;
  stations: Station[];
  now: number | null;
  isPreview: boolean;
  onChange: (time: number | null) => void;
}

/** Previews the journey on any day. */
export function DateDialog({ dialogRef, stations, now, isPreview, onChange }: DateProps) {
  const choose = (time: number | null) => {
    dialogRef.current?.close();
    onChange(time);
  };
  return (
    <Dialog dialogRef={dialogRef} title="جرّب يومًا آخر">
      <p className={styles.hint}>اختر يومًا لترى أين تكون في رحلتك. الأوقات بتوقيت الرياض.</p>
      <form
        key={now === null ? 'loading' : 'ready'}
        className={styles.date}
        onSubmit={(event) => {
          event.preventDefault();
          choose(fromRiyadh(String(new FormData(event.currentTarget).get('time'))));
        }}
      >
        <input type="datetime-local" name="time" aria-label="التاريخ والوقت" required defaultValue={now === null ? '' : toRiyadhInput(now)} />
        <button type="submit">اعرض</button>
      </form>
      <h3>أو اختر بداية محطة</h3>
      {stations.map((station) => (
        <button key={station.id} type="button" className={styles.station} onClick={() => choose(fromRiyadh(station.opens_at))}>
          <b>{station.order}</b>
          {station.title}
          <small>{formatShortDay(fromRiyadh(station.opens_at))}</small>
        </button>
      ))}
      {isPreview && (
        <button type="button" className={styles.reset} onClick={() => choose(null)}>
          العودة إلى تاريخ اليوم
        </button>
      )}
    </Dialog>
  );
}
