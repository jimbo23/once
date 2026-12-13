import { del } from "@vercel/blob";
import { PostgrestError } from "@supabase/supabase-js";
import { problem, readSettings, withStore } from "@/lib/event-store";
import { processFrame, saveFrame } from "@/lib/negatives";

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  const guestId = form?.get("guestId");
  const id = form?.get("id");
  const capturedAt = form?.get("capturedAt");
  if (!(photo instanceof File) || photo.type !== "image/jpeg" || photo.size > 4_000_000) {
    return problem("Choose a JPEG up to 4 MB.", 400);
  }
  if (typeof guestId !== "string" || !guestId || typeof id !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ||
      typeof capturedAt !== "string" || !Number.isFinite(Date.parse(capturedAt))) {
    return problem("Invalid roll or capture time.", 400);
  }

  return withStore(async (db, host) => {
    const [{ event }, { data: guest }] = await Promise.all([
      readSettings(host),
      db.from("guests").select("name, joined_at, photos(id)").eq("event_host", host)
        .eq("id", guestId).maybeSingle().throwOnError(),
    ]);
    if (!guest) return problem("This roll was not found. Please join again.", 404);
    if (guest.photos.some((p: { id: string }) => p.id === id)) return Response.json({ id });
    const now = Date.now();
    const start = Date.parse(event.startsAt), end = Date.parse(event.endsAt);
    const shot = Date.parse(capturedAt);
    // During development accept only frames queued while the camera was open.
    if (now < start || now >= Date.parse(event.revealsAt) ||
        (now >= end && (shot < start || shot >= end || Date.parse(guest.joined_at) >= end))) {
      return problem("The camera is closed.", 403);
    }
    if (guest.photos.length >= event.shots) return problem("Your roll is full.", 409);
    const frame = await processFrame(Buffer.from(await photo.arrayBuffer()), event.look);
    if (!frame) return problem("This image could not be developed. Try a different photo.", 400);
    const { url, urls } = await saveFrame(frame);
    const { error } = await db.from("photos").insert({
      id, url, event_host: host, guest_id: guestId, guest_name: guest.name,
      captured_at: new Date(shot < start || shot > now ? now : shot).toISOString(),
    });
    if (error) {
      // The response may have been lost after the first insert. Never erase its files.
      const { data: saved } = await db.from("photos").select("url").eq("event_host", host)
        .eq("guest_id", guestId).eq("id", id).maybeSingle().throwOnError();
      if (saved?.url !== url) await del(urls);
      if (saved) return Response.json({ id });
      if (error.message === "Roll full") return problem("Your roll is full.", 409);
      throw new PostgrestError(error);
    }
    return Response.json({ id });
  });
}
