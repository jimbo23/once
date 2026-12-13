import { makeZip } from "client-zip";
import { isHost, problem, readPhotos, withStore } from "@/lib/event-store";

export const maxDuration = 300;

export async function POST(request: Request) {
  const form = await request.formData();
  const token = form.get("token");
  if (typeof token !== "string" || !isHost(token)) return problem("Unauthorized", 401);
  const kind = form.get("kind");
  const start = Number(form.get("start"));
  if ((kind !== "film" && kind !== "original") || !Number.isSafeInteger(start) || start < 0) {
    return problem("Invalid archive selection.", 400);
  }

  return withStore(async (db, host) => {
    const photos = await readPhotos(db, host, start, 100);
    if (!photos.length) return problem("No photos in this volume.", 404);
    async function* files() {
      for (const [i, photo] of photos.entries()) {
        const url = kind === "original" ? photo.originalUrl : photo.url;
        const input = await fetch(url, { signal: request.signal, cache: "no-store", redirect: "error" });
        if (!input.ok) throw new Error(`Could not download frame ${photo.id}`);
        const name = photo.guestName.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Guest";
        yield { name: `${String(start + i + 1).padStart(4, "0")}-${name}.jpg`, input, lastModified: new Date(photo.capturedAt) };
      }
    }
    return new Response(makeZip(files()), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="Once-${kind}-${start + 1}-${start + photos.length}.zip"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
}
