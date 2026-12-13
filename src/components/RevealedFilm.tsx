import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  FiArrowLeft, FiArrowRight, FiCamera, FiChevronDown, FiDownload,
  FiEdit3, FiFilm, FiGrid, FiX,
} from "react-icons/fi";
import { FilmEditor } from "@/components/FilmEditor";
import { Wordmark } from "@/components/Wordmark";
import { formatEventTime, type EventConfig, type Photo } from "@/lib/film";
import { savePhotoBlob } from "@/lib/save-photo";
import styles from "./RevealedFilm.module.css";

function frameNumber(index: number) {
  return String(index + 1).padStart(3, "0");
}

export function RevealedFilm({ photos, event, onExit }: {
  photos: Photo[];
  event: EventConfig;
  onExit?: () => void;
}) {
  const [guest, setGuest] = useState("");
  const [newest, setNewest] = useState(false);
  const [strip, setStrip] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const guests = useMemo(() => {
    const names = new Set<string>();
    for (const photo of photos) names.add(photo.guestName);
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [photos]);
  const visible = useMemo(() => {
    // Both feeds are ordered by capture time, but host previews arrive newest first.
    const descending = photos.length > 1 &&
      Date.parse(photos[0].capturedAt) > Date.parse(photos[photos.length - 1].capturedAt);
    if (!guest && newest === descending) return photos;
    const frames = guest ? photos.filter(p => p.guestName === guest) : [...photos];
    return newest === descending ? frames : frames.reverse();
  }, [photos, guest, newest]);

  function returnToStart() {
    if (sheet.current && sheet.current.getBoundingClientRect().top < 0) {
      sheet.current.scrollIntoView();
    }
  }

  return (
    <div className={styles.album}>
      <div className="mx-auto max-w-[1480px] px-4 pb-12 sm:px-7 lg:px-12">
        <header className="flex min-h-18 items-center justify-between gap-3 border-b py-3 sm:min-h-21">
          <div className="text-[#ed4526]"><Wordmark /></div>
          <div className="flex items-center gap-5">
            <time dateTime={event.startsAt} className={`font-mono text-xs tracking-widest uppercase ${onExit ? "hidden sm:block" : ""}`}>
              {new Date(event.startsAt).toLocaleDateString("en-GB", {
                day: "2-digit", month: "short", year: "numeric", timeZone: event.timeZone,
              })}
            </time>
            {onExit ? (
              <button type="button" className="flex min-h-11 items-center gap-2 font-semibold" onClick={onExit}>
                <FiArrowLeft aria-hidden /> Exit preview
              </button>
            ) : <span aria-hidden className={styles.barcode} />}
          </div>
        </header>

        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 py-7 sm:py-10">
          <h1 className="font-display text-[clamp(3rem,8vw,7.5rem)] leading-[0.95] tracking-[-0.045em] [overflow-wrap:anywhere]">
            {event.name}
          </h1>
          {photos.length > 0 && (
            <p className="flex items-center gap-3 font-mono text-xs tracking-wide uppercase sm:pb-1 sm:text-sm">
              {photos.length} {photos.length === 1 ? "photo" : "photos"}
              <span aria-hidden className={styles.star} />
              {guests.length} {guests.length === 1 ? "guest" : "guests"}
            </p>
          )}
        </div>

        {photos.length === 0 ? (
          <div className="grid min-h-[52dvh] place-content-center justify-items-center border-t px-4 text-center">
            <div aria-hidden className={`${styles.negative} ${styles.emptyFrame}`}>
              <FiCamera size={44} strokeWidth={1.5} />
              <span className="absolute bottom-2 left-8 font-mono text-xs">00A</span>
            </div>
            <h2 className="mt-8 font-display text-5xl tracking-tight">An empty roll</h2>
            <p className="mt-2">No photos have been added to this album.</p>
          </div>
        ) : (
          <div ref={sheet} className={styles.sheet}>
            <div className={styles.toolbar}>
              <label className={styles.select}>
                <span className="truncate">{guest || "All guests"}</span>
                <FiChevronDown aria-hidden />
                <select aria-label="Filter by guest" value={guest} onChange={e => {
                  setGuest(e.target.value);
                  returnToStart();
                }}>
                  <option value="">All guests</option>
                  {guests.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
              <label className={styles.select}>
                <span>{newest ? "Newest" : "Oldest"}<span className={styles.first}> first</span></span>
                <FiChevronDown aria-hidden />
                <select aria-label="Photo order" value={newest ? "newest" : "oldest"} onChange={e => {
                  setNewest(e.target.value === "newest");
                  returnToStart();
                }}>
                  <option value="oldest">Oldest first</option>
                  <option value="newest">Newest first</option>
                </select>
              </label>
              <div role="group" aria-label="Album view" className="ml-auto flex">
                <button type="button" aria-label="Grid" aria-pressed={!strip} onClick={() => { setStrip(false); returnToStart(); }}>
                  <FiGrid aria-hidden size={19} /><span className="hidden sm:inline">Grid</span>
                </button>
                <button type="button" aria-label="Film strip" aria-pressed={strip} onClick={() => { setStrip(true); returnToStart(); }}>
                  <FiFilm aria-hidden size={20} /><span className="hidden sm:inline">Film strip</span>
                </button>
              </div>
            </div>
            <p className="sr-only" role="status">Showing {visible.length} of {photos.length} photos</p>
            <ContactSheet key={`${guest}:${newest}:${strip}`} photos={visible} strip={strip} onOpen={setSelected} />
          </div>
        )}
      </div>
      {selected !== null && visible[selected] && (
        <Viewer photos={visible} start={selected} event={event} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

// Mount one page near the viewport at a time. The viewer can traverse the entire roll.
const pageSize = 60;
type SheetProps = {
  photos: Photo[];
  strip: boolean;
  onOpen: (index: number) => void;
};

const ContactSheet = memo(function ContactSheet({ photos, strip, onOpen }: SheetProps) {
  const [pages, setPages] = useState(1);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!more.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setPages(pages + 1);
    }, { rootMargin: "900px" });
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [pages]);

  return (
    <>
      <div className={strip ? `${styles.negative} ${styles.strip}` : styles.grid}>
        {Array.from({ length: pages }, (_, page) => (
          <PhotoPage key={page} page={page} photos={photos} strip={strip} onOpen={onOpen} />
        ))}
      </div>
      {pages * pageSize < photos.length && (
        <button type="button" className="mx-auto mt-6 block min-h-11 underline" ref={more} onClick={() => setPages(pages + 1)}>
          Show more photos
        </button>
      )}
    </>
  );
});

// Appending a page must not rebuild thousands of buttons already on the sheet.
const PhotoPage = memo(function PhotoPage({ page, photos, strip, onOpen }: SheetProps & { page: number }) {
  const start = page * pageSize;
  return Array.from({ length: Math.min(pageSize, photos.length - start) }, (_, offset) => {
    const index = start + offset;
    const photo = photos[index];
    return (
      <button
        type="button"
        key={photo.id}
        className={styles.frame}
        onClick={() => onOpen(index)}
        aria-label={`Open photo ${index + 1} by ${photo.guestName}`}
        aria-haspopup="dialog"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.thumbnailUrl} alt="" loading="lazy" decoding="async" />
        <span className="flex items-center gap-2 py-2 text-sm font-medium">
          <span className="font-mono text-xs">{frameNumber(index)}{strip && "A"}</span>
          <span className="truncate">{photo.guestName}</span>
          {strip && <span className="ml-auto font-mono text-xs tracking-[0.16em]">ONCE</span>}
        </span>
      </button>
    );
  });
});

function Viewer({ photos, start, event, onClose }: {
  photos: Photo[];
  start: number;
  event: EventConfig;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<React.Touch | null>(null);
  const [index, setIndex] = useState(start);
  const [editing, setEditing] = useState(false);
  const photo = photos[index];
  const multiple = photos.length > 1;

  useLayoutEffect(() => {
    const viewer = dialog.current!;
    viewer.showModal();
    return () => viewer.close();
  }, []);

  function advance(step: number) {
    setIndex(current => (current + step + photos.length) % photos.length);
  }

  return (
    <>
      <dialog
        ref={dialog}
        aria-label="Photo viewer"
        className={styles.viewer}
        onCancel={onClose}
        onKeyDown={e => {
          if (e.key === "ArrowLeft") advance(-1);
          if (e.key === "ArrowRight") advance(1);
        }}
      >
        <div className="flex items-center justify-between px-4 sm:px-7">
          <span className="font-mono text-xs tracking-widest uppercase">
            Frame <span className="text-[#ffd04c]">{frameNumber(index)}</span> / {photos.length}
          </span>
          <button type="button" className={styles.round} aria-label="Close photo" onClick={onClose}>
            <FiX size={25} />
          </button>
        </div>
        <div
          className={styles.stage}
          onTouchStart={e => {
            touch.current = multiple && e.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1
              ? e.touches[0] : null;
          }}
          onTouchCancel={() => { touch.current = null; }}
          onTouchEnd={e => {
            const start = touch.current;
            touch.current = null;
            if (!start || e.touches.length || (window.visualViewport?.scale ?? 1) > 1) return;
            const dx = e.changedTouches[0].clientX - start.clientX;
            const dy = e.changedTouches[0].clientY - start.clientY;
            if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) advance(dx < 0 ? 1 : -1);
          }}
        >
          <FullFrame key={photo.id} photo={photo} />
        </div>
        <div className={styles.caption}>
          {multiple && (
            <button type="button" className={styles.round} aria-label="Previous photo" onClick={() => advance(-1)}>
              <FiArrowLeft size={22} />
            </button>
          )}
          <p className="min-w-0 text-center" aria-live="polite" aria-atomic="true">
            <span className="sr-only">Photo {index + 1} of {photos.length}. </span>
            <span className="block truncate font-semibold">By {photo.guestName}</span>
            <time className="font-mono text-xs text-[#d1cabc]" dateTime={photo.capturedAt}>
              {formatEventTime(photo.capturedAt, event)}
            </time>
          </p>
          {multiple && (
            <button type="button" className={styles.round} aria-label="Next photo" onClick={() => advance(1)}>
              <FiArrowRight size={22} />
            </button>
          )}
        </div>
        <PhotoActions key={photo.id} photo={photo} onEdit={() => setEditing(true)} />
      </dialog>
      {editing && (
        <FilmEditor
          src={photo.originalUrl}
          initialLook={photo.url === photo.originalUrl ? "original" : event.look}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}

function FullFrame({ photo }: { photo: Photo }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  return (
    <>
      {status !== "ready" && photo.thumbnailUrl !== photo.url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="absolute size-full object-contain" src={photo.thumbnailUrl} alt="" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className={`absolute size-full object-contain ${status !== "ready" ? "opacity-0" : ""}`}
        alt={`Photo by ${photo.guestName}`}
        src={photo.url}
        decoding="async"
        fetchPriority="high"
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("error")}
      />
      {status === "error" && (
        <p role="alert" className="absolute inset-x-0 bottom-0 bg-black/80 p-2 text-center">
          Couldn’t load the full-size photo.
        </p>
      )}
    </>
  );
}

function PhotoActions({ photo, onEdit }: { photo: Photo; onEdit: () => void }) {
  const [saving, setSaving] = useState("");
  const [recovery, setRecovery] = useState<{ src: string; blob?: Blob } | null>(null);
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => request.current?.abort(), []);

  async function save(original: boolean) {
    const src = original ? photo.originalUrl : photo.url;
    const controller = new AbortController();
    request.current = controller;
    setSaving(src);
    setRecovery(null);
    try {
      let blob = recovery?.src === src ? recovery.blob : undefined;
      if (!blob) {
        const response = await fetch(src, { signal: controller.signal });
        if (!response.ok) throw new Error(`Photo download failed (${response.status})`);
        blob = await response.blob();
        if (controller.signal.aborted) return;
        // A slow mobile fetch can consume the tap. Keep the bytes for a fresh gesture.
        if (navigator.maxTouchPoints && navigator.userActivation?.isActive === false) {
          setRecovery({ src, blob });
          return;
        }
      }
      await savePhotoBlob(blob, `once-${photo.id}${original ? "-original" : ""}`);
    } catch {
      if (!controller.signal.aborted) setRecovery({ src });
    } finally {
      if (!controller.signal.aborted) setSaving("");
    }
  }

  return (
    <div className={styles.actions}>
      {recovery && (
        recovery.blob ? (
          <p role="status" className="mb-2 text-center text-sm">Photo ready. Tap “Save now” to finish.</p>
        ) : (
          <p role="alert" className="text-center text-sm">
            Couldn’t download. Try again or{" "}
            <a className="inline-flex min-h-11 items-center underline" href={recovery.src} target="_blank" rel="noreferrer">
              open the full photo to save it manually
            </a>.
          </p>
        )
      )}
      <div className="flex justify-center">
        <button type="button" disabled={!!saving} onClick={() => save(false)}>
          <FiDownload aria-hidden />
          {saving === photo.url ? "Saving…" : recovery?.src === photo.url && recovery.blob ? "Save now" : "Save photo"}
        </button>
        {photo.url !== photo.originalUrl && (
          <button type="button" disabled={!!saving} onClick={() => save(true)}>
            <FiDownload aria-hidden />
            {saving === photo.originalUrl ? "Saving…" : recovery?.src === photo.originalUrl && recovery.blob ? "Save now" : "Save original"}
          </button>
        )}
        <button type="button" disabled={!!saving} onClick={onEdit}>
          <FiEdit3 aria-hidden />Edit a copy
        </button>
      </div>
    </div>
  );
}
