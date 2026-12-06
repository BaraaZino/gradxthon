import { useCallback, useEffect, useRef, useState } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const SETTLE_DELAY = 140;
const FLIGHT_TIME = 1900;

/**
 * Turns the page's scroll position into a position on the line.
 * While a card is being read the position stays on its stop; the empty space between cards is the trip to the next one.
 */
export function useJourneyScroll(motion: JourneyMotion, reducedMotion: boolean) {
  const mainRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [flying, setFlying] = useState(false);
  const flightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const readStops = useCallback(() => {
    const sections = [...(mainRef.current?.children ?? [])] as HTMLElement[];
    return sections.map((section) => ({
      start: section.offsetTop,
      end: Math.max(section.offsetTop, section.offsetTop + section.offsetHeight - window.innerHeight),
    }));
  }, []);

  const goTo = useCallback(
    (stop: number) => {
      const stops = readStops();
      if (!stops[stop]) return;
      const near = Math.abs(motion.target - stop) <= 1.01;
      if (near && !reducedMotion) {
        motion.resetView();
        window.scrollTo({ top: stops[stop].start, behavior: 'smooth' });
        return;
      }
      if (!reducedMotion) {
        motion.flyTo(stop);
        setFlying(true);
        clearTimeout(flightTimer.current);
        flightTimer.current = setTimeout(() => {
          motion.land();
          setFlying(false);
        }, FLIGHT_TIME);
      }
      window.scrollTo({ top: stops[stop].start, behavior: 'instant' });
    },
    [motion, readStops, reducedMotion],
  );

  useEffect(() => {
    let stops = readStops();
    let touching = false;
    let lastY = window.scrollY;
    let direction = 1;
    let settleTimer: ReturnType<typeof setTimeout>;

    const position = () => {
      const y = window.scrollY;
      for (let i = stops.length - 1; i >= 0; i--) {
        if (y < stops[i].start) continue;
        const next = stops[i + 1];
        if (!next || y <= stops[i].end) return i;
        return i + (y - stops[i].end) / (next.start - stops[i].end);
      }
      return 0;
    };

    /** Nobody should be left between two stations, so finish the trip they started. */
    const settle = () => {
      const at = position();
      const part = at % 1;
      if (touching || part < 0.01 || part > 0.99) return;
      const forward = direction > 0 ? part > 0.12 : part > 0.88;
      const stop = stops[Math.floor(at) + (forward ? 1 : 0)];
      window.scrollTo({ top: forward ? stop.start : stop.end, behavior: reducedMotion ? 'instant' : 'smooth' });
    };
    const settleSoon = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, SETTLE_DELAY);
    };

    const onScroll = () => {
      const y = window.scrollY;
      if (y !== lastY) direction = Math.sign(y - lastY);
      lastY = y;
      const at = position();
      if (Math.round(at) !== Math.round(motion.target) && motion.flyingTo === null) motion.resetView();
      motion.moveTo(at);
      setActive(Math.round(at));
      settleSoon();
    };
    const onTouch = (event: TouchEvent) => {
      touching = event.touches.length > 0;
      if (!touching) settleSoon();
    };
    const onResize = () => {
      stops = readStops();
      onScroll();
    };

    const observer = new ResizeObserver(onResize);
    if (mainRef.current) observer.observe(mainRef.current);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.addEventListener('touchstart', onTouch, { passive: true });
    window.addEventListener('touchend', onTouch, { passive: true });
    window.addEventListener('touchcancel', onTouch, { passive: true });
    return () => {
      clearTimeout(settleTimer);
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('touchstart', onTouch);
      window.removeEventListener('touchend', onTouch);
      window.removeEventListener('touchcancel', onTouch);
    };
  }, [motion, readStops, reducedMotion]);

  return { mainRef, active, flying, goTo };
}
