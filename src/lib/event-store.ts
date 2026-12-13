import { headers } from "next/headers";
import { PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_EVENT, type EventConfig, type Photo } from "./film";
import { supabase } from "./supabase";

export function problem(error: string, status: number) {
  return Response.json({ error }, { status });
}

export function isHost(token: string | null) {
  return !!process.env.HOST_SECRET && token === process.env.HOST_SECRET;
}

// The hosting platform routes each approved hostname to one event. Never take this key from a form.
async function eventHost() {
  return (await headers()).get("host")!.toLowerCase().replace(/:\d+$/, "");
}

export async function withStore(work: (db: SupabaseClient, host: string) => Promise<Response>) {
  if (!supabase) return problem("The event database is not connected yet.", 503);
  try {
    return await work(supabase, await eventHost());
  } catch (error) {
    if (!(error instanceof PostgrestError)) throw error;
    console.error("Event database error", error.code, error.message);
    return problem("Could not reach the album. Please try again.", 503);
  }
}

export async function readSettings(host: string) {
  if (!supabase) return { event: DEFAULT_EVENT, settingsReady: false };
  const { data, error } = await supabase.from("event_settings").select("config").eq("event_host", host).maybeSingle();
  if (error && error.code !== "PGRST205") throw new PostgrestError(error);
  return { event: (data?.config ?? DEFAULT_EVENT) as EventConfig, settingsReady: !error };
}

export async function readEvent() {
  const { event } = await readSettings(await eventHost());
  return { event, serverTime: Date.now() };
}

// A new frame has one opaque folder. Older single-file captures have no other versions.
export function versions(url: string) {
  const frame = /\/(?:film|original)\.jpg$/;
  return {
    url,
    originalUrl: url.replace(frame, "/original.jpg"),
    thumbnailUrl: url.replace(frame, "/thumb.jpg"),
  };
}

export async function readPhotos(db: SupabaseClient, host: string, start = 0, limit = Infinity) {
  const photos: Photo[] = [];
  // PostgREST caps one response at 1,000 rows by default.
  while (photos.length < limit) {
    const offset = start + photos.length;
    const size = Math.min(500, limit - photos.length);
    const { data } = await db.from("photos").select("id, url, guest_name, captured_at")
      .eq("event_host", host)
      .order("captured_at").order("id").range(offset, offset + size - 1).throwOnError();
    for (const row of data) {
      photos.push({ id: row.id, ...versions(row.url), guestName: row.guest_name, capturedAt: row.captured_at });
    }
    if (data.length < size) break;
  }
  return photos;
}
