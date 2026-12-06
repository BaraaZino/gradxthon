import { useEffect, type RefObject } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const TURN_PER_PIXEL = 0.006;

/** Drag sideways on the scene to turn it and pinch to zoom. Vertical drags still scroll the page. */
export function useSceneGestures(rootRef: RefObject<HTMLElement | null>, motion: JourneyMotion) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const pointers = new Map<number, { x: number; y: number }>();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest('[data-card], header, dialog')) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const onMove = (event: PointerEvent) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const before = pointers.size === 2 ? spread() : 0;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) motion.zoomBy(before / Math.max(1, spread()));
      else motion.turnBy((previous.x - event.clientX) * TURN_PER_PIXEL);
    };
    const onUp = (event: PointerEvent) => void pointers.delete(event.pointerId);

    root.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      root.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [motion, rootRef]);
}
