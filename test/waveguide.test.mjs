import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Q16, DEFAULT_SAMPLE_RATE, ChamberlinSVF, StereoChamberHallBus, softLimitQ16 } from "../src/q16-dsp.js";
import { PolyFeltPianoPool, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeVocaliseBuffer, VOCALISE_PHRASES } from "../src/psola-vocal.js";

test("v0.5 calibrated stereo hall & allpass piano produce bit-exact SHA-256 parity", () => {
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

test("Soft-knee limiter bounds extreme polyphonic peaks smoothly without hard clipping", () => {
  const extreme = Q16.fromFloat(2.5);
  const limited = softLimitQ16(extreme);
  assert.ok(limited < Q16.ONE && limited > Q16.HALF);
});

test("Wordless chamber vocalise renders bounded legato Q16.16 samples", () => {
  const voc = synthesizeVocaliseBuffer(VOCALISE_PHRASES, 26.0, DEFAULT_SAMPLE_RATE);
  let maxAbs = 0;
  for (let i = 0; i < voc.length; i++) {
    const a = Math.abs(voc.at(i));
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 1000 && maxAbs <= Q16.ONE);
});
