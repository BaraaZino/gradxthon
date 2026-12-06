'use client';

import { useSyncExternalStore } from 'react';
import type { Profile } from './types';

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

export const profileStore = createStoredValue<Profile>('graduate-journey:profile');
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
