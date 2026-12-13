import { useRef, useState } from "react";
import { FiDownload, FiEye, FiImage, FiRefreshCcw } from "react-icons/fi";
import { develop, RECIPES, type Adjustments } from "@/lib/develop";
import { LOOKS, type Look } from "@/lib/film";
import { deferred } from "@/lib/rollStore";
import { savePhotoBlob } from "@/lib/save-photo";
import { Sheet } from "./Sheet";
import { drawPhoto, Proof, Stocks, usePhoto } from "./FilmPicker";
import styles from "./FilmEditor.module.css";

const controls = [
  ["exposure", "Exposure", -1.5, 1.5, 0.1],
  ["contrast", "Contrast", -50, 50, 1],
  ["warmth", "Warmth", -50, 50, 1],
  ["saturation", "Saturation", -50, 50, 1],
  ["grain", "Grain", 0, 100, 1],
  ["vignette", "Vignette", 0, 100, 1],
] as const;

async function exportCopy(photo: HTMLImageElement, look: Look, values: Adjustments) {
  const canvas = document.createElement("canvas");
  try {
    const { image, ctx } = drawPhoto(canvas, photo, 4032);
    develop(image.data, image.width, image.height, look, values);
    ctx.putImageData(image, 0, 0);
    const { promise, resolve } = deferred<Blob | null>();
    canvas.toBlob(resolve, "image/jpeg", 0.95);
    const blob = await promise;
    if (!blob) throw new Error("JPEG encoding failed");
    await savePhotoBlob(blob, `once-${look}-${Date.now()}`);
  } finally { canvas.width = 0; }
}

export function FilmEditor({ src, initialLook, sample = false, onClose }: {
  src: string | File;
  initialLook: Look;
  sample?: boolean;
  onClose: () => void;
}) {
  const [look, setLook] = useState(initialLook);
  const [settings, setSettings] = useState(RECIPES[initialLook]);
  const [compare, setCompare] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [file, setFile] = useState<File | null>(typeof src === "string" ? null : src);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const photo = usePhoto(file || src);

  function choose(next: Look) {
    setLook(next);
    setSettings(RECIPES[next]);
    setCompare(false);
  }
  async function save() {
    if (!photo || saving) return;
    setSaving(true);
    setError("");
    try { await exportCopy(photo, look, settings); }
    catch { setError("Couldn’t save this copy. Check your device storage and try again."); }
    finally { setSaving(false); }
  }

  return (
    <Sheet title={sample ? "Film preview" : "Edit a copy"} onClose={onClose} className={styles.editor}>
      <div className={styles.workspace}>
        <div className={styles.proof}>
          {photo ? (
            <>
              <Proof photo={photo} look={compare ? "original" : look} adjustments={compare ? undefined : settings} />
              <button className={styles.compare} aria-pressed={compare} onClick={() => setCompare(!compare)}>
                <FiEye /> {compare ? "Show edit" : "Show original"}
              </button>
            </>
          ) : (
            <p role="status">{photo === null ? "Couldn’t open this photo." : "Loading photo…"}</p>
          )}
        </div>
        <div className={styles.tools}>
          {photo && (
            <>
              <div className={styles.modes} role="group" aria-label="Editing controls">
                <button aria-pressed={!adjusting} onClick={() => setAdjusting(false)}>Film stocks</button>
                <button aria-pressed={adjusting} onClick={() => setAdjusting(true)}>Adjust</button>
              </div>
              {adjusting ? (
                <div>
                  <div className={styles.defaults}>
                    <span>{LOOKS[look].name}</span>
                    <button onClick={() => choose(look)}><FiRefreshCcw /> Reset</button>
                  </div>
                  {controls.map(([key, label, min, max, step]) => {
                    if (key === "saturation" && look === "mono") return null;
                    const value = settings[key];
                    return (
                      <label key={key} className={styles.slider}>
                        {label}
                        <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
                          onChange={e => { setCompare(false); setSettings({ ...settings, [key]: e.target.valueAsNumber }); }} />
                        <output>{min < 0 && value > 0 && "+"}{key === "exposure" ? value.toFixed(1) : value}</output>
                      </label>
                    );
                  })}
                </div>
              ) : <Stocks photo={photo} value={look} onChange={choose} />}
            </>
          )}
          <div className={styles.actions}>
            {error && <p className="text-sm text-[#9e2815]" role="alert">{error}</p>}
            {sample && (
              <>
                <input hidden ref={picker} type="file" accept="image/*" onChange={e => {
                  const next = e.target.files?.[0];
                  if (next) { setFile(next); setCompare(false); setError(""); }
                  e.target.value = "";
                }} />
                <button disabled={saving} onClick={() => picker.current?.click()}>
                  <FiImage />{file ? "Choose another photo" : "Try your own photo"}
                </button>
              </>
            )}
            {(!sample || file) && (
              <button onClick={save} disabled={saving || !photo}>
                <FiDownload />{saving ? "Preparing copy…" : "Save a copy"}
              </button>
            )}
            <p>{sample ? "Private preview. Your photo stays on this device." : "Your changes won’t affect the shared album."}</p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
