import type { Station } from '@/lib/types';
import styles from './RibbonBar.module.css';

interface Props {
  stations: Station[];
  /** Index of the station on screen, or -1 on the welcome screen. */
  active: number;
  /** Index of today's station, or null before the page knows the time. */
  today: number | null;
  /** Before a graduate is found, every station shows but none opens. */
  locked: boolean;
  onSelect: (index: number) => void;
  onOpenList: () => void;
}

/** The progress bar and main navigation: chevrons along the journey, with the current station opened into a ribbon. */
export function RibbonBar({ stations, active, today, locked, onSelect, onOpenList }: Props) {
  const columns = stations.map((_, i) => (i === active ? 'minmax(0, var(--ribbon))' : 'minmax(0, 1fr)')).join(' ');
  return (
    <nav className={styles.bar} style={{ gridTemplateColumns: columns }} aria-label="محطات الرحلة">
      {stations.map((station, i) => {
        const isActive = i === active;
        const isToday = !locked && i === today;
        return (
          <button
            key={station.id}
            type="button"
            className={styles.stop}
            disabled={locked}
            data-state={isActive ? 'active' : i < active ? 'passed' : 'ahead'}
            data-today={isToday || undefined}
            aria-current={isActive ? 'step' : undefined}
            aria-label={`${station.order}. ${station.title}${locked ? '، مقفلة' : ''}${isToday ? '، محطة اليوم' : ''}${isActive ? '، عرض كل المحطات' : ''}`}
            onClick={() => (isActive ? onOpenList() : onSelect(i))}
          >
            <span className={styles.shape}>
              <span className={styles.number}>{station.order}</span>
              <span className={styles.title}>{station.title}</span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
