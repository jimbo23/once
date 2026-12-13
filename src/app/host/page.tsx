"use client";

import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  FiArrowRight, FiCamera, FiDownload, FiEye, FiEyeOff, FiLock, FiLogOut,
  FiRefreshCw, FiSliders, FiTrash2, FiX,
} from "react-icons/fi";
import { RevealedFilm } from "@/components/RevealedFilm";
import { Wordmark } from "@/components/Wordmark";
import { formatEventTime, getFilmState, LOOKS, type EventConfig, type Photo } from "@/lib/film";
import { EventSettings } from "./EventSettings";
import { GuestCard } from "./GuestCard";
import styles from "./host.module.css";

type HostData = {
  event: EventConfig;
  guestCount: number;
  photoCount: number;
  photos: Photo[];
  settingsReady: boolean;
};

type Session = { token: string; data: HostData };
type Panel = "settings" | "downloads" | Photo;

async function request(token: string, change?: EventConfig | { id: string }, signal?: AbortSignal) {
  const response = await fetch("/api/host", {
    method: !change ? "GET" : "id" in change ? "DELETE" : "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(change),
    cache: "no-store",
    signal,
  });
  if (response.status === 401) throw new Error("That host secret didn’t work. Check it and try again.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "The darkroom is unavailable. Try again.");
  return result;
}

function errorMessage(error: unknown) {
  return error instanceof Error && error.name === "Error"
    ? error.message
    : "Couldn’t reach the darkroom. Check your connection and try again.";
}

function SignIn({ onSignIn }: { onSignIn: (session: Session) => void }) {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // Remove the secret kept by earlier versions, even if this visit ends here.
    try { localStorage.removeItem("host-token"); } catch { /* Storage is disabled. */ }
  }, []);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("token")).trim();
    if (!token) return setError("Enter your host secret.");
    setBusy(true);
    setError("");
    try {
      onSignIn({ token, data: await request(token) });
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }

  return (
    <main className={styles.login}>
      <form className={styles.ticket} onSubmit={submit} method="post" autoComplete="off">
        <header className="flex items-center justify-between border-b pb-5">
          <div className="text-[#ed4526]"><Wordmark /></div>
          <span className={styles.meta}><FiLock />Hosts only</span>
        </header>
        <h1 className="mt-8 font-display text-[clamp(3rem,11vw,4.75rem)] leading-none tracking-tight">The <em>darkroom</em><span className="text-[#ed4526]">.</span></h1>
        <p className="mt-3 mb-8 max-w-sm text-base">Set up your wedding camera, share the table cards and collect every photo.</p>
        <label htmlFor="secret" className={styles.label}>Host secret</label>
        <div className="relative">
          <input id="secret" name="token" type={visible ? "text" : "password"} className={`${styles.input} pr-14`}
            required readOnly={busy} spellCheck={false} autoCapitalize="none" aria-describedby="session-note" />
          <button type="button" className="absolute inset-y-0 right-0 grid w-12 place-items-center text-xl" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide host secret" : "Show host secret"}>
            {visible ? <FiEyeOff /> : <FiEye />}
          </button>
        </div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button type="submit" className={`${styles.primary} mt-4 w-full`} disabled={busy}>
          {busy ? "Checking…" : "Enter darkroom"}<FiArrowRight />
        </button>
        <p className="mt-3 text-sm text-[#58544a]" id="session-note">Reloading the page signs you out.</p>
        <footer className="mt-7 flex items-center justify-between border-t border-dashed pt-3">
          <Link href="/" className={styles.link}><FiCamera />Guest camera</Link>
          <span className={styles.barcode} aria-hidden="true" />
        </footer>
      </form>
    </main>
  );
}

function PanelDialog({ title, busy, onClose, children }: {
  title: string; busy: boolean; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="panel-title" onCancel={e => { e.preventDefault(); if (!busy) onClose(); }}>
      <header className="mb-5 flex items-center justify-between gap-2 border-b pb-3">
        <h2 id="panel-title" className="font-display text-4xl">{title}</h2>
        <button type="button" className={styles.action} onClick={onClose} disabled={busy} aria-label="Close"><FiX /></button>
      </header>
      {children}
    </dialog>
  );
}

function Downloads({ token, count }: { token: string; count: number }) {
  const volumes = Math.ceil(count / 100);
  return (
    <>
      <p>Choose the finished film or the original photos without the film look.</p>
      {volumes > 1 && <p className="mt-2 text-sm">Download all {volumes} ZIP files for a complete set, oldest first.</p>}
      {Array.from({ length: volumes }, (_, i) => (
        <form action="/api/host/download" method="post" key={i} className="mt-5 flex flex-wrap items-center gap-2 border-t border-dashed pt-4">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="start" value={i * 100} />
          <div className="mr-auto text-sm max-sm:w-full">
            {volumes === 1 ? `${count} ${count === 1 ? "photo" : "photos"}` : `Vol. ${i + 1} · Photos ${i * 100 + 1}–${Math.min(count, (i + 1) * 100)}`}
          </div>
          <button className={styles.primary} type="submit" name="kind" value="film"><FiDownload />Film ZIP</button>
          <button className={styles.action} type="submit" name="kind" value="original">Originals ZIP</button>
        </form>
      ))}
    </>
  );
}

function ContactSheet({ photos, onDelete }: { photos: Photo[]; onDelete: (photo: Photo) => void }) {
  const [limit, setLimit] = useState(48);
  if (!photos.length) return (
    <div className="mt-6 border-y border-dashed py-12 text-center">
      <FiCamera className="mx-auto mb-2 text-3xl" />
      <p className="font-display text-3xl">The roll is empty.</p>
      <p className="mt-1 text-sm">Guest photos will appear here, newest first.</p>
    </div>
  );
  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {photos.slice(0, limit).map(photo => (
          <figure key={photo.id} className="min-w-0 border-b">
            <a href={photo.url} target="_blank" rel="noopener noreferrer" className="block bg-[#191915]">
              <Image unoptimized src={photo.thumbnailUrl} width={320} height={320} className="aspect-square w-full object-contain" alt={`Open full photo by ${photo.guestName} in a new tab`} />
            </a>
            <figcaption className="flex flex-wrap items-center justify-between gap-x-1 py-1">
              <span className="truncate text-sm font-semibold" title={photo.guestName}>{photo.guestName}</span>
              <button className={`${styles.link} text-[#9e2815]`} onClick={() => onDelete(photo)} aria-label={`Delete photo by ${photo.guestName}`}><FiTrash2 />Delete</button>
            </figcaption>
          </figure>
        ))}
      </div>
      {photos.length > limit && <div className="mt-8 text-center"><button className={styles.action} onClick={() => setLimit(limit + 48)}>Show more photos</button></div>}
    </>
  );
}

const phases = { sealed: "Not yet open", live: "Camera live", developing: "Developing", revealed: "Album open" };

export default function HostPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!session || busy || preview || panel) return;
    const controller = new AbortController();
    let updating = false;
    const timer = setInterval(async () => {
      if (document.hidden || updating) return;
      updating = true;
      try {
        const data = await request(session.token, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setSession({ token: session.token, data });
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("Couldn’t update the roll. Refresh to try again.");
      } finally {
        updating = false;
      }
    }, 30_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [session, busy, preview, panel]);

  if (!session) return <SignIn onSignIn={setSession} />;
  const { token, data } = session;
  const { guestCount, photoCount, photos, event } = data;
  if (preview) return <RevealedFilm event={event} photos={photos} onExit={() => setPreview(false)} />;

  function openPanel(next: Panel | null) {
    setError("");
    setNotice("");
    setPanel(next);
  }

  async function update(change?: EventConfig | { id: string }) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (change) {
        await request(token, change);
        setPanel(null);
        setNotice("id" in change ? "Photo deleted." : "Event settings saved.");
      }
      setSession({ token, data: await request(token) });
      if (!change) setNotice("Roll updated.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.counter}>
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-3 border-b-2 py-5 print:hidden">
          <div className="flex items-center gap-4"><div className="text-[#ed4526]"><Wordmark /></div><span className="hidden border-l pl-4 sm:block"><span className={styles.meta}>Darkroom</span></span></div>
          <div className="flex gap-4 sm:gap-6">
            <button className={styles.link} aria-disabled={busy} onClick={() => update()}><FiRefreshCw />{busy ? "Updating…" : "Refresh"}</button>
            <button className={styles.link} disabled={busy} onClick={() => { setSession(null); openPanel(null); }}><FiLogOut />Sign out</button>
          </div>
        </header>
        <div className="print:hidden">
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <span className={styles.meta}><span className="size-2.5 rounded-full bg-[#ed4526]" />{phases[getFilmState(event)]}</span>
            <button className={styles.action} onClick={() => openPanel("settings")} disabled={busy}><FiSliders />Event settings</button>
          </div>
          <h1 className="mt-2 mb-7 font-display text-[clamp(3.35rem,8vw,7rem)] leading-[.98] tracking-tight wrap-anywhere">{event.name}</h1>
          <div role="status">{notice && <p className="mb-4 border-l-4 border-[#ed4526] pl-3">{notice}</p>}</div>
          {error && !panel && <p className={styles.error} role="alert">{error}</p>}
        </div>
        <div className={styles.order}>
          <section className="min-w-0 print:hidden" aria-label="Event details">
            <dl className="grid grid-cols-3 border-y-2 py-4">
              {[["Guests", guestCount], ["Photos", photoCount], ["Shots each", event.shots]].map(([title, value]) => (
                <div key={title} className="flex flex-col-reverse items-start border-dashed not-first:border-l not-first:pl-3">
                  <dt className={styles.meta}>{title}</dt><dd className="font-display text-[clamp(2.8rem,6vw,4rem)] leading-none">{value}</dd>
                </div>
              ))}
            </dl>
            <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
              <dt>Film stock</dt><dd className="text-right font-semibold">{LOOKS[event.look].name}</dd>
              <dt>Camera opens</dt><dd className="text-right font-semibold">{formatEventTime(event.startsAt, event)}</dd>
              <dt>Camera closes</dt><dd className="text-right font-semibold">{formatEventTime(event.endsAt, event)}</dd>
              <dt>Album opens</dt><dd className="text-right font-semibold">{formatEventTime(event.revealsAt, event)}</dd>
            </dl>
            <p className="mt-3 text-right font-mono text-xs wrap-anywhere">{event.timeZone}</p>
          </section>
          <GuestCard key={event.name} name={event.name} />
        </div>
        <section className="mt-9 border-t-2 pt-5 print:hidden" aria-labelledby="sheet-heading">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-5xl" id="sheet-heading">Contact sheet</h2>
            <div className="flex flex-wrap gap-2">
              <button className={styles.action} disabled={!photoCount || busy} onClick={() => setPreview(true)}><FiEye />Preview album</button>
              <button className={styles.primary} disabled={!photoCount || busy} onClick={() => openPanel("downloads")}><FiDownload />Download all</button>
            </div>
          </div>
          <ContactSheet photos={photos} onDelete={photo => { if (!busy) openPanel(photo); }} />
        </section>
      </div>
      {panel && (
        <PanelDialog title={panel === "settings" ? "Event settings" : panel === "downloads" ? "Download all" : "Delete this photo?"} busy={busy} onClose={() => openPanel(null)}>
          {panel === "settings" ? (
            <EventSettings event={event} settingsReady={data.settingsReady} locked={photoCount > 0} saving={busy} onSave={update} />
          ) : panel === "downloads" ? (
            <Downloads token={token} count={photoCount} />
          ) : (
            <>
              <Image unoptimized src={panel.url} alt={`Photo by ${panel.guestName}`} width={640} height={480} className="max-h-[40vh] w-full bg-[#191915] object-contain" />
              <p className="my-4 wrap-anywhere">This permanently deletes the photo by <strong>{panel.guestName}</strong> and its original. You can’t undo this.</p>
              <div className="flex flex-wrap justify-end gap-2">
                <button className={styles.action} onClick={() => openPanel(null)} disabled={busy}>Keep photo</button>
                <button className={styles.danger} onClick={() => update({ id: panel.id })} disabled={busy}>{busy ? "Deleting…" : "Delete photo"}</button>
              </div>
            </>
          )}
          {error && <p className={styles.error} role="alert">{error}</p>}
        </PanelDialog>
      )}
    </main>
  );
}
