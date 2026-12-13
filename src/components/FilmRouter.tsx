"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { EventConfig, Photo } from "@/lib/film";
import { useGuest, useSchedule } from "@/lib/hooks";
import { useRoll } from "@/lib/useRoll";
import { SealedFilm } from "./SealedFilm";
import { RecoverShots } from "./RecoverShots";

const Camera = dynamic(() => import("./Camera").then(m => m.Camera), {
  loading: () => <p className="grid min-h-dvh place-items-center bg-[#161612] text-white" role="status">Opening camera…</p>,
});
const FilmEditor = dynamic(() => import("./FilmEditor").then(m => m.FilmEditor));
const RevealedFilm = dynamic(() => import("./RevealedFilm").then(m => m.RevealedFilm));

export function FilmRouter({ initialEvent, serverTime }: { initialEvent: EventConfig; serverTime: number }) {
  const { event, phase, now, offset } = useSchedule(initialEvent, serverTime);
  const { guest, remember } = useGuest();
  const [camera, setCamera] = useState<"live" | "test" | null>(null);
  const [preview, setPreview] = useState<string | File | null>(null);
  const roll = useRoll(guest, event, offset);

  if (camera === "test") {
    return (
      <main>
        <Camera event={event} onClose={() => setCamera(null)}
          onTest={file => { setPreview(file); setCamera(null); }} />
      </main>
    );
  }
  if (phase === "live" && guest && camera === "live") {
    return <main><Camera event={event} guest={guest} roll={roll} onClose={() => setCamera(null)} /></main>;
  }

  const unsent = guest && (roll.pending > 0 || (roll.error && phase === "live")) && (
    <aside className="flex flex-wrap items-center justify-center gap-x-4 bg-[#ffd04c] px-4 py-2 text-sm" role="status">
      <span>{roll.error ?? `Uploading ${roll.pending} ${roll.pending === 1 ? "photo" : "photos"}… Keep this page open.`}</span>
      {roll.unknownGuest && !roll.pending ? (
        <button className="min-h-11 font-bold underline" onClick={() => remember(null)}>Rejoin</button>
      ) : roll.error && (
        <button className="min-h-11 font-bold underline" onClick={roll.retry}>Retry</button>
      )}
      {roll.pending > 0 && <RecoverShots guestId={guest.id} />}
    </aside>
  );

  return (
    <main>
      {unsent}
      {phase === "revealed" ? <Album event={event} /> : (
        <SealedFilm event={event} phase={phase} now={now} guest={guest} used={roll.used}
          onJoin={person => { remember(person); if (phase === "live") setCamera("live"); }}
          onOpen={() => setCamera(phase === "live" ? "live" : "test")}
          onPreview={() => setPreview("/toast.webp")} />
      )}
      {preview && <FilmEditor src={preview} initialLook={event.look} sample onClose={() => setPreview(null)} />}
    </main>
  );
}

function Album({ event }: { event: EventConfig }) {
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/photos", { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Album unavailable");
        setPhotos((await response.json()).photos);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  if (photos) return <RevealedFilm photos={photos} event={event} />;
  return (
    <div className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center">
      <h1 className="font-display text-5xl" role="status">{failed ? "Couldn’t open the album." : "Opening the album…"}</h1>
      {failed && <button className="min-h-12 rounded-lg bg-[#191915] px-8 text-white"
        onClick={() => { setFailed(false); setAttempt(a => a + 1); }}>Try again</button>}
    </div>
  );
}
