"use client";

import { useSyncExternalStore } from "react";

let currentTimestampMs = 0;
let intervalHandle: ReturnType<typeof setInterval> | null = null;
const subscribers = new Set<() => void>();

function getClientSnapshot(): number {
  return currentTimestampMs;
}

function getServerSnapshot(): number {
  return 0;
}

function startIstTicker() {
  if (typeof window === "undefined" || intervalHandle !== null) return;
  currentTimestampMs = Date.now();
  intervalHandle = setInterval(() => {
    const now = Date.now();
    const prevMinute = Math.floor(currentTimestampMs / 60000);
    const nextMinute = Math.floor(now / 60000);
    if (nextMinute !== prevMinute || currentTimestampMs === 0) {
      currentTimestampMs = now;
      subscribers.forEach((listener) => listener());
    }
  }, 1000);
}

function subscribe(listener: () => void): () => void {
  subscribers.add(listener);
  if (subscribers.size === 1) {
    startIstTicker();
  }
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0 && intervalHandle !== null) {
      clearInterval(intervalHandle);
      intervalHandle = null;
    }
  };
}

/**
 * Hydration-safe live IST clock tick hook.
 * Returns 0 during SSR/prerender (safe under Next.js cacheComponents) and
 * updates immediately post-mount and on every IST minute rollover.
 */
export function useIstNowMs(): number {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
