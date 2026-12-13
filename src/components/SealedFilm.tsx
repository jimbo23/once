import { useState, type SubmitEvent } from "react";
import Image from "next/image";
import { FiArrowRight, FiCamera, FiCheck, FiHelpCircle, FiImage, FiLock, FiUser } from "react-icons/fi";
import { formatEventTime, LOOKS, type EventConfig, type FilmState, type Guest } from "@/lib/film";
import { DevelopingFilm, Reminder } from "./DevelopingFilm";
import { Sheet } from "./Sheet";
import { Wordmark } from "./Wordmark";
import styles from "./Invitation.module.css";

type InvitationProps = {
  event: EventConfig;
  phase: Exclude<FilmState, "revealed">;
  now: number;
  guest: Guest | null;
  used: number;
  onJoin: (guest: Guest) => void;
  onOpen: () => void;
  onPreview: () => void;
};

function Countdown({ target, now, reveal }: { target: string; now: number; reveal: boolean }) {
  const remaining = Math.max(0, Math.ceil((Date.parse(target) - now) / 1000));
  const values = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
  return (
    <div className={styles.clock}>
      <div className={styles.divider}>{reveal ? "Album opens in" : "Camera opens in"}</div>
      <div role="timer" className={styles.numbers}>
        {values.map((n, i) => (
          <div key={i}>
            <strong>{String(n).padStart(2, "0")}</strong>
            <span>{["Days", "Hours", "Min", "Sec"][i]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function JoinForm({ live, onJoin }: { live: boolean; onJoin: InvitationProps["onJoin"] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function join(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) return setError("Enter your first name to join.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/join", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (response.ok) onJoin(data);
      else setError(data.error || "Couldn’t join the roll. Try again.");
    } catch {
      setError("Couldn’t connect. Check your signal and try again.");
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={join} className={styles.form}>
      <label className={styles.name}>
        <span className="sr-only">Your first name</span>
        <FiUser aria-hidden />
        <input type="text" name="name" maxLength={40} placeholder="Your first name" autoComplete="given-name"
          autoCapitalize="words" enterKeyHint="go" required readOnly={busy} aria-invalid={!!error} onChange={() => setError("")} />
      </label>
      {error && <p className="text-sm font-medium text-[#a0230e]" role="alert">{error}</p>}
      <button type="submit" className={styles.primary} disabled={busy}>
        {busy ? "Joining…" : live ? "Open camera" : "Join the roll"}
        {live ? <FiCamera aria-hidden /> : <FiArrowRight aria-hidden />}
      </button>
    </form>
  );
}

function Guide({ event, onClose }: { event: EventConfig; onClose: () => void }) {
  const steps = [
    ["Claim your roll", "Enter your first name so people know which photos you took. No account or app needed."],
    ["Point and shoot", `Take up to ${event.shots} ${event.shots === 1 ? "photo" : "photos"} between ${formatEventTime(event.startsAt, event)} and ${formatEventTime(event.endsAt, event)}. You can also add photos from this device.`],
    ["Keep your shots safe", "If the signal drops, your photos wait on this device. Reopen this page in the same browser before the reveal to finish uploading."],
    ["Come back for the reveal", `Everyone with this link can see and download the album from ${formatEventTime(event.revealsAt, event)}.`],
  ];
  return (
    <Sheet title="How it works" onClose={onClose} className="w-[30rem]">
      <ol className="divide-y divide-dashed divide-black/25 px-5 sm:px-7">
        {steps.map(([title, copy], i) => (
          <li key={title} className="flex gap-4 py-5">
            <span className="mt-0.5 font-mono text-sm text-[#a23019]">0{i + 1}</span>
            <div><h3 className="font-bold">{title}</h3><p className="mt-1 text-[.9375rem] leading-relaxed text-[#575248]">{copy}</p></div>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

export function SealedFilm({ event, phase, now, guest, used, onJoin, onOpen, onPreview }: InvitationProps) {
  const [guide, setGuide] = useState(false);
  const live = phase === "live";
  const developing = phase === "developing";
  const full = used >= event.shots;
  const date = new Date(event.startsAt).toLocaleDateString("en-GB", {
    timeZone: event.timeZone, day: "2-digit", month: "short", year: "numeric",
  });
  return (
    <div className={styles.invitation}>
      <header className={styles.header}>
        <Wordmark />
        <button onClick={() => setGuide(true)} aria-haspopup="dialog"><FiHelpCircle />How it works</button>
      </header>
      <section className={styles.poster} aria-label="Your disposable camera">
        <div className={styles.scene}>
          <div className={styles.camera}>
            <picture>
              <source media="(max-width: 53rem), (max-height: 32rem)" srcSet="/camera-phone.webp" />
              <Image loading="eager" fetchPriority="high" unoptimized src="/camera.webp" alt="" width={1680} height={980} draggable={false} />
            </picture>
            <svg viewBox="0 0 128 108" aria-hidden className={styles.rays}>
              <path d="M14 87Q10 65 17 23L24 2L31 9L20 86ZM37 90Q51 54 81 22L93 13L95 23L43 94ZM57 101Q87 75 119 69L127 78L62 107Z" fill="currentColor" />
            </svg>
          </div>
        </div>
        <div className={styles.stock} aria-hidden>
          <span>{LOOKS[event.look].name} <b>✦</b> {event.shots} EXP.</span><span className={styles.barcode} />
        </div>
      </section>
      <section className={styles.paper}>
        <div className={styles.content}>
          <time className={styles.date} dateTime={event.startsAt}>{date}</time>
          <h1 className={event.name.length > 22 ? styles.longTitle : undefined}>
            {event.name.split(/(&)/).map((part, i) => part === "&" ? <em key={i}>&amp;</em> : part)}
          </h1>
          <p className={styles.intro}>{developing ? "The film is in the darkroom." : guest ? (
            live ? `${guest.name}, ${full ? "your roll is full." : `you have ${event.shots - used} ${event.shots - used === 1 ? "shot" : "shots"} left.`}` : `You’re on the roll, ${guest.name}.`
          ) : <>Your disposable camera. <span>{event.shots} {event.shots === 1 ? "shot" : "shots"}, one shared album.</span></>}</p>
          {live ? (
            <div className={styles.live}><span />Camera live until {formatEventTime(event.endsAt, event)}</div>
          ) : <Countdown now={now} target={developing ? event.revealsAt : event.startsAt} reveal={developing} />}
          {developing ? <DevelopingFilm event={event} /> : !guest ? (
            <JoinForm onJoin={onJoin} live={live} />
          ) : live && !full ? (
            <button className={styles.primary} onClick={onOpen}><FiCamera /> Open camera</button>
          ) : (
            <div className={styles.joined}>
              <p><FiCheck />{full ? "Every frame is taken." : `Opens ${formatEventTime(event.startsAt, event)}.`}</p>
              <Reminder event={event} reveal={full} />
            </div>
          )}
          {!developing && <p className={styles.note}><FiLock aria-hidden />Album opens {formatEventTime(event.revealsAt, event)}</p>}
          <div className={styles.samples}>
            {phase === "sealed" && <button className={styles.preview} onClick={onOpen}>
              <FiCamera aria-hidden /> Try camera
            </button>}
            <button className={styles.preview} onClick={onPreview} aria-haspopup="dialog">
              <FiImage aria-hidden /> Preview film
            </button>
          </div>
        </div>
      </section>
      {guide && <Guide event={event} onClose={() => setGuide(false)} />}
    </div>
  );
}
