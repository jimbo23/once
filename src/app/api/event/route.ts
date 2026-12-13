import { readEvent } from "@/lib/event-store";

export async function GET() {
  return Response.json(await readEvent(), { headers: { "Cache-Control": "no-store" } });
}
