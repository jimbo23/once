import { useState, type SubmitEvent } from "react";
import { FiLock } from "react-icons/fi";
import { FilmPicker } from "@/components/FilmPicker";
import { getFilmState, type EventConfig } from "@/lib/film";
import styles from "./host.module.css";

function localTime(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function readTime(form: FormData, field: string, original: string) {
  const value = form.get(field);
  // Keep seconds and the exact UTC offset for untouched and locked fields, even across DST folds.
  if (!value || value === localTime(original)) return original;
  const date = new Date(String(value));
  if (isNaN(date.getTime()) || localTime(date.toISOString()) !== value) return null;
  return date.toISOString();
}

type Props = {
  event: EventConfig;
  locked: boolean;
  settingsReady: boolean;
  saving: boolean;
  onSave: (event: EventConfig) => void;
};

export function EventSettings({ event, locked, settingsReady, saving, onSave }: Props) {
  const [look, setLook] = useState(event.look);
  const [error, setError] = useState("");
  const state = getFilmState(event);
  const closed = locked && (state === "developing" || state === "revealed");
  const revealed = locked && state === "revealed";
  const [zones] = useState(() => ["UTC", ...Intl.supportedValuesOf("timeZone")]);

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name")).trim();
    const timeZone = String(form.get("timeZone")).trim();
    const startsAt = readTime(form, "startsAt", event.startsAt);
    const endsAt = readTime(form, "endsAt", event.endsAt);
    const revealsAt = readTime(form, "revealsAt", event.revealsAt);
    if (!name) return setError("Enter an event name.");
    if (!startsAt || !endsAt || !revealsAt) return setError("Choose a valid local time. Check for a daylight saving change.");
    if (Date.parse(startsAt) >= Date.parse(endsAt)) return setError("The camera must close after it opens.");
    if (Date.parse(endsAt) > Date.parse(revealsAt)) return setError("The album cannot open before the camera closes.");
    setError("");
    onSave({ name, timeZone, startsAt, endsAt, revealsAt, shots: locked ? event.shots : Number(form.get("shots")), look });
  }

  return (
    <form onSubmit={submit}>
      {!settingsReady && (
        <p className="mb-5 bg-[#ffd04c] p-3 text-sm" role="status">
          To enable event settings, run <code>supabase/schema.sql</code> again in Supabase, then refresh.
        </p>
      )}
      <fieldset disabled={saving || !settingsReady} className="grid gap-5">
        <label className={styles.label}>
          Event name
          <input className={styles.input} name="name" defaultValue={event.name} required maxLength={80} />
        </label>
        <label className={styles.label}>
          Guest display time zone
          <input className={styles.input} list="zones" name="timeZone" defaultValue={event.timeZone} required autoCapitalize="none" spellCheck={false} />
          <datalist id="zones">{zones.map(zone => <option key={zone} value={zone} />)}</datalist>
        </label>
        <div className="border-y border-dashed py-4">
          <p className="mb-4 text-sm">Enter all times in your device’s time zone: <strong>{Intl.DateTimeFormat().resolvedOptions().timeZone}</strong>. Changing the guest time zone changes only how times appear.</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {([
              ["startsAt", "Camera opens", locked],
              ["endsAt", "Camera closes", closed],
              ["revealsAt", "Album opens", revealed],
            ] as const).map(([field, title, disabled]) => (
              <label className={styles.label} key={field}>
                {title} {disabled && <FiLock className="inline" aria-label="Locked" />}
                <input className={styles.input} type="datetime-local" name={field} defaultValue={localTime(event[field])} disabled={disabled} required />
              </label>
            ))}
            <label className={styles.label}>
              Shots per guest {locked && <FiLock className="inline" aria-label="Locked" />}
              <input className={styles.input} name="shots" type="number" min="1" max="36" defaultValue={event.shots} disabled={locked} required />
            </label>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Film stock</p>
          <FilmPicker value={look} onChange={setLook} disabled={locked} />
        </div>
        <p className="text-sm">After the first photo, the opening time, shot limit and film stock lock. The closing and reveal times lock as they pass.</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button className={styles.primary} type="submit">{saving ? "Saving…" : "Save settings"}</button>
      </fieldset>
    </form>
  );
}
