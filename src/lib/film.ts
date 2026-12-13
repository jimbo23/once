export const LOOKS = {
  flash: { name: "Flash 400", description: "Bright faces, cool shadows and crisp color." },
  gold: { name: "Gold 200", description: "Warm light, soft blacks and a little grain." },
  mono: { name: "Mono 100", description: "Deep blacks and fine silver grain." },
  original: { name: "Original", description: "Natural color, straight from the camera." },
};

export type Look = keyof typeof LOOKS;
export type EventConfig = {
  name: string;
  startsAt: string;
  endsAt: string;
  revealsAt: string;
  timeZone: string;
  shots: number;
  look: Look;
};

export type Guest = { id: string; name: string };
export type Photo = {
  id: string;
  url: string;
  thumbnailUrl: string;
  originalUrl: string;
  guestName: string;
  capturedAt: string;
};

export const DEFAULT_EVENT: EventConfig = {
  name: "Kiefer & Caryin",
  startsAt: "2027-01-02T02:00:00.000Z",
  endsAt: "2027-01-02T16:00:00.000Z",
  revealsAt: "2027-01-03T02:00:00.000Z",
  timeZone: "Asia/Kuala_Lumpur",
  shots: 20,
  look: "flash",
};

export type FilmState = "sealed" | "live" | "developing" | "revealed";

export function getFilmState(event: EventConfig, now = Date.now()): FilmState {
  if (now < Date.parse(event.startsAt)) return "sealed";
  if (now < Date.parse(event.endsAt)) return "live";
  if (now < Date.parse(event.revealsAt)) return "developing";
  return "revealed";
}

export function formatEventTime(iso: string, event: EventConfig) {
  // Safari and Node use different date/time separators. Keep server and browser text identical.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: event.timeZone, month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "shortOffset",
  }).formatToParts(new Date(iso));
  const { month, day, hour, minute, dayPeriod, timeZoneName } =
    Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${month} ${day} at ${hour}:${minute} ${dayPeriod} ${timeZoneName.replace("−", "-")}`;
}
