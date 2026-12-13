import type { Look } from "./film";

export type Adjustments = {
  exposure: number;
  contrast: number;
  warmth: number;
  saturation: number;
  grain: number;
  vignette: number;
};

export const RECIPES: Record<Look, Adjustments> = {
  flash:    { exposure: 0.1, contrast: 9, warmth: 6, saturation: 6, grain: 22, vignette: 24 },
  gold:     { exposure: 0.1, contrast: -4, warmth: 21, saturation: -6, grain: 30, vignette: 15 },
  mono:     { exposure: 0, contrast: 12, warmth: 0, saturation: 0, grain: 19, vignette: 19 },
  original: { exposure: 0, contrast: 0, warmth: 0, saturation: 0, grain: 0, vignette: 0 },
};

// Output luminance at 32-level intervals. A toe keeps detail in suits, a shoulder in whites.
const CURVES = {
  flash: [3, 27, 62, 101, 137, 171, 202, 230, 253],
  gold: [14, 40, 69, 103, 138, 170, 199, 227, 249],
  mono: [5, 29, 62, 98, 134, 170, 204, 232, 252],
  original: [0, 32, 64, 96, 128, 160, 192, 224, 255],
};

function lookup(look: Look, settings: Adjustments) {
  const curve = CURVES[look];
  const gain = 2 ** (settings.exposure * 0.55);
  const table = new Float32Array(256 * 5);
  for (let i = 0; i < 256; i++) {
    const x = i * gain / (255 + i * (gain - 1));
    const level = x * 255;
    const k = Math.min(7, Math.floor(level / 32));
    const fraction = (level - k * 32) / (k === 7 ? 31 : 32);
    const tone = curve[k] + fraction * (curve[k + 1] - curve[k]);
    const mids = 4 * x * (1 - x);
    const shadows = (1 - x) ** 3;
    const warmth = settings.warmth * 0.43 * mids;
    const cool = look === "flash" ? 7 * shadows : look === "gold" ? 2 * shadows : 0;
    const t = i * 5;
    table[t] = tone - i + (level - 128) * settings.contrast * 0.01 * mids;
    table[t + 1] = warmth - cool * 0.8;
    table[t + 2] = warmth * 0.12 + cool * 0.83;
    table[t + 3] = cool - warmth * 1.15;
    table[t + 4] = settings.grain * 0.39 * (0.3 + 0.7 * mids);
  }
  return table;
}

// Same sRGB transform for browser proofs, album masters and saved edits. Alpha is untouched.
export function develop(
  pixels: Uint8ClampedArray, width: number, height: number, look: Look,
  settings = RECIPES[look], channels: 3 | 4 = 4,
) {
  if (look === "original" && Object.values(settings).every((v) => v === 0)) return;
  const table = lookup(look, settings);
  const saturation = look === "mono" ? -1 : settings.saturation / 100;
  const edge = settings.vignette * 0.006;
  const radius = 1 / (width * width + height * height);
  let noise = 0x13579bdf;
  let index = 0;
  for (let y = 0; y < height; y++) {
    const dy = (2 * y + 1 - height) ** 2;
    for (let x = 0; x < width; x++, index += channels) {
      const r = pixels[index], g = pixels[index + 1], b = pixels[index + 2];
      const luma = (r * 54 + g * 183 + b * 19 + 128) >> 8;
      const t = luma * 5;
      const distance = (dy + (2 * x + 1 - width) ** 2) * radius;
      const falloff = 1 - distance * distance * edge;
      // Two samples give centered, repeatable luminance grain instead of RGB speckle.
      noise ^= noise << 13;
      noise ^= noise >>> 17;
      noise ^= noise << 5;
      const grain = ((noise >>> 24) + (noise & 255) - 255) * table[t + 4] / 255;
      const shift = table[t] + grain;
      pixels[index] = (r + (r - luma) * saturation + shift + table[t + 1]) * falloff;
      pixels[index + 1] = (g + (g - luma) * saturation + shift + table[t + 2]) * falloff;
      pixels[index + 2] = (b + (b - luma) * saturation + shift + table[t + 3]) * falloff;
    }
  }
}
