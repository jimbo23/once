"use client";

import { Wordmark } from "@/components/Wordmark";

export default function EventError() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center">
      <div className="text-[#ed4526]"><Wordmark /></div>
      <h1 className="font-display text-5xl">We couldn’t open the event.</h1>
      <p>Check your connection and try again in the same browser.</p>
      <button className="min-h-12 rounded-lg bg-[#191915] px-8 text-white" onClick={() => window.location.reload()}>Try again</button>
    </main>
  );
}
