import { deferred } from "./rollStore";

function encode(canvas: HTMLCanvasElement, quality: number) {
  const { promise, resolve } = deferred<Blob | null>();
  canvas.toBlob(resolve, "image/jpeg", quality);
  return promise;
}

async function jpeg(source: HTMLVideoElement | HTMLImageElement, width: number, height: number) {
  if (!width || !height) throw new Error("No frame");
  const scale = Math.min(1, 4032 / Math.max(width, height), Math.sqrt(12_500_000 / (width * height)));
  let frame = document.createElement("canvas");
  frame.width = Math.max(1, Math.floor(width * scale));
  frame.height = Math.max(1, Math.floor(height * scale));
  try {
    // Drawing the decoded pixels into a fresh canvas omits EXIF, including GPS.
    const ctx = frame.getContext("2d", { alpha: false, colorSpace: "srgb" });
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, frame.width, frame.height);
    for (;;) {
      for (const quality of [0.94, 0.88, 0.81]) {
        const photo = await encode(frame, quality);
        if (!photo?.size || photo.type !== "image/jpeg") throw new Error("JPEG unavailable");
        if (photo.size <= 4_000_000) return photo;
      }
      // For very detailed scenes, reduce the same frozen frame rather than
      // taking another shot or applying extreme JPEG compression.
      const smaller = document.createElement("canvas");
      smaller.width = Math.max(1, Math.floor(frame.width * 0.8));
      smaller.height = Math.max(1, Math.floor(frame.height * 0.8));
      const context = smaller.getContext("2d", { alpha: false, colorSpace: "srgb" });
      if (!context) throw new Error("Canvas unavailable");
      context.imageSmoothingQuality = "high";
      context.drawImage(frame, 0, 0, smaller.width, smaller.height);
      frame.width = 0;
      frame = smaller;
    }
  } finally {
    frame.width = 0;
  }
}

async function fromFile(photo: Blob) {
  // Browsers apply EXIF orientation to decoded images and their natural size.
  const image = new Image();
  const url = URL.createObjectURL(photo);
  try {
    image.src = url;
    await image.decode();
    return await jpeg(image, image.naturalWidth, image.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function cameraJpeg(source: File | HTMLVideoElement) {
  if (source instanceof File) return fromFile(source);
  const track = (source.srcObject as MediaStream | null)?.getVideoTracks()[0];
  if (track?.readyState !== "live" || source.readyState < source.HAVE_CURRENT_DATA) {
    throw new Error("Camera interrupted");
  }
  if (typeof ImageCapture !== "undefined" && "takePhoto" in ImageCapture.prototype) {
    let still: Blob | undefined;
    try {
      still = await new ImageCapture(track).takePhoto();
    } catch (cause) {
      // Some webcams expose the still API but can only provide video frames.
      if (!(cause instanceof DOMException) || track.readyState !== "live") throw cause;
    }
    if (still) return fromFile(still);
  }
  return jpeg(source, source.videoWidth, source.videoHeight);
}
