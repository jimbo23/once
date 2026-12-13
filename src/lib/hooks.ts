"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getFilmState, type EventConfig, type Guest } from "./film";

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function guestId() {
  try { return localStorage.getItem("guest-id"); } catch { return null; }
}

export function useGuest() {
  const id = useSyncExternalStore(subscribe, guestId, () => null);
  const [session, setSession] = useState<Guest | null>(null);
  const guest = id ? { id, name: localStorage.getItem("guest-name") || "Guest" } : session;

  function remember(next: Guest | null) {
    setSession(next);
    try {
      if (next) {
        localStorage.setItem("guest-name", next.name);
        localStorage.setItem("guest-id", next.id);
      } else {
        localStorage.removeItem("guest-id");
        localStorage.removeItem("guest-name");
      }
      window.dispatchEvent(new Event("storage"));
    } catch {
      // This tab can still use its session when persistent browser storage is disabled.
    }
  }
  return { guest, remember };
}

export function useSchedule(initialEvent: EventConfig, serverTime: number) {
  const [clock, setClock] = useState({ event: initialEvent, now: serverTime, offset: 0 });
  useEffect(() => {
    let offset = serverTime - Date.now();
    let syncing = false;
    const controller = new AbortController();
    const tick = () => {
      if (document.hidden) return;
      const now = Date.now() + offset;
      setClock(previous => {
        const phase = getFilmState(previous.event, now);
        if ((phase === "live" || phase === "revealed") && phase === getFilmState(previous.event, previous.now)
            && previous.offset === offset) return previous;
        return { ...previous, now, offset };
      });
    };
    async function sync() {
      if (document.hidden || syncing) return;
      syncing = true;
      try {
        const response = await fetch("/api/event", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const next = await response.json();
        offset = next.serverTime - Date.now();
        setClock({ event: next.event, now: next.serverTime, offset });
      } catch {
        // A guest can keep shooting offline using the last server schedule.
      } finally { syncing = false; }
    }
    const timer = window.setInterval(tick, 1000);
    const refresh = window.setInterval(sync, 60_000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(refresh);
      controller.abort();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
    };
  }, [initialEvent, serverTime]);
  return { ...clock, phase: getFilmState(clock.event, clock.now) };
}
