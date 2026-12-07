'use client';

import { useSyncExternalStore } from 'react';
import type { Profile } from './types';

/**
 * A value kept in the browser under `key`, or for this visit only when `key` is null. It is null on the server and until
 * the page has loaded.
 */
function createStoredValue<T>(key: string | null) {
  const listeners = new Set<() => void>();
  let cache: { raw: string | null; value: T | null } = { raw: null, value: null };

  const read = () => {
    if (key === null) return cache.value;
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
    if (key !== null) {
      try {
        if (raw === null) localStorage.removeItem(key);
        else localStorage.setItem(key, raw);
      } catch {
        // Storage is blocked: keep the value for this visit only.
      }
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

/** Who is on the journey. Not remembered: every visit starts at the student ID check. */
export const profileStore = createStoredValue<Profile>(null);
/** When each graduate confirmed they will attend, by graduate ID. Kept on this device: the prototype has no server. */
export const attendanceStore = createStoredValue<Record<string, number>>('graduate-journey:attendance');
/** A day chosen with the date control, as a timestamp. Null means the real time. */
export const previewTimeStore = createStoredValue<number>('graduate-journey:preview-time');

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
