import { LOOKS, type EventConfig } from "./film";

export function parseSettings(value: Partial<EventConfig> | null): EventConfig | null {
  if (!value || typeof value !== "object") return null;
  const { name, timeZone, shots, look, startsAt, endsAt, revealsAt } = value;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 80 ||
      typeof shots !== "number" || !Number.isInteger(shots) || shots < 1 || shots > 36 ||
      typeof look !== "string" || !Object.hasOwn(LOOKS, look) ||
      typeof timeZone !== "string" || typeof startsAt !== "string" ||
      typeof endsAt !== "string" || typeof revealsAt !== "string") return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
  const start = Date.parse(startsAt), end = Date.parse(endsAt), reveal = Date.parse(revealsAt);
  if (!(start < end && end <= reveal)) return null;
  return {
    name: name.trim(), timeZone, shots, look,
    startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(),
    revealsAt: new Date(reveal).toISOString(),
  };
}

export function changesLockedSettings(current: EventConfig, next: EventConfig, now: number) {
  return current.shots !== next.shots || current.look !== next.look || current.startsAt !== next.startsAt ||
    (now >= Date.parse(current.endsAt) && current.endsAt !== next.endsAt) ||
    (now >= Date.parse(current.revealsAt) && current.revealsAt !== next.revealsAt);
}
