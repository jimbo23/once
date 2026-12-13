import { problem, readPhotos, readSettings, withStore } from "@/lib/event-store";
import { getFilmState } from "@/lib/film";

export async function GET() {
  return withStore(async (db, host) => {
    const { event } = await readSettings(host);
    if (getFilmState(event) !== "revealed") return problem("The film has not developed yet.", 403);
    return Response.json({ photos: await readPhotos(db, host) }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
