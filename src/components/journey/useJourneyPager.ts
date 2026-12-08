import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { LANDING_CUT, LANDING_TRIP_SECONDS } from '@/components/world/landingTransition';
import { shotsFor } from '@/components/world/layout';
import type { JourneyMotion } from '@/lib/motion';

const FLIGHT_TIME = 1900;

/** The first pixels of any drag do nothing, so a wobble while reading never pulls the scene. */
const DEAD_ZONE = 20;
/** A drag that covers this share of the screen's height, past the dead zone, moves on to the next stop. */
const COMMIT_SHARE = 0.25;
/** A flick this fast, in pixels per millisecond, moves on even when it is shorter… */
const FLICK_SPEED = 0.6;
/** …as long as it is a real swipe, at least this many pixels the same way, not a stray brush of the thumb. */
const FLICK_MIN = 90;
/** How far a held drag can pull the camera towards the next stop, as a share of the trip. The stop holds it like a magnet. */
const PULL = 0.32;
/** The same pull past the first or last stop, where there is nowhere to go. */
const EDGE_PULL = 0.06;
/** How many pixels of drag pull the camera one whole trip, before the magnet's resistance. */
const DRAG_SPAN = () => window.innerHeight * 0.9;

/**
 * Wheel and trackpad: this many pixels of scrolling move on, about three clicks of a mouse wheel. Anything less only
 * leans the camera and fills the hint's bar, so a stray scroll is seen and springs back.
 */
const WHEEL_COMMIT = 240;
/** A pause this long lets go of a scroll short of the commit, so it springs back. Long enough to count slow wheel clicks. */
const WHEEL_RELEASE = 360;
/** A pause this long after a move ends a trackpad's coasting, so the next scroll can move again. */
const WHEEL_IDLE = 180;
/** Minimum lockout after committing a wheel step so a strong trackpad flick never re-triggers mid-gesture. */
const WHEEL_COOLDOWN = 450;

/**
 * How long the trip from each stop to the next takes, in seconds: longer the further the camera travels, so a long
 * walk across campus glides rather than rushes. The camera eases itself in and out of every trip (blendPoses in
 * src/components/world/camera.ts), so a steady pace here reads as slow, fast, then slow.
 */
const TRIP_SECONDS = (() => {
  const shots = shotsFor(null, 'default', false);
  return shots.slice(1).map((shot, i) => {
    if (i === 0) return LANDING_TRIP_SECONDS;
    const [ax, , az] = shots[i].target;
    const [bx, , bz] = shot.target;
    return Math.min(2.6, Math.max(1.1, 1.1 + Math.hypot(bx - ax, bz - az) * 0.016));
  });
})();
const tripSeconds = (from: number, to: number) => TRIP_SECONDS[Math.min(from, to)] ?? 1.4;

/** The spring that pulls the camera back when a drag lets go short of the next stop. Critically damped, so it arrives without bouncing past. */
const SPRING = 5.2;
/** The spring's time step, in seconds. */
const STEP = 1 / 120;

/** Elements whose own touches and wheel events are not journey gestures. */
const IGNORE = 'header, dialog, input, select, textarea, [data-no-page]';

/** A pull under way, for the hint that says what letting go will do. */
export interface Pull {
  /** The stop letting go now would move to. */
  to: number;
  direction: 1 | -1;
  /** Past the threshold: letting go moves on. */
  ready: boolean;
  source: 'touch' | 'wheel';
}

interface Drag {
  x: number;
  y: number;
  /** The stop the drag pulls away from. */
  anchor: number;
  /** How far from the anchor the camera already was when the finger came down. */
  offset: number;
  axis: 'x' | 'y' | 'native' | null;
  scroller: HTMLElement | null;
  samples: { t: number; y: number }[];
}

/** Pulls like a rubber band: at first it follows, then it resists more and more, never past the limit. */
const rubber = (offset: number, limit: number) => Math.sign(offset) * limit * (1 - Math.exp(-Math.abs(offset) / limit));

/** The nearest element between the target and the journey that scrolls on its own. */
function scrollerOf(target: EventTarget | null, root: HTMLElement | null) {
  for (let el = target instanceof Element ? target : null; el && el !== root; el = el.parentElement) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 1) {
      const { overflowY } = getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') return el;
    }
  }
  return null;
}

/** Past the dead zone, signed. */
const beyondDeadZone = (pixels: number) => Math.sign(pixels) * Math.max(0, Math.abs(pixels) - DEAD_ZONE);

/** Whether a scroller can still move that way. Forward is down its content. */
const canScroll = (el: HTMLElement, forward: boolean) =>
  forward ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 1;

export interface PagerOptions {
  /** Header element faded in on the same clock as Station 1's card so there is no hard cut under it. */
  headerRef?: RefObject<HTMLElement | null>;
  /** Top sky-fade overlay inside `.world`, faded in lockstep with the header. */
  fadeRef?: RefObject<HTMLElement | null>;
  /** True once the 3D world has drawn its pre-rendered cut frame (or failed/reduced motion). Holds right before the cut while false. */
  canCrossCutRef?: RefObject<boolean>;
}

/**
 * Moves between stops one at a time, like pages held by a magnet.
 * A short or slow drag pulls the camera a little way and springs back; a long drag or a quick flick moves to the
 * neighbouring stop in a glide timed by how far the camera travels. Wheels and trackpads work the same way, and wait for a
 * trackpad's coasting to end before they can move again. The page itself never scrolls: only a card taller than its
 * space scrolls inside, and once it reaches its end the next swipe moves on.
 */
export function useJourneyPager(motion: JourneyMotion, reducedMotion: boolean, options: PagerOptions = {}) {
  const { headerRef, fadeRef, canCrossCutRef } = options;
  const mainRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [flying, setFlying] = useState(false);
  const [pull, setPull] = useState<Pull | null>(null);
  /** The hint's element, whose progress bar the gesture fills without re-rendering. */
  const pullRef = useRef<HTMLDivElement>(null);
  const flightTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Shared with the gesture handlers, which live in the effect below. */
  const engine = useRef({
    position: 0,
    velocity: 0,
    goal: 0,
    held: false,
    /** A trip under way to the next stop: from where, how long it takes, and when it began. */
    trip: null as { from: number; seconds: number; started: number } | null,
    /** A returning graduate's destination stop, launched as a normal flight as soon as the entrance reaches the cut. */
    pendingFlight: null as number | null,
    wake: () => {},
    /** Sets off for a neighbouring stop from wherever the camera is now. */
    travel: (stop: number) => void stop,
    /** Launches an immediate long-distance camera flight to `stop`. */
    launchFlight: (stop: number) => void stop,
  });

  const count = () => mainRef.current?.children.length ?? 1;

  const goTo = useCallback(
    (stop: number) => {
      const state = engine.current;
      if (stop < 0 || stop >= count()) return;
      state.pendingFlight = null;
      if (reducedMotion) {
        Object.assign(state, { position: stop, goal: stop, velocity: 0, trip: null });
      } else if (state.position < LANDING_CUT && stop > 1) {
        // Returning graduate (or distant jump from the welcome room): dive into the map to the cut, then fly on.
        const left = Math.max(0.01, LANDING_CUT - state.position);
        state.held = false;
        state.goal = LANDING_CUT;
        state.velocity = 0;
        state.pendingFlight = stop;
        state.trip = { from: state.position, seconds: LANDING_TRIP_SECONDS * left, started: 0 };
      } else if (Math.abs(state.goal - stop) <= 1.01) {
        state.travel(stop);
      } else {
        state.launchFlight(stop);
      }
      state.wake();
    },
    [reducedMotion],
  );

  useEffect(() => {
    const state = engine.current;
    const root = mainRef.current;
    let frame = 0;
    let lastTime = 0;
    let shownStop = -1;
    let drag: Drag | null = null;
    let shownPull = '';
    const wheel = {
      sum: 0,
      locked: false,
      dir: 0,
      ema: 0,
      cooldownUntil: 0,
      timer: undefined as ReturnType<typeof setTimeout> | undefined,
    };

    state.launchFlight = (stop: number) => {
      motion.flyTo(stop);
      setFlying(true);
      clearTimeout(flightTimer.current);
      flightTimer.current = setTimeout(() => {
        motion.land();
        setFlying(false);
      }, FLIGHT_TIME);
      Object.assign(state, { position: stop, goal: stop, velocity: 0, trip: null, pendingFlight: null });
    };

    /** Places every card, plus the header and top fade band, on the exact same clock as the 3D scene. */
    const paint = () => {
      const sections = [...(root?.children ?? [])] as HTMLElement[];
      sections.forEach((section, i) => {
        const away = state.position - i;
        let opacity: number;
        if (i === 1 && state.pendingFlight !== null) {
          opacity = 0;
        } else if (reducedMotion) {
          opacity = Math.abs(away) < 0.5 ? 1 : 0;
        } else if (i === 0) {
          // The landing card leaves promptly while the ribbon slips off (0 -> 0.12), clearing the tabletop map.
          opacity = Math.max(0, 1 - Math.abs(away) / 0.12);
        } else {
          // Station cards leave in the first third of a trip and arrive in the last, so the scene has the screen while travelling.
          opacity = Math.max(0, 1 - Math.abs(away) * 3);
        }
        const visible = opacity > 0.001;
        if (!visible) {
          if (section.style.visibility !== 'hidden') {
            section.style.visibility = 'hidden';
            section.style.opacity = '0';
            section.inert = true;
          }
          return;
        }
        section.style.visibility = 'visible';
        section.style.opacity = String(opacity);
        const shift = i === 0 ? -away * 42 : -away * 26;
        section.style.transform = `translate3d(0, ${shift.toFixed(2)}svh, 0)`;
        section.inert = opacity < 0.5;
      });

      const chrome = reducedMotion
        ? state.position >= 0.5
          ? 1
          : 0
        : state.position >= 1
          ? 1
          : state.pendingFlight !== null
            ? 0
            : Math.max(0, (state.position - 0.667) * 3);
      const header = headerRef?.current;
      if (header) {
        header.style.opacity = String(chrome);
        header.style.visibility = chrome > 0.001 ? 'visible' : 'hidden';
        header.style.pointerEvents = chrome > 0.5 ? 'auto' : 'none';
      }
      const fade = fadeRef?.current;
      if (fade) {
        fade.style.opacity = String(chrome);
      }
    };

    const show = () => {
      // Past the first or last stop only the card stretches; the camera stays on a real stop.
      motion.moveTo(Math.max(0, Math.min(count() - 1, state.position)));
      const stop = Math.round(state.position);
      if (stop !== shownStop) {
        if (shownStop !== -1 && motion.flyingTo === null) motion.resetView();
        shownStop = stop;
        setActive(stop);
      }
      paint();
    };

    const tick = (time: number) => {
      // Real time, even on a slow phone's long frames, so a trip always takes as long as it should.
      let dt = Math.min(0.25, lastTime ? (time - lastTime) / 1000 : 1 / 60);
      lastTime = time;
      let holdingAtCut = false;
      if (state.trip && !state.held) {
        if (!state.trip.started) state.trip.started = time;
        const { from, seconds, started } = state.trip;
        const share = Math.min(1, Math.max(0, time - started) / 1000 / seconds);
        const next = from + (state.goal - from) * share;
        const crossingCut = !reducedMotion && from < LANDING_CUT && state.goal >= LANDING_CUT && next >= LANDING_CUT;
        if (crossingCut && canCrossCutRef && !canCrossCutRef.current) {
          // Hold on the full-screen sharp map just before the cut until the 3D world has rendered its matching cut frame.
          state.position = LANDING_CUT - 0.002;
          state.trip.started += dt * 1000;
          holdingAtCut = true;
        } else {
          state.position = next;
          state.velocity = 0;
          if (share === 1) {
            state.trip = null;
            if (state.pendingFlight !== null) {
              const dest = state.pendingFlight;
              // Sync the cut frame first so the welcome room hides and the world departs from the exact cut pose.
              motion.moveTo(LANDING_CUT);
              state.launchFlight(dest);
            }
          }
        }
      } else if (!state.held) {
        // Semi-implicit Euler on a critically damped spring, in small steps so long frames stay stable.
        for (; dt > 0; dt -= STEP) {
          const h = Math.min(STEP, dt);
          const pull = SPRING * SPRING * (state.goal - state.position) - 2 * SPRING * state.velocity;
          state.velocity += pull * h;
          state.position += state.velocity * h;
        }
        if (Math.abs(state.goal - state.position) < 0.0005 && Math.abs(state.velocity) < 0.003) {
          state.position = state.goal;
          state.velocity = 0;
        }
      }
      show();
      const resting = !holdingAtCut && !state.held && state.position === state.goal;
      frame = resting ? 0 : requestAnimationFrame(tick);
      if (resting) lastTime = 0;
    };
    state.wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    state.travel = (stop) => {
      const left = Math.abs(stop - state.position);
      state.held = false;
      state.pendingFlight = null;
      state.goal = stop;
      if (left < 0.0005) return;
      // A trip already partly done by a drag takes only the time that is left, but never feels abrupt.
      const seconds = Math.max(0.55, tripSeconds(Math.floor(Math.min(stop, state.position)), Math.ceil(Math.max(stop, state.position))) * left);
      state.trip = { from: state.position, seconds, started: 0 };
      state.wake();
    };

    /** Tells the hint how far a pull has come, and where letting go would take it. `share` reaches 1 at the threshold. */
    const showPull = (anchor: number, direction: number, share: number, source: Pull['source']) => {
      const to = anchor + direction;
      const shown = direction !== 0 && share > 0 && to >= 0 && to < count();
      const ready = share >= 1;
      const key = shown ? `${to}:${ready}:${source}` : '';
      if (key !== shownPull) {
        // A small tick as the pull crosses the threshold, on phones that can.
        if (shown && ready && !shownPull.includes(':true:')) navigator.vibrate?.(6);
        shownPull = key;
        setPull(shown ? { to, direction: direction > 0 ? 1 : -1, ready, source } : null);
      }
      pullRef.current?.style.setProperty('--pull', Math.min(1, share).toFixed(3));
    };
    const hidePull = () => showPull(0, 0, 0, 'touch');

    /** Where a pull of `offset` trips from `anchor` puts the camera. */
    const pulled = (anchor: number, offset: number) => {
      const room = offset > 0 ? anchor < count() - 1 : anchor > 0;
      return anchor + (reducedMotion ? 0 : rubber(offset, room ? PULL : EDGE_PULL));
    };

    /** Ends a pull: on to the neighbour that way, or back to the anchor. */
    const release = (anchor: number, direction: number) => {
      hidePull();
      const goal = Math.max(0, Math.min(count() - 1, anchor + direction));
      state.held = false;
      state.goal = goal;
      state.trip = null;
      if (reducedMotion) {
        state.position = goal;
        state.velocity = 0;
      } else if (goal !== anchor) {
        // A flick only ever goes one stop, and the trip keeps its steady glide whatever the flick's speed.
        state.travel(goal);
        return;
      } else {
        state.velocity = 0;
      }
      state.wake();
    };

    const catchAt = () => {
      // A finger that lands mid-trip catches the camera where it is.
      const anchor = Math.round(state.position);
      return { anchor, offset: state.position - anchor };
    };

    const onTouchStart = (event: TouchEvent) => {
      const target = event.target as Element;
      // While in free camera mode, lock out touch paging completely so exploring never jumps stations accidentally.
      if (motion.freeCamera) return;
      // On the campus map and stadium scenes (stations 6–11), dragging the scene pans the camera; swipe the card or tap the top bar to change stops.
      const onInteractiveScene = (motion.onMap || motion.onStadium) && !target.closest?.('[data-card]');
      if (event.touches.length !== 1 || motion.flyingTo !== null || onInteractiveScene || target.closest?.(IGNORE)) {
        if (drag?.axis === 'y') release(drag.anchor, 0);
        drag = null;
        motion.paging = false;
        return;
      }
      const touch = event.touches[0];
      drag = { x: touch.clientX, y: touch.clientY, ...catchAt(), axis: null, scroller: scrollerOf(event.target, root), samples: [] };
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!drag || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - drag.x;
      const dy = touch.clientY - drag.y;
      if (drag.axis === null) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
        // A card with more to read scrolls first; the journey only moves once it reaches its end.
        if (drag.axis === 'y' && drag.scroller && canScroll(drag.scroller, dy < 0)) drag.axis = 'native';
        if (drag.axis === 'y') {
          motion.paging = true;
          state.trip = null;
          state.pendingFlight = null;
          state.held = true;
          state.velocity = 0;
          state.wake();
        }
      }
      if (drag.axis !== 'y') return;
      if (event.cancelable) event.preventDefault();
      const now = performance.now();
      drag.samples.push({ t: now, y: touch.clientY });
      while (drag.samples.length > 2 && now - drag.samples[0].t > 100) drag.samples.shift();
      // Finger up moves forward. Nothing moves inside the dead zone.
      const forward = beyondDeadZone(-dy);
      state.position = pulled(drag.anchor, drag.offset + forward / DRAG_SPAN());
      showPull(drag.anchor, Math.sign(forward), Math.abs(forward) / (window.innerHeight * COMMIT_SHARE), 'touch');
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!drag || event.touches.length > 0) return;
      const ended = drag;
      drag = null;
      motion.paging = false;
      if (ended.axis !== 'y') return hidePull();
      const last = event.changedTouches[0];
      const moved = ended.y - (last?.clientY ?? ended.y);
      const forward = beyondDeadZone(moved);
      const first = ended.samples[0];
      const recent = ended.samples[ended.samples.length - 1];
      const span = first && recent ? recent.t - first.t : 0;
      const speed = span > 0 ? (first.y - recent.y) / span : 0;
      const pastThreshold = Math.abs(forward) >= window.innerHeight * COMMIT_SHARE;
      const flicked = Math.abs(speed) >= FLICK_SPEED && Math.abs(moved) >= FLICK_MIN && Math.sign(speed) === Math.sign(moved);
      // Anything less, including a drag that caught the camera mid-trip, settles on the nearest stop.
      release(ended.anchor, pastThreshold || flicked ? Math.sign(moved) : 0);
    };

    const onWheel = (event: WheelEvent) => {
      // Pinches (ctrlKey) zoom the map/stadium, and free camera mode owns wheel events so scrolling never jumps stages accidentally.
      if (event.ctrlKey || motion.freeCamera || motion.flyingTo !== null || (event.target as Element).closest?.(IGNORE)) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      const delta = event.deltaY * unit;
      if (Math.abs(event.deltaX * unit) > Math.abs(delta)) return;
      const scroller = scrollerOf(event.target, root);
      if (scroller && canScroll(scroller, delta > 0)) return;
      if (event.cancelable) event.preventDefault();

      const now = performance.now();
      const absDelta = Math.abs(delta);
      clearTimeout(wheel.timer);

      // Never interrupt an active wheel/click glide between stops: absorb trackpad coasting and wait for quiet.
      if (state.trip !== null) {
        wheel.sum = 0;
        wheel.locked = true;
        wheel.ema = wheel.ema ? wheel.ema * 0.6 + absDelta * 0.4 : absDelta;
        wheel.timer = setTimeout(() => {
          wheel.locked = false;
          wheel.ema = 0;
        }, WHEEL_IDLE);
        return;
      }

      if (wheel.locked) {
        // Only unlock early after the glide & cooldown finish if a clearly new push arrives (opposite direction or sharp jump above coasting EMA).
        const canUnlock =
          now >= wheel.cooldownUntil &&
          ((Math.sign(delta) !== 0 && Math.sign(delta) !== wheel.dir && absDelta >= 18) ||
            (absDelta >= 30 && absDelta > wheel.ema * 2.5 + 12));
        if (!canUnlock) {
          wheel.ema = wheel.ema * 0.7 + absDelta * 0.3;
          wheel.timer = setTimeout(() => {
            wheel.locked = false;
            wheel.ema = 0;
          }, WHEEL_IDLE);
          return;
        }
        wheel.locked = false;
      }

      wheel.ema = absDelta;
      const { anchor } = catchAt();
      if (!wheel.sum) state.goal = anchor;
      wheel.sum += delta;
      if (Math.abs(wheel.sum) >= WHEEL_COMMIT) {
        const direction = Math.sign(wheel.sum);
        wheel.sum = 0;
        wheel.locked = true;
        wheel.dir = direction;
        wheel.cooldownUntil = now + WHEEL_COOLDOWN;
        release(anchor, direction);
        wheel.timer = setTimeout(() => {
          wheel.locked = false;
          wheel.ema = 0;
        }, WHEEL_IDLE);
        return;
      }
      // Short of the commit, the camera leans that way and waits.
      showPull(anchor, Math.sign(wheel.sum), Math.abs(wheel.sum) / WHEEL_COMMIT, 'wheel');
      state.held = true;
      state.trip = null;
      state.pendingFlight = null;
      state.velocity = 0;
      state.position = pulled(anchor, (wheel.sum / WHEEL_COMMIT) * 0.12);
      state.wake();
      wheel.timer = setTimeout(() => {
        wheel.sum = 0;
        release(anchor, 0);
      }, WHEEL_RELEASE);
    };

    show();
    const options = { passive: false } as const;
    window.addEventListener('touchstart', onTouchStart, options);
    window.addEventListener('touchmove', onTouchMove, options);
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    window.addEventListener('wheel', onWheel, options);
    // Cards join the page once a graduate is found; they must be placed before they are seen.
    const observer = new MutationObserver(paint);
    if (root) observer.observe(root, { childList: true });
    return () => {
      cancelAnimationFrame(frame);
      frame = 0;
      clearTimeout(wheel.timer);
      observer.disconnect();
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('wheel', onWheel);
    };
  }, [canCrossCutRef, fadeRef, headerRef, motion, reducedMotion]);

  useEffect(() => () => clearTimeout(flightTimer.current), []);

  return { mainRef, pullRef, pull, active, flying, goTo };
}
