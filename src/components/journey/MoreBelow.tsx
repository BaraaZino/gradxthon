import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styles from './MoreBelow.module.css';

/**
 * The last thing in a card that scrolls inside: while there is more to read below, a soft fade and a small arrow sit on
 * its bottom edge. Reaching the end clears them.
 */
export function MoreBelow() {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const scroller = ref.current?.parentElement;
    if (!scroller) return;
    const update = () => setMore(scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 8);
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    // The card's own size changes with the screen, and its content with an opened fold.
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    for (const child of scroller.children) observer.observe(child);
    return () => {
      scroller.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={ref} className={styles.fade} data-shown={more || undefined} aria-hidden>
      <ChevronDown size={20} />
    </div>
  );
}
