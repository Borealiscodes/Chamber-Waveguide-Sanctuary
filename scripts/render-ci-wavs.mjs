import fs from "node:fs";
import path from "node:path";
import { Q16, DEFAULT_SAMPLE_RATE, StereoChamberHallBus } from "../src/q16-dsp.js";
import { PolyFeltPianoPool, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeSteppedFluteAria, CHAMBER_ARIA_NOTES } from "../src/psola-vocal.js";
import { buildProgressiveChamberEvents, TOTAL_DURATION_SEC } from "../src/chamber-score.js";

function encodeStereoWav16(leftQ16, rightQ16, sampleRate = DEFAULT_SAMPLE_RATE) {
  const numFrames = leftQ16.length;
  const dataBytes = numFrames * 4;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-32768, Math.min(32767, (Q16.clamp(leftQ16.at(i), -Q16.ONE, Q16.ONE) >> 1) | 0));
    const r = Math.max(-32768, Math.min(32767, (Q16.clamp(rightQ16.at(i), -Q16.ONE, Q16.ONE) >> 1) | 0));
    buf.writeInt16LE(l, 44 + i * 4);
    buf.writeInt16LE(r, 44 + i * 4 + 2);
  }
  return buf;
}

export function renderFullArrangement(durationSec = TOTAL_DURATION_SEC, sampleRate = DEFAULT_SAMPLE_RATE) {
  const totalFrames = (durationSec * sampleRate) | 0;
  const outL = new Int32Array(totalFrames);
  const outR = new Int32Array(totalFrames);

  const piano = new PolyFeltPianoPool(6, sampleRate);
  const cello = new BowedStringVoice(true, sampleRate);
  const viola = new BowedStringVoice(false, sampleRate);
  const hall = new StereoChamberHallBus(sampleRate);
  const events = buildProgressiveChamberEvents();
  const soloVoice = synthesizeSteppedFluteAria(CHAMBER_ARIA_NOTES, durationSec, sampleRate);

  let evIdx = 0;
  for (let n = 0; n < totalFrames; n++) {
    const t = n / sampleRate;
    while (evIdx < events.length && t >= events.at(evIdx).sec) {
      const e = events.at(evIdx++);
      if (e.voice === "piano") piano.pluck(e.hz, e.vel);
      if (e.voice === "cello" && e.mode === "pluck") cello.pluck(e.hz, e.vel);
      if (e.voice === "cello" && e.mode === "bow") cello.bow(e.hz, e.vel);
      if (e.voice === "cello" && e.mode === "release") cello.release();
      if (e.voice === "viola" && e.mode === "bow") viola.bow(e.hz, e.vel);
      if (e.voice === "viola" && e.mode === "release") viola.release();
    }

    const pSig = piano.tick();
    const cSig = cello.tick();
    const vSig = viola.tick();
    const sSig = n < soloVoice.length ? soloVoice.at(n) : 0;

    const dryL = (Q16.mul(pSig, Q16.fromFloat(0.55)) + Q16.mul(vSig, Q16.fromFloat(0.50)) + Q16.mul(cSig, Q16.fromFloat(0.35)) + Q16.mul(sSig, Q16.fromFloat(0.48))) | 0;
    const dryR = (Q16.mul(pSig, Q16.fromFloat(0.38)) + Q16.mul(vSig, Q16.fromFloat(0.38)) + Q16.mul(cSig, Q16.fromFloat(0.56)) + Q16.mul(sSig, Q16.fromFloat(0.48))) | 0;

    const stereo = hall.processStereo(dryL, dryR);
    outL.set(Int32Array.of(stereo.at(0)), n);
    outR.set(Int32Array.of(stereo.at(1)), n);
  }
  return { outL, outR };
}

if (import.meta.url === `file://${process.argv.at(1)}`) {
  fs.mkdirSync("artifacts", { recursive: true });
  const { outL, outR } = renderFullArrangement(TOTAL_DURATION_SEC, DEFAULT_SAMPLE_RATE);
  const wav = encodeStereoWav16(outL, outR, DEFAULT_SAMPLE_RATE);
  fs.writeFileSync(path.join("artifacts", "chamber-largo-v06.wav"), wav);
  console.log(`Rendered artifacts/chamber-largo-v06.wav (${wav.length} bytes)`);
}
