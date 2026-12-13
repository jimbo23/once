import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";
import { DEFAULT_EVENT, getFilmState, type Look } from "../src/lib/film";
import { develop, RECIPES } from "../src/lib/develop";
import { processFrame } from "../src/lib/negatives";
import { changesLockedSettings, parseSettings } from "../src/lib/settings";

test("shutter and album change at the exact event boundaries, including instant reveal", () => {
  const event = DEFAULT_EVENT;
  const start = Date.parse(event.startsAt), end = Date.parse(event.endsAt), reveal = Date.parse(event.revealsAt);
  assert.equal(getFilmState(event, start - 1), "sealed");
  assert.equal(getFilmState(event, start), "live");
  assert.equal(getFilmState(event, end - 1), "live");
  assert.equal(getFilmState(event, end), "developing");
  assert.equal(getFilmState(event, reveal), "revealed");
  assert.equal(getFilmState({ ...event, revealsAt: event.endsAt }, end), "revealed");
});

test("invalid schedules, unsupported film and partial shot limits cannot be saved", () => {
  const event = DEFAULT_EVENT;
  for (const change of [{ name: " " }, { shots: 1.5 }, { endsAt: event.startsAt }, { revealsAt: event.startsAt },
    { timeZone: "Moon/Base" }, { look: "toString" as Look }]) {
    assert.equal(parseSettings({ ...event, ...change }), null);
  }
  const afterClose = Date.parse(event.endsAt);
  const postponed = { ...event, endsAt: event.revealsAt };
  assert.ok(changesLockedSettings(event, postponed, afterClose));
  assert.ok(!changesLockedSettings(event, postponed, afterClose - 1));
});

test("film protects highlights, keeps a clear original and matches RGB and RGBA rendering", () => {
  const tones = [0, 16, 64, 128, 192, 231, 245, 255];
  for (const look of Object.keys(RECIPES) as Look[]) {
    const rgb = new Uint8ClampedArray(tones.flatMap(v => [v, v, v]));
    const rgba = new Uint8ClampedArray(tones.flatMap(v => [v, v, v, 117]));
    const settings = { ...RECIPES[look], grain: 0, vignette: 0 };
    develop(rgb, tones.length, 1, look, settings, 3);
    develop(rgba, tones.length, 1, look, settings);
    for (let i = 0; i < tones.length; i++) {
      assert.deepEqual(rgba.slice(i * 4, i * 4 + 3), rgb.slice(i * 3, i * 3 + 3));
      assert.equal(rgba[i * 4 + 3], 117);
      if (i) assert.ok(rgb[i * 3 + 1] > rgb[(i - 1) * 3 + 1]);
      if (look === "original") assert.equal(rgb[i * 3], tones[i]);
    }
    if (look === "flash") assert.ok(rgb[5] > rgb[3]);
    if (look === "gold") assert.ok(rgb[9] > rgb[11]);
    assert.ok(Math.max(...rgb.slice(-3)) - Math.min(...rgb.slice(-3)) <= 2);
  }
});

test("a portrait negative survives development and monochrome downloads have no color cast", async () => {
  const original = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#cc9059" } })
    .withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const frame = await processFrame(original, "mono");
  assert.ok(frame?.film);
  assert.deepEqual(frame.original, original);
  const { data, info } = await sharp(frame.film).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [600, 900]);
  assert.equal(data[0], data[1]);
  assert.equal(data[1], data[2]);
  assert.equal((await sharp(frame.thumb).metadata()).height, 640);
  assert.equal(await processFrame(Buffer.from([255, 216, 0]), "flash"), null);
});
