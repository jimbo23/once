import { useEffect, useRef, useState } from "react";
import { LuAperture, LuCameraOff, LuFilm, LuImagePlus, LuLock, LuPlay, LuRotateCw, LuSwitchCamera, LuX, LuZap, LuZapOff } from "react-icons/lu";
import { cameraJpeg } from "@/lib/cameraJpeg";
import type { EventConfig, Guest } from "@/lib/film";
import type { Roll } from "@/lib/useRoll";
import styles from "./Camera.module.css";

type Lens = {
  track: MediaStreamTrack;
  selfie: boolean;
  flip: boolean;
  needsPlay: boolean;
  torch?: boolean;
};

function useLens(paused: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const [lens, setLens] = useState<Lens | string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const player = video.current;
    if (!player || paused) return;
    let generation = 0;
    let stream: MediaStream | null = null;
    let opening = false;

    function stop() {
      generation++;
      opening = false;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (player) player.srcObject = null;
    }

    async function start() {
      if (!player || document.hidden || stream || opening) return;
      opening = true;
      const current = ++generation;
      try {
        // Exact facing prevents resolution preferences from winning over the selfie lens.
        const video = { width: { ideal: 4032 }, height: { ideal: 3024 }, frameRate: { ideal: 24 } };
        const media = await navigator.mediaDevices.getUserMedia({
          video: { ...video, facingMode: { exact: facing } },
        }).catch((error) => {
          if (current !== generation || error.name !== "OverconstrainedError") throw error;
          // A desktop webcam may not expose a facing direction.
          return navigator.mediaDevices.getUserMedia({ video: { ...video, facingMode: { ideal: facing } } });
        });
        if (current !== generation) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        opening = false;
        const [track] = media.getVideoTracks();
        track.onended = () => {
          if (current !== generation) return;
          stop();
          setLens("Camera disconnected. Try opening it again.");
        };
        player.muted = true;
        player.srcObject = media;
        let needsPlay = false;
        try {
          await player.play();
        } catch (error) {
          // Safari may grant camera access but require a tap to start playback.
          if (!(error instanceof DOMException && error.name === "NotAllowedError")) throw error;
          needsPlay = true;
        }
        if (current !== generation) return;
        const settings = track.getSettings();
        const capabilities = track.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        const active = {
          track, needsPlay, selfie: (settings.facingMode ?? facing) === "user", flip: false,
          torch: capabilities?.torch ? !!settings.torch : undefined,
        };
        setLens(active);
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (current === generation && devices.filter(d => d.kind === "videoinput").length > 1) {
          setLens((prev) => typeof prev === "object" && prev ? { ...prev, flip: true } : prev);
        }
      } catch (error) {
        if (current !== generation) return;
        stop();
        setLens(error instanceof DOMException && error.name === "NotAllowedError"
          ? "Allow camera access in your browser settings, then try again. Or add a photo from your device."
          : "We couldn’t open your camera. Try again or add a photo from your device.");
      }
    }

    function pause() { stop(); setLens(null); }
    function resume() { if (document.hidden) pause(); else void start(); }
    function restore(event: PageTransitionEvent) { if (event.persisted) resume(); }
    // A synchronous Strict Mode cleanup should not open a second camera.
    queueMicrotask(() => { if (!generation) void start(); });
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pagehide", pause);
    window.addEventListener("pageshow", restore);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("pageshow", restore);
    };
  }, [facing, attempt, paused]);

  const active = lens && typeof lens !== "string" ? lens : null;
  return {
    video, active, issue: typeof lens === "string" ? lens : null,
    retry() { setLens(null); setAttempt(n => n + 1); },
    flip() { setLens(null); setFacing(side => side === "user" ? "environment" : "user"); },
    async play() {
      if (!active || !video.current) return;
      try {
        await video.current.play();
        setLens(prev => typeof prev === "object" && prev?.track === active.track ? { ...prev, needsPlay: false } : prev);
      } catch {
        if (active.track.readyState !== "live") return;
        active.track.stop();
        setLens("Your phone paused the camera. Turn off Low Power Mode and try again, or add a photo.");
      }
    },
    async toggleTorch() {
      if (active?.torch === undefined) return;
      const torch = !active.torch;
      await active.track.applyConstraints({ advanced: [{ torch } as MediaTrackConstraintSet] });
      setLens(prev => typeof prev === "object" && prev?.track === active.track ? { ...prev, torch } : prev);
    },
  };
}

type CameraProps = {
  event: EventConfig;
  onClose: () => void;
} & ({
  guest: Guest;
  roll: Roll;
} | {
  onTest: (file: File) => void;
});

export function Camera(props: CameraProps) {
  const { event, onClose } = props;
  const practice = "onTest" in props;
  const roll = practice ? null : props.roll;
  const left = roll ? Math.max(0, event.shots - roll.used) : null;
  const full = left === 0;
  const paused = full || !!roll?.unknownGuest;
  const { video, active, issue, flip, retry, play, toggleTorch } = useLens(paused);
  const nextShutter = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const disabled = busy || paused || (roll !== null && !roll.ready);

  async function capture(source: HTMLVideoElement | File | null) {
    if (disabled || !source) return;
    if (source instanceof HTMLVideoElement) {
      const now = performance.now();
      if (now < nextShutter.current || active?.needsPlay) return;
      nextShutter.current = now + 400;
    }
    const capturedAt = new Date().toISOString();
    setProblem(null);
    setBusy(true);
    try {
      const photo = await cameraJpeg(source);
      if (practice) {
        active?.track.stop();
        props.onTest(new File([photo], "Once-test.jpg", { type: photo.type }));
        return;
      }
      try {
        await props.roll.save(photo, capturedAt);
      } catch (error) {
        setProblem(error instanceof Error ? error.message : "Photo not saved. Check your storage.");
      }
    } catch {
      setProblem(source instanceof File ? "Can’t read this photo. Choose another image." : "No photo taken. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const notice = problem || roll?.error;
  const status = busy ? (practice ? "Preparing photo…" : "Saving photo…") : notice ||
    (!roll ? "Private · Not uploaded" : roll.pending ? `${roll.pending} on device · Uploading…`
      : !roll.ready ? "Loading roll…" : roll.used ? "All photos uploaded" : "Roll ready");
  const choose = () => picker.current?.click();
  const torch = active?.torch;

  return (
    <div className={styles.stage}>
      <section className={styles.camera} aria-label={`${event.name} camera`}>
        <header className={styles.top}>
          <button type="button" className={styles.round} onClick={onClose} aria-label="Close camera" disabled={busy}>
            <LuX size={24} />
          </button>
          <div className="min-w-0 text-center">
            <h1 className="font-display truncate text-[clamp(1.45rem,4.2dvh,2.1rem)] leading-tight">{practice ? "Test camera" : event.name}</h1>
            <p className="font-mono truncate text-[11px] tracking-[.12em] uppercase text-[#cec8b9]">{practice ? event.name : `${props.guest.name}’s roll`}</p>
          </div>
          {roll ? (
            <div className={`${styles.counter} font-mono`} role="status" aria-label="Shots remaining">
              <span>{roll.ready || roll.used ? String(left).padStart(2, "0") : "–"}</span>
              <span className="sr-only"> shots </span>LEFT
            </div>
          ) : <LuLock size={23} aria-hidden className="justify-self-center text-[#ffd04c]" />}
        </header>

        <div className={styles.finder}>
          <video ref={video} autoPlay muted playsInline aria-label="Viewfinder"
            className={`absolute inset-0 size-full object-contain ${active?.selfie ? "-scale-x-100" : ""}`} />
          {(paused || !active) && (
            <div className={styles.message} role="status">
              {roll?.unknownGuest ? <div>
                <LuCameraOff />
                <h2 className="font-display">Rejoin the event</h2>
                <p>Close the camera to return to the guest page.</p>
              </div> : <div>
                {full ? <LuFilm /> : issue ? <LuCameraOff /> : <LuAperture />}
                <h2 className="font-display">{full ? "Roll full" : issue ? "Camera is off" : "Opening camera…"}</h2>
                <p>{full ? "You’ve used every shot. See you at the reveal!" : issue || "Allow camera access when prompted, or add a photo from your device."}</p>
              </div>}
            </div>
          )}
          {!paused && active?.needsPlay && (
            <div className={styles.message}>
              <div>
                <button type="button" className={styles.primary} onClick={play}><LuPlay size={18} /> Start viewfinder</button>
                <p>Low Power Mode can pause video. Tap to start the camera.</p>
              </div>
            </div>
          )}
          <div aria-hidden className={styles.marks} />
          {busy && <div aria-hidden className={styles.curtain} />}
        </div>

        <div className={styles.strip}>
          <p role="status" className={styles.status} data-alert={!!notice}>{status}</p>
          {notice && !busy && !roll?.unknownGuest && (
            <button type="button" className={styles.retry} onClick={() => {
              setProblem(null);
              if (roll?.error) roll.retry();
            }}>{problem ? "Dismiss" : "Retry"}</button>
          )}
          {!paused && torch !== undefined && (
            <button type="button" aria-pressed={torch} aria-label="Camera light" className={styles.torch}
              onClick={() => toggleTorch().catch(() => setProblem("Can’t switch the light. Try reopening the camera."))}>
              {torch ? <LuZap size={19} /> : <LuZapOff size={19} />} Light
            </button>
          )}
        </div>

        <input hidden type="file" accept="image/*" ref={picker} onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void capture(file);
        }} />
        <div className={styles.controls}>
          {paused ? (
            <button type="button" className={styles.primary} onClick={onClose}>{roll?.unknownGuest ? "Close camera" : "Done"}</button>
          ) : issue ? (
            <>
              <button type="button" className={styles.primary} disabled={disabled} onClick={choose}><LuImagePlus size={21} /> Add photo</button>
              <button type="button" className={styles.again} onClick={retry}><LuRotateCw size={18} /> Try again</button>
            </>
          ) : (
            <>
              <button type="button" className={styles.control} disabled={disabled} onClick={choose}>
                <LuImagePlus size={27} /> Add photo
              </button>
              <button type="button" aria-label="Take photo" className={styles.shutter} disabled={disabled || !active || active.needsPlay}
                onClick={() => capture(video.current)} />
              <button type="button" className={styles.control} disabled={busy || !active?.flip} onClick={flip} aria-label="Flip camera">
                <LuSwitchCamera size={29} /> Flip
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
