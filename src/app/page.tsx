import { connection } from "next/server";
import { readEvent } from "@/lib/event-store";
import { FilmRouter } from "@/components/FilmRouter";

export default async function Home() {
  await connection();
  const { event, serverTime } = await readEvent();
  return <FilmRouter initialEvent={event} serverTime={serverTime} />;
}
