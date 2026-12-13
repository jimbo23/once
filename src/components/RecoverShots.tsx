"use client";

import { useState } from "react";
import { downloadZip } from "client-zip";
import { LuDownload } from "react-icons/lu";
import { inventory, nextShot } from "@/lib/rollStore";

export function RecoverShots({ guestId }: { guestId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const roll = await inventory(guestId);
      let count = 0;
      async function* files() {
        for (const id of roll?.pending ?? []) {
          const shot = await nextShot(id);
          if (!shot) continue; // An upload can finish while we build the ZIP.
          yield {
            name: `Once-${String(++count).padStart(2, "0")}.jpg`,
            input: shot.photo,
            lastModified: new Date(shot.capturedAt),
          };
        }
      }
      const archive = await downloadZip(files()).blob();
      if (!count) {
        setError("No pending photos on this device.");
        return;
      }
      const link = document.createElement("a");
      link.download = "Once-pending-photos.zip";
      const url = URL.createObjectURL(archive);
      link.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      link.click();
    } catch {
      setError("Couldn’t prepare the ZIP. Check your device storage and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start text-current">
      <button type="button" onClick={save} disabled={busy} aria-busy={busy}
        className="inline-flex min-h-11 items-center gap-2 text-current underline underline-offset-4 disabled:cursor-wait">
        <LuDownload aria-hidden /> {busy ? "Preparing ZIP…" : "Save pending photos"}
      </button>
      {error && <span role="alert" className="text-sm">{error}</span>}
    </span>
  );
}
