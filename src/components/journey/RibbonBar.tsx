import { Award, GraduationCap, MapPin } from 'lucide-react';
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

interface ActGroup {
  phase: string;
  startIndex: number;
  endIndex: number;
  items: { station: Station; index: number }[];
}

const ACT_ICONS = [GraduationCap, MapPin, Award];

/** Group consecutive stations sharing the same official journey phase (4 + 4 + 3 = 11). */
function groupByPhase(stations: Station[]): ActGroup[] {
  const groups: ActGroup[] = [];
  stations.forEach((station, index) => {
    const prev = groups[groups.length - 1];
    if (prev && prev.phase === station.phase) {
      prev.endIndex = index;
      prev.items.push({ station, index });
    } else {
      groups.push({ phase: station.phase, startIndex: index, endIndex: index, items: [{ station, index }] });
    }
  });
  return groups;
}

/**
 * Three-act ceremonial boulevard banners: the 3 official journey stages span the top rail,
 * with the 11 swallowtail pennants hanging directly beneath their stage.
 */
export function RibbonBar({ stations, active, today, locked, onSelect, onOpenList }: Props) {
  const acts = groupByPhase(stations);

  // Build explicit spacer tracks between stages so every inactive pennant has identical width.
  const trackParts: string[] = [];
  const stationCol = new Map<number, number>();
  const actSpans: { startCol: number; endCol: number }[] = [];
  let col = 1;

  acts.forEach((act, actIndex) => {
    if (actIndex > 0) {
      trackParts.push('var(--act-gap)');
      col += 1;
    }
    const startCol = col;
    act.items.forEach(({ index }) => {
      trackParts.push(index === active ? 'minmax(0, var(--ribbon))' : 'minmax(0, 1fr)');
      stationCol.set(index, col);
      col += 1;
    });
    actSpans.push({ startCol, endCol: col });
  });

  return (
    <nav
      className={styles.bar}
      data-has-active={active >= 0 || undefined}
      style={{ gridTemplateColumns: trackParts.join(' ') }}
      aria-label="مراحل ومحطات الرحلة"
    >
      {/* Row 1: The 3 official journey stages spanning their exact station columns */}
      {acts.map((act, actIndex) => {
        const Icon = ACT_ICONS[actIndex] ?? Award;
        const span = actSpans[actIndex];
        const isActActive = active >= act.startIndex && active <= act.endIndex;
        const isActPassed = active > act.endIndex;
        const hasToday = !locked && today !== null && today >= act.startIndex && today <= act.endIndex;
        const firstOrder = act.items[0].station.order;
        const lastOrder = act.items[act.items.length - 1].station.order;
        const count = act.items.length;

        return (
          <button
            key={act.phase}
            type="button"
            className={styles.act}
            disabled={locked}
            data-act-state={isActActive ? 'active' : isActPassed ? 'passed' : 'ahead'}
            data-act-today={hasToday || undefined}
            style={{ gridColumn: `${span.startCol} / ${span.endCol}` }}
            aria-label={`المرحلة ${actIndex + 1}: ${act.phase} (${count} محطات، من ${firstOrder} إلى ${lastOrder})${locked ? '، مقفلة' : ''}`}
            onClick={() => (isActActive ? onOpenList() : onSelect(act.startIndex))}
          >
            <span className={styles.actInner}>
              <Icon size={13} className={styles.actIcon} aria-hidden />
              <span className={styles.actLabel}>{act.phase}</span>
              <span className={styles.actCount} aria-hidden>
                {count}
                <span className={styles.actCountUnit}> محطات</span>
              </span>
            </span>
          </button>
        );
      })}

      {/* Row 2: The 11 hanging boulevard pennants aligned directly under their stage */}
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
            style={{ gridColumn: stationCol.get(i) }}
            aria-current={isActive ? 'step' : undefined}
            aria-label={`${station.order}. ${station.title} — ${station.phase}${locked ? '، مقفلة' : ''}${isToday ? '، محطة اليوم' : ''}${isActive ? '، عرض كل المحطات' : ''}`}
            onClick={() => (isActive ? onOpenList() : onSelect(i))}
          >
            <span className={styles.banner}>
              {isToday && <span className={styles.todayMark} aria-hidden />}
              <span className={styles.content}>
                <span className={styles.number}>{station.order}</span>
                <span className={styles.title}>{station.title}</span>
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}
