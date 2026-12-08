import { useEffect, type RefObject } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const TURN_PER_PIXEL = 0.006;
const TAP_MAX_MOVE = 8;
const UI_SELECTOR = '[data-card], header, dialog';

/**
 * Drag sideways on the scene to turn it and pinch to zoom. Vertical swipes move between stops, in useJourneyPager.
 * On the campus map a drag moves the map instead, two fingers move it on a phone, and a trackpad pinch zooms it.
 * Also reports short taps (< 8 px) and mouse hover over the canvas so stadium blocks can show their college name.
 */
export function useSceneGestures(rootRef: RefObject<HTMLElement | null>, motion: JourneyMotion) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const pointers = new Map<number, { x: number; y: number; startX: number; startY: number; multi: boolean }>();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const middle = () => {
      const [a, b] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest(UI_SELECTOR)) return;
      const multi = pointers.size > 0;
      if (multi) pointers.forEach((p) => (p.multi = true));
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, multi });
    };
    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) {
        if (event.pointerType === 'mouse') {
          const overUi = (event.target as Element | null)?.closest?.(UI_SELECTOR);
          motion.setPointerHover(overUi ? null : { x: event.clientX, y: event.clientY });
        }
        return;
      }
      if (motion.paging) {
        previous.x = event.clientX;
        previous.y = event.clientY;
        return;
      }
      const [before, centre] = pointers.size === 2 ? [spread(), middle()] : [0, null];
      const prevX = previous.x;
      const prevY = previous.y;
      previous.x = event.clientX;
      previous.y = event.clientY;
      if (pointers.size === 2 && centre) {
        motion.zoomBy(before / Math.max(1, spread()));
        if (motion.onMap) motion.panBy(middle().x - centre.x, middle().y - centre.y);
      } else if (motion.onMap) motion.panBy(event.clientX - prevX, event.clientY - prevY);
      else motion.turnBy((prevX - event.clientX) * TURN_PER_PIXEL);
    };
    const onWheel = (event: WheelEvent) => {
      // A trackpad pinch arrives as a wheel event with ctrlKey set; a plain wheel still scrolls the journey.
      if (!motion.onMap || !event.ctrlKey) return;
      event.preventDefault();
      motion.zoomBy(Math.exp(event.deltaY * 0.01));
    };
    const onUp = (event: PointerEvent) => {
      const tracked = pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if (
        tracked &&
        !tracked.multi &&
        !motion.paging &&
        Math.hypot(event.clientX - tracked.startX, event.clientY - tracked.startY) < TAP_MAX_MOVE &&
        !(event.target as Element | null)?.closest?.(UI_SELECTOR)
      ) {
        motion.tap(event.clientX, event.clientY);
      }
    };
    const onCancel = (event: PointerEvent) => void pointers.delete(event.pointerId);
    const onLeave = () => motion.setPointerHover(null);

    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointerleave', onLeave);
    root.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [motion, rootRef]);
}
