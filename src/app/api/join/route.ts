import { nanoid } from "nanoid";
import { problem, readSettings, withStore } from "@/lib/event-store";
import { getFilmState } from "@/lib/film";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 40) return problem("Enter a name up to 40 characters.", 400);

  return withStore(async (db, host) => {
    const { event } = await readSettings(host);
    const state = getFilmState(event);
    if (state !== "sealed" && state !== "live") return problem("The camera is now closed.", 403);
    const guest = { id: nanoid(), name };
    await db.from("guests").insert({ ...guest, event_host: host }).throwOnError();
    return Response.json(guest);
  });
}
