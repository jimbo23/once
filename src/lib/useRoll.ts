"use client";

import { useEffect, useRef, useState } from "react";
import type { EventConfig, Guest } from "@/lib/film";
import { acknowledge, enqueue, inventory, nextShot, StorageError, type Inventory, type Shot } from "./rollStore";

class UploadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function fetchIds(guestId: string): Promise<string[]> {
  const response = await fetch("/api/photos/count", {
    headers: { "X-Guest-Id": guestId }, cache: "no-store", signal: AbortSignal.timeout(12_000),
  });
  if (response.status === 404) throw new UploadError("Guest not found. Rejoin the event.", 404);
  if (!response.ok) throw new Error("Count unavailable");
  const { ids } = await response.json();
  if (!Array.isArray(ids)) throw new Error("Missing roll");
  return ids;
}

async function upload({ photo, guestId, id, capturedAt }: Shot) {
  const body = new FormData();
  body.append("photo", photo, `${id}.jpg`);
  body.append("guestId", guestId);
  body.append("id", id);
  body.append("capturedAt", capturedAt);
  const response = await fetch("/api/photos/upload", {
    method: "POST", body, signal: AbortSignal.timeout(60_000),
  });
  const result = await response.json();
  if (!response.ok) throw new UploadError(result.error || "Upload failed.", response.status);
  if (result.id !== id) throw new Error("Upload not confirmed");
}

export type Roll = {
  used: number;
  pending: number;
  ready: boolean;
  unknownGuest: boolean;
  error: string | null;
  retry: () => void;
  save: (photo: Blob, capturedAt: string) => Promise<void>;
};

const empty = { guestId: "", used: 0, pending: 0, ready: false, unknownGuest: false, error: null as string | null };

export function useRoll(guest: Guest | null, event: EventConfig, clockOffset = 0): Roll {
  const guestId = guest?.id;
  const [state, setState] = useState(empty);
  const worker = useRef<(Pick<Roll, "retry" | "save"> & { guestId: string }) | null>(null);

  useEffect(() => {
    if (!guestId) return;
    const id = guestId;
    let roll: Inventory | undefined;
    let stopped = false;
    let running = false;
    let refreshRequested = false;
    let retryTimer: number | undefined;
    let delay = 3_000;

    function publish(next: Inventory | undefined, error: string | null = null, blocked = false, unknownGuest = false) {
      roll = next;
      if (stopped) return;
      const pending = roll?.pending.length ?? 0;
      setState({
        guestId: id, pending, error, unknownGuest, ready: !!roll && !blocked,
        used: Math.min(event.shots, (roll?.saved.length ?? 0) + pending),
      });
    }

    async function sync(refresh: boolean) {
      if (stopped) return;
      if (running) {
        refreshRequested ||= refresh;
        return;
      }
      running = true;
      window.clearTimeout(retryTimer);
      try {
        if (refresh) {
          // A prior count survives reloads. Never assume a returning guest has an empty roll.
          publish(await inventory(id));
          if (stopped) return;
          const ids = await fetchIds(id);
          if (stopped) return;
          publish(await acknowledge(id, ids));
        }
        while (!stopped && roll?.pending.length) {
          const shot = await nextShot(roll.pending[0]);
          if (stopped) return;
          if (!shot) {
            // Another tab may have uploaded it first.
            publish(await inventory(id));
            continue;
          }
          await upload(shot);
          publish(await acknowledge(id, [shot.id]));
        }
        delay = 3_000;
      } catch (cause) {
        if (stopped) return;
        if (cause instanceof StorageError) {
          publish(roll, cause.message, true);
        } else if (cause instanceof UploadError && [403, 404, 409].includes(cause.status)) {
          publish(roll, cause.message, true, cause.status === 404);
        } else {
          const message = !roll ? "Connect to load your roll." : roll.pending.length
            ? "Photos on this device only. Retrying upload." : "Can’t sync. Photos will queue here.";
          publish(roll, cause instanceof UploadError ? cause.message : message);
          retryTimer = window.setTimeout(retry, delay);
          delay = Math.min(delay * 2, 60_000);
        }
      } finally {
        running = false;
        if (refreshRequested) {
          refreshRequested = false;
          retry();
        }
      }
    }

    function retry() { void sync(true); }
    function resume() { if (!document.hidden) retry(); }

    worker.current = {
      guestId: id,
      retry,
      async save(photo, capturedAt) {
        const shot = { guestId: id, photo, capturedAt, id: crypto.randomUUID() };
        const next = await enqueue(shot, event.shots);
        publish(next);
        if (!next) throw new Error("Roll unavailable. Photo not saved.");
        if (!next.pending.includes(shot.id)) throw new Error("No shots left. Photo not saved.");
        void sync(false);
      },
    };
    retry();
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stopped = true;
      worker.current = null;
      window.clearTimeout(retryTimer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [guestId, event.shots]);

  return {
    ...(state.guestId === guestId ? state : empty),
    retry: () => worker.current?.retry(),
    async save(photo: Blob, capturedAt: string) {
      const time = Date.parse(capturedAt) + clockOffset;
      if (time < Date.parse(event.startsAt) || time >= Date.parse(event.endsAt)) {
        throw new Error("Camera closed. Photo not saved.");
      }
      if (!worker.current || worker.current.guestId !== guestId) throw new Error("Roll unavailable. Photo not saved.");
      await worker.current.save(photo, new Date(time).toISOString());
    },
  };
}
