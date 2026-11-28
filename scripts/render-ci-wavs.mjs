import fs from "node:fs";
import path from "node:path";
import { Q16, SAMPLE_RATE, StereoChamberHallBus } from "../src/q16-dsp.js";
import { PolyFeltPianoPool, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeLyricAriaBuffer, DERIVED_LYRIC_SCORE } from "../src/psola-vocal.js";
import { buildProgressiveChamberEvents, TOTAL_DURATION_SEC } from "../src/chamber-score.js";

function encodeStereoWav16(leftQ16, rightQ16, sampleRate = SAMPLE_RATE) {
  const numFrames = leftQ16.length;
  const dataBytes = numFrames * 4;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22); // 2-channel Stereo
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

export function renderFullArrangement(durationSec = TOTAL_DURATION_SEC) {
  const totalFrames = (durationSec * SAMPLE_RATE) | 0;
  const outL = new Int32Array(totalFrames);
  const outR = new Int32Array(totalFrames);

  const piano = new PolyFeltPianoPool(6, SAMPLE_RATE);
  const cello = new BowedStringVoice(true, SAMPLE_RATE);
  const viola = new BowedStringVoice(false, SAMPLE_RATE);
  const hall = new StereoChamberHallBus(SAMPLE_RATE);
  const events = buildProgressiveChamberEvents();
  const vocal = synthesizeLyricAriaBuffer(DERIVED_LYRIC_SCORE, durationSec, SAMPLE_RATE);

  let evIdx = 0;
  for (let n = 0; n < totalFrames; n++) {
    const t = n / SAMPLE_RATE;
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
    const vocSig = n < vocal.length ? vocal.at(n) : 0;

    // Constant-power stereo stage panning (Piano L, Viola L-Center, Cello R-Center, Vocal Center)
    const dryL = (Q16.mul(pSig, Q16.fromFloat(0.62)) + Q16.mul(vSig, Q16.fromFloat(0.58)) + Q16.mul(cSig, Q16.fromFloat(0.38)) + Q16.mul(vocSig, Q16.fromFloat(0.55))) | 0;
    const dryR = (Q16.mul(pSig, Q16.fromFloat(0.42)) + Q16.mul(vSig, Q16.fromFloat(0.42)) + Q16.mul(cSig, Q16.fromFloat(0.64)) + Q16.mul(vocSig, Q16.fromFloat(0.55))) | 0;

    const stereo = hall.processStereo(dryL, dryR);
    outL.set(Int32Array.of(stereo.at(0)), n);
    outR.set(Int32Array.of(stereo.at(1)), n);
  }
  return { outL, outR };
}

if (import.meta.url === `file://${process.argv.at(1)}`) {
  fs.mkdirSync("artifacts", { recursive: true });
  const { outL, outR } = renderFullArrangement(TOTAL_DURATION_SEC);
  const wav = encodeStereoWav16(outL, outR, SAMPLE_RATE);
  fs.writeFileSync(path.join("artifacts", "chamber-progressive-v04.wav"), wav);
  console.log(`Rendered artifacts/chamber-progressive-v04.wav (${wav.length} bytes)`);
}
