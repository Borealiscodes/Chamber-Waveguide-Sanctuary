import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { Q16, ChamberHallBus, SAMPLE_RATE } from "../src/q16-dsp.js";
import { FeltPianoVoice, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeDryFormantCarrier, renderPsolaChamberVocal } from "../src/psola-vocal.js";

test("Q16.16 chamber trio and hall bus produce bit-exact SHA-256 parity", () => {
  function runOnce() {
    const piano = new FeltPianoVoice(SAMPLE_RATE);
    const cello = new BowedStringVoice(true, SAMPLE_RATE);
    const hall = new ChamberHallBus(SAMPLE_RATE);
    piano.pluck(146.83, 0.7);
    cello.bow(110.0, 0.5);

    const out = new Int32Array(2048);
    for (let i = 0; i < out.length; i++) {
      out[i] = hall.process((piano.tick() + cello.tick()) | 0);
    }
    return crypto.createHash("sha256").update(Buffer.from(out.buffer)).digest("hex");
  }

  const hashA = runOnce();
  const hashB = runOnce();
  assert.equal(hashA, hashB);
});

test("TD-PSOLA vocal vocoder renders non-zero bounded Q16.16 samples", () => {
  const carrier = synthesizeDryFormantCarrier(1.0, 155, SAMPLE_RATE);
  const sung = renderPsolaChamberVocal(
    carrier,
    155,
    [{ startSec: 0.1, endSec: 0.8, targetHz: 293.66 }],
    SAMPLE_RATE
  );

  let maxAbs = 0;
  for (let i = 0; i < sung.length; i++) {
    const abs = Math.abs(sung[i]);
    if (abs > maxAbs) maxAbs = abs;
  }
  assert.ok(maxAbs > 1000, "Expected audible vocal signal");
  assert.ok(maxAbs <= Q16.ONE, "Expected signal bounded within [-1.0, 1.0]");
});
