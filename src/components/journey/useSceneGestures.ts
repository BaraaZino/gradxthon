import { useEffect, type RefObject } from 'react';
import type { JourneyMotion } from '@/lib/motion';

const TURN_PER_PIXEL = 0.006;
const TILT_PER_PIXEL = 0.005;
const TAP_MAX_MOVE = 8;
const UI_SELECTOR = '[data-card], [data-no-page], header, dialog';

/**
 * Scene gestures:
 * - Stations 1–5: drag sideways to turn, pinch to zoom.
 * - Stations 6–7 (campus map): drag to pan, pinch to zoom.
 * - Stations 8–11 (stadium): Google Maps-style free camera — 1-finger / left-drag pans, 2-finger pinch+twist
 *   zooms & rotates, right/shift-drag orbits & tilts, trackpad pinch zooms, and horizontal trackpad scroll pans.
 *   Any movement past 8 px detaches from the auto-follow animation; short taps (< 8 px) still inspect colleges.
 */
export function useSceneGestures(rootRef: RefObject<HTMLElement | null>, motion: JourneyMotion) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const pointers = new Map<
      number,
      { x: number; y: number; startX: number; startY: number; multi: boolean; moved: boolean; orbit: boolean }
    >();
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    const middle = () => {
      const [a, b] = [...pointers.values()];
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const angle = () => {
      const [a, b] = [...pointers.values()];
      return Math.atan2(b.y - a.y, b.x - a.x);
    };

    const onDown = (event: PointerEvent) => {
      if ((event.target as Element).closest(UI_SELECTOR)) return;
      const multi = pointers.size > 0;
      if (multi) pointers.forEach((p) => (p.multi = true));
      const orbit = event.button === 2 || event.shiftKey || event.altKey;
      pointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        startX: event.clientX,
        startY: event.clientY,
        multi,
        moved: false,
        orbit,
      });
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

      const [beforeSpread, beforeCentre, beforeAngle] =
        pointers.size === 2 ? [spread(), middle(), angle()] : [0, null, 0];
      const prevX = previous.x;
      const prevY = previous.y;
      previous.x = event.clientX;
      previous.y = event.clientY;
      if (!previous.moved && Math.hypot(event.clientX - previous.startX, event.clientY - previous.startY) >= TAP_MAX_MOVE) {
        previous.moved = true;
      }

      if (pointers.size === 2 && beforeCentre) {
        const zoomFactor = Math.max(1, beforeSpread) / Math.max(1, spread());
        const nowCentre = middle();
        const panDx = nowCentre.x - beforeCentre.x;
        const panDy = nowCentre.y - beforeCentre.y;
        if (motion.onStadium) {
          let dAngle = angle() - beforeAngle;
          if (dAngle > Math.PI) dAngle -= Math.PI * 2;
          if (dAngle < -Math.PI) dAngle += Math.PI * 2;
          motion.freeZoomBy(zoomFactor);
          motion.freePanBy(panDx, panDy);
          if (Math.abs(dAngle) < 0.6) motion.freeOrbitBy(-dAngle, 0);
        } else {
          motion.zoomBy(zoomFactor);
          if (motion.onMap) motion.panBy(panDx, panDy);
        }
        return;
      }

      const dx = event.clientX - prevX;
      const dy = event.clientY - prevY;
      if (motion.onStadium) {
        // Wait for 8 px movement before detaching into free camera so short taps still inspect college blocks.
        if (!previous.moved) return;
        if (previous.orbit) motion.freeOrbitBy(-dx * TURN_PER_PIXEL, dy * TILT_PER_PIXEL);
        else motion.freePanBy(dx, dy);
      } else if (motion.onMap) {
        motion.panBy(dx, dy);
      } else {
        motion.turnBy(-dx * TURN_PER_PIXEL);
      }
    };

    const onWheel = (event: WheelEvent) => {
      if ((event.target as Element | null)?.closest?.(UI_SELECTOR)) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      // Trackpad pinch (ctrlKey) zooms both the campus map and the stadium free camera.
      if (event.ctrlKey) {
        if (motion.onStadium) {
          event.preventDefault();
          motion.freeZoomBy(Math.exp(Math.max(-180, Math.min(180, dy)) * 0.009));
        } else if (motion.onMap) {
          event.preventDefault();
          motion.zoomBy(Math.exp(Math.max(-180, Math.min(180, dy)) * 0.01));
        }
        return;
      }
      // Once inside free camera mode, wheel/trackpad scrolling zooms like Google Maps instead of changing stages.
      if (motion.onStadium && motion.freeCamera) {
        event.preventDefault();
        if (Math.abs(dx) > Math.abs(dy) * 1.35) motion.freePanBy(-dx, -dy);
        else motion.freeZoomBy(Math.exp(Math.max(-180, Math.min(180, dy)) * 0.0028));
        return;
      }
      // Horizontal two-finger trackpad glide on stations 8–11 pans smoothly out of auto-follow.
      if (motion.onStadium && Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 2) {
        event.preventDefault();
        motion.freePanBy(-dx, -dy);
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      // Allow right-click drag to orbit/tilt cleanly on the stadium without popping the browser menu.
      if (motion.onStadium && !(event.target as Element | null)?.closest?.(UI_SELECTOR)) {
        event.preventDefault();
      }
    };

    const onUp = (event: PointerEvent) => {
      const tracked = pointers.get(event.pointerId);
      pointers.delete(event.pointerId);
      if (
        tracked &&
        !tracked.multi &&
        !tracked.moved &&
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
    root.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [motion, rootRef]);
}
