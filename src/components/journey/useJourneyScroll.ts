import { useCallback, useEffect, useRef, useState } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const SETTLE_DELAY = 140;
const FLIGHT_TIME = 1900;

/** Where someone is, in a way that still holds when the cards change height: so many pixels into a card, or a share of the trip after it. */
interface Place {
  stop: number;
  intoCard: number;
  ofTrip: number;
}

/** The scroll positions where a card starts being read, and where the trip to the next one begins. */
interface Stop {
  start: number;
  end: number;
}

/**
 * Turns the page's scroll position into a position on the line.
 * While a card is being read the position stays on its stop; the empty space between cards is the trip to the next one.
 * Resizing the window, turning the phone or opening a card's details changes the cards' heights, but not where you are.
 */
export function useJourneyScroll(motion: JourneyMotion, reducedMotion: boolean) {
  const mainRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [flying, setFlying] = useState(false);
  const flightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopsRef = useRef<Stop[]>([]);

  const readStops = useCallback((): Stop[] => {
    const sections = [...(mainRef.current?.children ?? [])] as HTMLElement[];
    // A card is at least one screen high, not counting a phone's address bar. `innerHeight` would change each time that bar hides.
    const screen = (sections[0] && parseFloat(getComputedStyle(sections[0]).minHeight)) || window.innerHeight;
    return sections.map((section) => ({
      start: section.offsetTop,
      end: Math.max(section.offsetTop, section.offsetTop + section.offsetHeight - screen),
    }));
  }, []);

  const goTo = useCallback(
    (stop: number) => {
      // The stations join the page when a graduate is found, so a jump made right then must measure them first.
      const stops = (stopsRef.current = readStops());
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
    stopsRef.current = readStops();
    let touching = false;
    let width = window.innerWidth;
    let lastY = window.scrollY;
    let direction = 1;
    let settleTimer: ReturnType<typeof setTimeout>;

    const placeAt = (y: number): Place => {
      const stops = stopsRef.current;
      const stop = Math.max(0, stops.findLastIndex(({ start }) => y >= start));
      const { start, end } = stops[stop];
      const next = stops[stop + 1];
      return { stop, intoCard: Math.max(0, Math.min(y, end) - start), ofTrip: next && y > end ? (y - end) / (next.start - end) : 0 };
    };
    const scrollOf = ({ stop, intoCard, ofTrip }: Place) => {
      const stops = stopsRef.current;
      const { start, end } = stops[stop];
      return ofTrip ? end + (stops[stop + 1].start - end) * ofTrip : Math.min(start + intoCard, end);
    };
    let place = placeAt(lastY);
    const position = () => place.stop + place.ofTrip;

    /** Nobody should be left between two stations, so finish the trip they started. */
    const settle = () => {
      const at = position();
      const part = at % 1;
      if (touching || part < 0.01 || part > 0.99) return;
      const forward = direction > 0 ? part > 0.12 : part > 0.88;
      const stop = stopsRef.current[Math.floor(at) + (forward ? 1 : 0)];
      window.scrollTo({ top: forward ? stop.start : stop.end, behavior: reducedMotion ? 'instant' : 'smooth' });
    };
    const settleSoon = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, SETTLE_DELAY);
    };

    const onScroll = () => {
      // Turning a phone can scroll the page before it reports the new size.
      if (window.innerWidth !== width) return onResize();
      const y = window.scrollY;
      if (y !== lastY) direction = Math.sign(y - lastY);
      lastY = y;
      place = placeAt(y);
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
    function onResize() {
      width = window.innerWidth;
      const before = JSON.stringify(stopsRef.current);
      stopsRef.current = readStops();
      if (JSON.stringify(stopsRef.current) !== before) {
        const y = scrollOf(place);
        if (Math.abs(y - window.scrollY) > 1) window.scrollTo({ top: y, behavior: 'instant' });
        // This wasn't the visitor scrolling, so it says nothing about which way they are going.
        lastY = window.scrollY;
      }
      onScroll();
    }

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
