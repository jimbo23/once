import { del, put } from "@vercel/blob";
import sharp from "sharp";
import { nanoid } from "nanoid";
import { develop } from "./develop";
import type { Look } from "./film";

type Frame = { original: Buffer; film: Buffer | null; thumb: Buffer };

export async function processFrame(jpeg: Buffer, look: Look): Promise<Frame | null> {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  const image = sharp(jpeg, { limitInputPixels: 13_000_000 }).autoOrient().toColourspace("srgb").removeAlpha();
  const decoded = await image.raw().toBuffer({ resolveWithObject: true }).catch(() => null);
  if (!decoded) return null;
  const { data, info: { width, height } } = decoded;
  const pixels = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength);
  develop(pixels, width, height, look, undefined, 3);
  const frame = sharp(data, { raw: { width, height, channels: 3 } });
  const [film, thumb] = await Promise.all([
    look === "original" ? null : frame.clone().jpeg({ quality: 94, chromaSubsampling: "4:4:4" }).toBuffer(),
    frame.resize(640, 640, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer(),
  ]);
  return { original: jpeg, film, thumb };
}

export async function saveFrame({ original, film, thumb }: Frame) {
  const folder = `photos/${nanoid()}`;
  const upload = (name: string, body: Buffer) => put(`${folder}/${name}.jpg`, body, {
    access: "public", contentType: "image/jpeg", addRandomSuffix: false,
  });
  const uploads = await Promise.allSettled([
    film ? upload("film", film) : upload("original", original),
    upload("thumb", thumb),
    ...(film ? [upload("original", original)] : []),
  ]);
  const urls = uploads.flatMap((item) => item.status === "fulfilled" ? [item.value.url] : []);
  const failure = uploads.find((item) => item.status === "rejected");
  if (failure) {
    if (urls.length) await del(urls);
    throw failure.reason;
  }
  return { urls, url: urls[0] };
}
