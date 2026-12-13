import { del } from "@vercel/blob";
import { isHost, problem, readPhotos, readSettings, versions, withStore } from "@/lib/event-store";
import { changesLockedSettings, parseSettings } from "@/lib/settings";

function authorize(request: Request) {
  const header = request.headers.get("Authorization");
  return header?.startsWith("Bearer ") && isHost(header.slice(7));
}

export async function GET(request: Request) {
  if (!authorize(request)) return problem("Check your host key and try again.", 401);
  return withStore(async (db, host) => {
    const [settings, guests, photos] = await Promise.all([
      readSettings(host),
      db.from("guests").select("id", { count: "exact", head: true }).eq("event_host", host).throwOnError(),
      readPhotos(db, host),
    ]);
    return Response.json({ ...settings, guestCount: guests.count, photoCount: photos.length, photos: photos.reverse() }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
}

export async function PUT(request: Request) {
  if (!authorize(request)) return problem("Unauthorized", 401);
  const next = parseSettings(await request.json().catch(() => null));
  if (!next) return problem("Check the event name, schedule, time zone, shot limit and film.", 400);
  return withStore(async (db, host) => {
    const { event, settingsReady } = await readSettings(host);
    if (!settingsReady) return problem("Run supabase/schema.sql to enable event settings.", 503);
    const { data } = await db.from("photos").select("id").eq("event_host", host).limit(1).throwOnError();
    if (data.length && changesLockedSettings(event, next, Date.now())) {
      return problem("The film, shot limit, start and completed stages are locked after the first shot.", 409);
    }
    await db.from("event_settings").upsert({ event_host: host, config: next }).throwOnError();
    return Response.json({ success: true });
  });
}

export async function DELETE(request: Request) {
  if (!authorize(request)) return problem("Unauthorized", 401);
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !body.id) return problem("Photo ID required.", 400);
  return withStore(async (db, host) => {
    const { data } = await db.from("photos").select("url").eq("event_host", host)
      .eq("id", body.id).maybeSingle().throwOnError();
    if (!data) return problem("Photo not found.", 404);
    await del([...new Set(Object.values(versions(data.url)))]);
    await db.from("photos").delete().eq("event_host", host).eq("id", body.id).throwOnError();
    return Response.json({ success: true });
  });
}
