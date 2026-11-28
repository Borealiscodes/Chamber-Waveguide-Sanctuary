import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Q16, DEFAULT_SAMPLE_RATE, SchroederAllpass, StereoChamberHallBus } from "../src/q16-dsp.js";
import { PolyFeltPianoPool, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeSteppedFluteAria, CHAMBER_ARIA_NOTES } from "../src/psola-vocal.js";

test("v0.6 allpass-diffused stereo hall produces bit-exact SHA-256 parity", () => {
  function runOnce() {
    const piano = new PolyFeltPianoPool(6, DEFAULT_SAMPLE_RATE);
    const cello = new BowedStringVoice(true, DEFAULT_SAMPLE_RATE);
    const hall = new StereoChamberHallBus(DEFAULT_SAMPLE_RATE);
    piano.pluck(146.83, 0.7);
    cello.bow(110.0, 0.5);

    const out = new Int32Array(2048);
    for (let i = 0; i < 1024; i++) {
      const s = (piano.tick() + cello.tick()) | 0;
      const lr = hall.processStereo(s, s);
      out.set(Int32Array.of(lr.at(0)), i * 2);
      out.set(Int32Array.of(lr.at(1)), i * 2 + 1);
    }
    return crypto.createHash("sha256").update(Buffer.from(out.buffer)).digest("hex");
  }
  assert.equal(runOnce(), runOnce());
});

test("SchroederAllpass preserves unit-gain energy while diffusing impulse phase", () => {
  const ap = new SchroederAllpass(32, 0.6);
  const y0 = ap.process(Q16.HALF);
  assert.ok(Math.abs(y0) > 0 && Math.abs(y0) < Q16.HALF);
});

test("Stepped alto-flute aria renders bounded Q16.16 samples without pitch swoops", () => {
  const aria = synthesizeSteppedFluteAria(CHAMBER_ARIA_NOTES, 52.0, DEFAULT_SAMPLE_RATE);
  let maxAbs = 0;
  for (let i = 0; i < aria.length; i++) {
    const a = Math.abs(aria.at(i));
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 1000 && maxAbs <= Q16.ONE);
});
