'use client';

import { useSyncExternalStore } from 'react';
import type { Guest, Profile } from './types';

/** A value kept in the browser. It is null on the server and until the page has loaded. */
function createStoredValue<T>(key: string) {
  const listeners = new Set<() => void>();
  let cache: { raw: string | null; value: T | null } = { raw: null, value: null };

  const read = () => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch {
      return cache.value;
    }
    if (raw !== cache.raw) cache = { raw, value: raw ? (JSON.parse(raw) as T) : null };
    return cache.value;
  };

  const set = (value: T | null) => {
    const raw = value === null ? null : JSON.stringify(value);
    try {
      if (raw === null) localStorage.removeItem(key);
      else localStorage.setItem(key, raw);
    } catch {
      // Storage is blocked: keep the value for this visit only.
    }
    cache = { raw, value };
    listeners.forEach((listener) => listener());
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };

  return { read, set, use: () => useSyncExternalStore(subscribe, read, () => null) };
}

/** Who is on the journey. Remembered on this device once their student ID is found, so the next visit opens on today's station. */
export const profileStore = createStoredValue<Profile>('graduate-journey:graduate');
/** Who each graduate invites, by graduate ID. Names never leave this device: nothing sends them anywhere. */
export const guestsStore = createStoredValue<Record<string, Guest[]>>('graduate-journey:guests');
/** Whether someone on this device has moved from one station to another, after which the swipe cue stays away. */
export const movedStationsStore = createStoredValue<boolean>('graduate-journey:moved-stations');
/** The graduates who have used the top bar on this device, by graduate ID, after which its tip stays away for them. */
export const ribbonTipStore = createStoredValue<string[]>('graduate-journey:ribbon-tip-seen');
/** When each graduate confirmed they will attend, by graduate ID. Kept on this device: the prototype has no server. */
export const attendanceStore = createStoredValue<Record<string, number>>('graduate-journey:attendance');
/** A day chosen with the date control, as a timestamp. Null means the real time. */
export const previewTimeStore = createStoredValue<number>('graduate-journey:preview-time');

/** A value kept for this visit only. */
function createValue<T>() {
  const listeners = new Set<() => void>();
  let value: T | null = null;
  const read = () => value;
  const set = (next: T | null) => {
    value = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return { read, set, use: () => useSyncExternalStore(subscribe, read, () => null) };
}

/**
 * The marker picked on the campus map, by its name: its name stays shown, and a picked car park or bus stop fills its card. Picked by a
 * finger, it also shows its Google Maps link beside it.
 */
export const pickedMarkerStore = createValue<{ label: string; touch: boolean }>();

const TICK = 30_000;
const currentTick = () => Math.floor(Date.now() / TICK) * TICK;
const subscribeToClock = (listener: () => void) => {
  const timer = setInterval(listener, 1000);
  return () => clearInterval(timer);
};

/** The time the journey runs on: the previewed day, or the real time. Null on the server. */
export function useNow() {
  const real = useSyncExternalStore(subscribeToClock, currentTick, () => null);
  return previewTimeStore.use() ?? real;
}

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const subscribeToMotion = (listener: () => void) => {
  const query = matchMedia(reducedMotionQuery);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};
export const useReducedMotion = () => useSyncExternalStore(subscribeToMotion, () => matchMedia(reducedMotionQuery).matches, () => false);
