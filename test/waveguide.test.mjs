import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Q16, SAMPLE_RATE, ChamberlinSVF, StereoChamberHallBus } from "../src/q16-dsp.js";
import { PolyFeltPianoPool, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeLyricAriaBuffer, DERIVED_LYRIC_SCORE } from "../src/psola-vocal.js";

test("v0.4 SVF resonators, 6-voice piano & stereo hall bus produce bit-exact SHA-256 parity", () => {
  function runOnce() {
    const piano = new PolyFeltPianoPool(6, SAMPLE_RATE);
    const cello = new BowedStringVoice(true, SAMPLE_RATE);
    const hall = new StereoChamberHallBus(SAMPLE_RATE);
    piano.pluck(146.83, 0.7);
    piano.pluck(220.0, 0.6);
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

test("ChamberlinSVF decays cleanly to zero without limit-cycle whine", () => {
  const svf = new ChamberlinSVF(102, 4.5, 1.0, SAMPLE_RATE);
  svf.processBandpass(Q16.HALF);
  let last = 0;
  for (let i = 0; i < 20000; i++) last = svf.processBandpass(0);
  assert.ok(Math.abs(last) < 4, `Expected zero-input decay, got ${last}`);
});

test("Derived-lyric multi-syllable aria renders bounded Q16.16 samples", () => {
  const aria = synthesizeLyricAriaBuffer(DERIVED_LYRIC_SCORE, 26.0, SAMPLE_RATE);
  let maxAbs = 0;
  for (let i = 0; i < aria.length; i++) {
    const a = Math.abs(aria.at(i));
    if (a > maxAbs) maxAbs = a;
  }
  assert.ok(maxAbs > 1000 && maxAbs <= Q16.ONE);
});
