import { problem, withStore } from "@/lib/event-store";

export async function GET(request: Request) {
  const guestId = request.headers.get("X-Guest-Id");
  return withStore(async (db, host) => {
    const { count } = await db.from("photos").select("id", { count: "exact", head: true })
      .eq("event_host", host).throwOnError();
    if (!guestId) return Response.json({ total: count });
    const { data } = await db.from("guests").select("photos(id)").eq("event_host", host)
      .eq("id", guestId).maybeSingle().throwOnError();
    if (!data) return problem("This roll was not found. Please join again.", 404);
    return Response.json({ total: count, ids: data.photos.map((photo: { id: string }) => photo.id) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  });
}
