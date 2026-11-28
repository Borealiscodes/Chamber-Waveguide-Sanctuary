/**
 * scripts/render-ci-wavs.mjs
 * Renders deterministic 16-bit PCM .wav artifacts for CI verification:
 *   1. artifacts/chamber-ostinato.wav   (Felt Piano + Pizzicato/Bowed Cello & Viola)
 *   2. artifacts/chamber-vocal-psola.wav (TD-PSOLA pitch-locked vocal over chamber trio)
 */

import fs from "node:fs";
import path from "node:path";
import { Q16, SAMPLE_RATE, ChamberHallBus } from "../src/q16-dsp.js";
import { FeltPianoVoice, BowedStringVoice } from "../src/chamber-trio.js";
import { synthesizeDryFormantCarrier, renderPsolaChamberVocal } from "../src/psola-vocal.js";

function encodeWav16(samplesQ16, sampleRate = SAMPLE_RATE) {
  const numSamples = samplesQ16.length;
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);

  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buf.writeUInt16LE(2, 32);  // Block align
  buf.writeUInt16LE(16, 34); // Bits per sample
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Q16.clamp(samplesQ16[i], -Q16.ONE, Q16.ONE);
    const pcm16 = Math.max(-32768, Math.min(32767, (clamped >> 1) | 0));
    buf.writeInt16LE(pcm16, 44 + i * 2);
  }
  return buf;
}

// D-minor sparse chamber progression inspired by Berlin Heimathafen acoustics
const EVENTS = [
  { sec: 0.0, type: "piano", hz: 146.83, vel: 0.72 }, // D3
  { sec: 0.0, type: "cello_pluck", hz: 73.42, vel: 0.75 }, // D2
  { sec: 0.45, type: "piano", hz: 220.0, vel: 0.58 }, // A3
  { sec: 0.9, type: "piano", hz: 261.63, vel: 0.62 }, // C4
  { sec: 1.35, type: "viola_bow", hz: 293.66, vel: 0.5 }, // D4
  { sec: 1.8, type: "piano", hz: 174.61, vel: 0.68 }, // F3
  { sec: 1.8, type: "cello_bow", hz: 110.0, vel: 0.55 }, // A2
  { sec: 2.25, type: "piano", hz: 220.0, vel: 0.55 }, // A3
  { sec: 2.7, type: "piano", hz: 293.66, vel: 0.64 }, // D4
  { sec: 3.15, type: "viola_bow", hz: 329.63, vel: 0.48 }, // E4
  { sec: 3.6, type: "piano", hz: 146.83, vel: 0.7 }, // D3
  { sec: 3.6, type: "cello_pluck", hz: 73.42, vel: 0.72 }, // D2
  { sec: 4.5, type: "release", hz: 0, vel: 0 },
];

const VOCAL_SCORE = [
  { startSec: 0.5, endSec: 1.65, targetHz: 293.66 }, // D4
  { startSec: 1.85, endSec: 2.95, targetHz: 261.63 }, // C4
  { startSec: 3.1, endSec: 4.6, targetHz: 220.0 },  // A3
];

function renderSession(includeVocal = false) {
  const durationSec = 5.5;
  const totalSamples = (durationSec * SAMPLE_RATE) | 0;
  const out = new Int32Array(totalSamples);

  const piano = new FeltPianoVoice(SAMPLE_RATE);
  const cello = new BowedStringVoice(true, SAMPLE_RATE);
  const viola = new BowedStringVoice(false, SAMPLE_RATE);
  const hall = new ChamberHallBus(SAMPLE_RATE);

  let vocalBuf = null;
  if (includeVocal) {
    const carrier = synthesizeDryFormantCarrier(2.4, 155, SAMPLE_RATE);
    vocalBuf = renderPsolaChamberVocal(carrier, 155, VOCAL_SCORE, SAMPLE_RATE);
  }

  let evIdx = 0;
  for (let n = 0; n < totalSamples; n++) {
    const curSec = n / SAMPLE_RATE;
    while (evIdx < EVENTS.length && curSec >= EVENTS[evIdx].sec) {
      const ev = EVENTS[evIdx++];
      if (ev.type === "piano") piano.pluck(ev.hz, ev.vel);
      if (ev.type === "cello_pluck") cello.pluck(ev.hz, ev.vel);
      if (ev.type === "cello_bow") cello.bow(ev.hz, ev.vel);
      if (ev.type === "viola_bow") viola.bow(ev.hz, ev.vel);
      if (ev.type === "release") {
        cello.release();
        viola.release();
      }
    }

    let sum = (piano.tick() + cello.tick() + viola.tick()) | 0;
    if (vocalBuf && n < vocalBuf.length) {
      sum = (sum + vocalBuf[n]) | 0;
    }
    out[n] = hall.process(sum);
  }
  return out;
}

fs.mkdirSync("artifacts", { recursive: true });

const trioWav = encodeWav16(renderSession(false));
fs.writeFileSync(path.join("artifacts", "chamber-ostinato.wav"), trioWav);

const vocalWav = encodeWav16(renderSession(true));
fs.writeFileSync(path.join("artifacts", "chamber-vocal-psola.wav"), vocalWav);

console.log(`Rendered artifacts/chamber-ostinato.wav (${trioWav.length} bytes)`);
console.log(`Rendered artifacts/chamber-vocal-psola.wav (${vocalWav.length} bytes)`);
