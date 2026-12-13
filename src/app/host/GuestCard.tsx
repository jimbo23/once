import { useState } from "react";
import Image from "next/image";
import { FiCheck, FiCopy, FiDownload, FiPrinter } from "react-icons/fi";
import styles from "./host.module.css";

export function GuestCard({ name }: { name: string }) {
  const [copy, setCopy] = useState("");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = window.location.origin;
  const qr = `/api/qr?url=${encodeURIComponent(url)}`;
  const card = `${qr}&card=${encodeURIComponent(name)}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("Copied");
    } catch {
      setCopy("Select the guest link to copy it manually.");
    }
  }

  return (
    <section className={styles.share} aria-labelledby="share-heading">
      <Image
        unoptimized loading="eager" width={200} height={300} src={card}
        alt={`Table card for ${name}. Scan the QR code with your phone’s camera to join at ${url}.`}
        className={styles.card} onLoad={() => setReady(true)} onError={() => setFailed(true)}
      />
      <div className="min-w-0 flex-1 print:hidden">
        <h2 className="font-display text-4xl" id="share-heading">Invite your guests</h2>
        <p className="mt-2 text-sm">Send the link or place a 4 × 6 inch card on each table. The same link opens the album after the reveal.</p>
        <div className="mt-4 flex border">
          <input aria-label="Guest link" className="min-w-0 flex-1 px-3" readOnly value={url} onFocus={e => e.target.select()} />
          <button type="button" className={styles.primary} onClick={copyLink} onBlur={() => setCopy("")} aria-live="polite">
            {copy === "Copied" ? <><FiCheck />Copied</> : <><FiCopy />Copy link</>}
          </button>
        </div>
        {copy && copy !== "Copied" && <p role="status" className="mt-2 text-sm">{copy}</p>}
        {failed && <p className={styles.error} role="alert">The card couldn’t load. Share the guest link instead.</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <button className={styles.link} type="button" onClick={() => window.print()} disabled={!ready}><FiPrinter />Print card</button>
          <a className={styles.link} href={card} download="once-table-card.svg"><FiDownload />Save card</a>
          <a className={styles.link} href={qr} download="once-qr.svg">QR only</a>
        </div>
      </div>
    </section>
  );
}
