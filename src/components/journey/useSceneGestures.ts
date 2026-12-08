import { useEffect, type RefObject } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const TURN_PER_PIXEL = 0.006;

/**
 * Drag sideways on the scene to turn it and pinch to zoom. Vertical swipes move between stops, in useJourneyPager.
 * On the campus map a drag moves the map instead, two fingers move it on a phone, and a trackpad pinch zooms it.
 */
export function useSceneGestures(rootRef: RefObject<HTMLElement | null>, motion: JourneyMotion) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const pointers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const middle = () => {
      const [a, b] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest('[data-card], [data-no-page], header, dialog')) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      if (motion.paging) {
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        return;
      }
      const [before, centre] = pointers.size === 2 ? [spread(), middle()] : [0, null];
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2 && centre) {
        motion.zoomBy(before / Math.max(1, spread()));
        if (motion.onMap) motion.panBy(middle().x - centre.x, middle().y - centre.y);
      } else if (motion.onMap) motion.panBy(event.clientX - previous.x, event.clientY - previous.y);
      else motion.turnBy((previous.x - event.clientX) * TURN_PER_PIXEL);
    };
    const onWheel = (event: WheelEvent) => {
      // A trackpad pinch arrives as a wheel event with ctrlKey set; a plain wheel still scrolls the journey.
      if (!motion.onMap || !event.ctrlKey) return;
      event.preventDefault();
      motion.zoomBy(Math.exp(event.deltaY * 0.01));
    };
    const onUp = (event: PointerEvent) => void pointers.delete(event.pointerId);

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [motion, rootRef]);
}
