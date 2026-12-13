import { memo, useEffect, useRef, useState } from "react";
import { FiCheck } from "react-icons/fi";
import { develop, type Adjustments } from "@/lib/develop";
import { LOOKS, type Look } from "@/lib/film";
import styles from "./FilmEditor.module.css";

export function usePhoto(source: string | File) {
  const [result, setResult] = useState<{ source: string | File; photo: HTMLImageElement | null }>();
  useEffect(() => {
    const image = new Image();
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    image.crossOrigin = "anonymous";
    image.onload = () => setResult({ source, photo: image });
    image.onerror = () => setResult({ source, photo: null });
    image.src = url;
    return () => {
      image.onload = image.onerror = null;
      if (typeof source !== "string") URL.revokeObjectURL(url);
    };
  }, [source]);
  return result?.source === source ? result.photo : undefined;
}

export function drawPhoto(canvas: HTMLCanvasElement, photo: HTMLImageElement, longest: number) {
  const w = photo.naturalWidth, h = photo.naturalHeight;
  const scale = Math.min(1, longest / Math.max(w, h), Math.sqrt(13_000_000 / (w * h)));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true, colorSpace: "srgb" });
  if (!ctx) throw new Error("Image canvas unavailable");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  return { ctx, image: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

type ProofProps = {
  photo: HTMLImageElement;
  look: Look;
  adjustments?: Adjustments;
  small?: boolean;
};

export const Proof = memo(function Proof({ photo, look, adjustments, small }: ProofProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<ImageData | null>(null);
  const output = useRef<ImageData | null>(null);
  useEffect(() => {
    const { image, ctx } = drawPhoto(canvas.current!, photo, small ? 186 : 960);
    source.current = image;
    output.current = ctx.createImageData(image.width, image.height);
  }, [photo, small]);
  useEffect(() => {
    const request = requestAnimationFrame(() => {
      const image = output.current!;
      image.data.set(source.current!.data);
      develop(image.data, image.width, image.height, look, adjustments);
      canvas.current?.getContext("2d")?.putImageData(image, 0, 0);
    });
    return () => cancelAnimationFrame(request);
  }, [photo, small, look, adjustments]);
  return <canvas aria-label={small ? undefined : `${LOOKS[look].name} preview`} aria-hidden={small} ref={canvas} />;
});

type PickerProps = { value: Look; onChange: (look: Look) => void; disabled?: boolean };

export function Stocks({ value, onChange, disabled, photo }: PickerProps & { photo: HTMLImageElement }) {
  return (
    <div>
      <div className={styles.stocks} role="group" aria-label="Film stock">
        {(Object.keys(LOOKS) as Look[]).map(look => (
          <button key={look} type="button" disabled={disabled} aria-pressed={look === value} onClick={() => onChange(look)}>
            <span>
              <Proof small look={look} photo={photo} />
              {value === look && <FiCheck aria-hidden />}
            </span>
            {LOOKS[look].name}
          </button>
        ))}
      </div>
      <p className={styles.description}>{LOOKS[value].description}</p>
    </div>
  );
}

export function FilmPicker(props: PickerProps) {
  const photo = usePhoto("/toast.webp");
  if (!photo) return <p role="status">{photo === null ? "Couldn’t open the film preview." : "Loading film…"}</p>;
  return (
    <div className={styles.picker}>
      <div className={styles.proof}><Proof look={props.value} photo={photo} /></div>
      <Stocks {...props} photo={photo} />
    </div>
  );
}
