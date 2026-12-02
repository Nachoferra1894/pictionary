"use client";

import { useEffect, useRef } from "react";

/** Room sync cadence (locked plan decision: ~1s polling, no WebSockets). */
export const POLL_INTERVAL_MS = 1000;

/**
 * Poll `url` every POLL_INTERVAL_MS while mounted. Never overlaps requests;
 * callbacks are kept in refs so callers can pass inline closures.
 */
export function useRoomPolling<T>(
  url: string | null,
  onData: (data: T) => void,
  onError?: (status: number) => void,
): void {
  const dataRef = useRef(onData);
  const errorRef = useRef(onError);
  useEffect(() => {
    dataRef.current = onData;
    errorRef.current = onError;
  });

  useEffect(() => {
    if (url == null) return;
    let alive = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!alive) return;
        if (!res.ok) {
          errorRef.current?.(res.status);
          return;
        }
        const data = (await res.json()) as T;
        if (alive) dataRef.current(data);
      } catch {
        // Network hiccup: retry on the next tick.
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const id = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [url]);
}
