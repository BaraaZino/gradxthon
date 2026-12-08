import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import styles from './RibbonTip.module.css';

interface Props {
  open: boolean;
  /** The stop on screen, so the pointer follows the current station along the bar. */
  active: number;
  onClose: () => void;
}

/**
 * Under the top bar until the graduate has used it once: tap a station to go there, or the current one for the list.
 * It sits in the header, so the name row and everything placed under the header move down while it shows.
 */
export function RibbonTip({ open, active, onClose }: Props) {
  const rowRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  // Points at the current station: centred under it where there is room, kept on screen where there isn't.
  useEffect(() => {
    const row = rowRef.current;
    const tip = tipRef.current;
    const ribbon = row?.parentElement?.querySelector('nav [aria-current="step"]');
    if (!row || !tip || !ribbon) return;
    const place = () => {
      const area = row.getBoundingClientRect();
      const station = ribbon.getBoundingClientRect();
      const width = tip.offsetWidth;
      const centre = station.left + station.width / 2 - area.left;
      const x = Math.min(Math.max(centre - width / 2, 0), area.width - width);
      tip.style.setProperty('--x', `${x}px`);
      tip.style.setProperty('--caret', `${Math.min(Math.max(centre - x, 22), width - 22)}px`);
    };
    place();
    // The current station widens into its ribbon over a moment, so follow it as it does.
    const observer = new ResizeObserver(place);
    for (const el of [row, ribbon, tip]) observer.observe(el);
    return () => observer.disconnect();
  }, [active]);

  return (
    <div ref={rowRef} className={styles.row} data-open={open || undefined} inert={!open}>
      <div className={styles.clip}>
        <div ref={tipRef} className={styles.tip}>
          {/* A phone gets the one line that matters most; tapping the other stations is easy to find from there. */}
          <p className={styles.long}>اضغط على أي محطة في الشريط للانتقال إليها، أو على المحطة الحالية لعرض كل المحطات.</p>
          <p className={styles.short}>اضغط على المحطة الحالية لعرض كل المحطات.</p>
          <button type="button" aria-label="إخفاء التلميح" onClick={onClose}>
            <X size={16} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
