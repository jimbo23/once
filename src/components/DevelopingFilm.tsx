import { useEffect, useState } from "react";
import { FiCalendar } from "react-icons/fi";
import { formatEventTime, type EventConfig } from "@/lib/film";
import styles from "./Invitation.module.css";

function calendarDate(time: number) {
  return new Date(time).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
}

export function Reminder({ event, reveal }: { event: EventConfig; reveal: boolean }) {
  function download() {
    const start = Date.parse(reveal ? event.revealsAt : event.startsAt);
    const name = event.name.replace(/[\\,;]/g, "\\$&").replace(/[\r\n]+/g, " ");
    const link = document.createElement("a");
    const text = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Once//Camera//EN", "BEGIN:VEVENT",
      `UID:${calendarDate(start)}-${reveal ? "album" : "camera"}@${window.location.hostname}`,
      `DTSTAMP:${calendarDate(Date.now())}`, `DTSTART:${calendarDate(start)}`,
      `DTEND:${calendarDate(reveal ? start + 900_000 : Date.parse(event.endsAt))}`,
      `SUMMARY:${name} — ${reveal ? "Open the album" : "Take photos"}`,
      `DESCRIPTION:${reveal ? "See everyone’s photos" : "Open your camera"}: ${window.location.origin}/`,
      `URL:${window.location.origin}/`, "BEGIN:VALARM", "TRIGGER:PT0S", "ACTION:DISPLAY",
      `DESCRIPTION:${name}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    link.download = reveal ? "once-album.ics" : "once-camera.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }
  return <button className={styles.primary} onClick={download}><FiCalendar /> Add to calendar</button>;
}

export function DevelopingFilm({ event }: { event: EventConfig }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      const response = await fetch("/api/photos/count", { signal: controller.signal }).catch(() => null);
      if (response?.ok) setCount((await response.json()).total);
    };
    void refresh();
    const interval = window.setInterval(refresh, 30_000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, []);

  return (
    <div className={styles.joined}>
      <p>{count ? `${count} ${count === 1 ? "photo is" : "photos are"} developing. ` : "The camera is closed. "}
        Come back here on {formatEventTime(event.revealsAt, event)}.</p>
      <Reminder event={event} reveal />
    </div>
  );
}
