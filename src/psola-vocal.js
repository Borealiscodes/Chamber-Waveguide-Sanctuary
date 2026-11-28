import { Q16, Q16OnePole, DEFAULT_SAMPLE_RATE } from "./q16-dsp.js";

// Stepped Contemplative Chamber Melody (Act IV: 48s -> 96s, 60 BPM Largo)
// Discrete stepped notes (no multi-second frequency swoops!)
export const CHAMBER_ARIA_NOTES = Object.freeze([
  // Phrase 1 (Bars 13-15): "Quietly the winter frost covers every stone"
  { caption: "Quietly the winter frost covers every stone,", startSec: 48.0, endSec: 49.5, hz: 293.66 }, // D4
  { caption: "Quietly the winter frost covers every stone,", startSec: 49.5, endSec: 51.0, hz: 329.63 }, // E4
  { caption: "Quietly the winter frost covers every stone,", startSec: 51.0, endSec: 53.0, hz: 349.23 }, // F4
  { caption: "Quietly the winter frost covers every stone,", startSec: 53.0, endSec: 55.0, hz: 329.63 }, // E4
  { caption: "Quietly the winter frost covers every stone,", startSec: 55.0, endSec: 58.0, hz: 293.66 }, // D4

  // Phrase 2 (Bars 16-18): "Underneath the frozen grass, seeds are waking slow;"
  { caption: "Underneath the frozen grass, seeds are waking slow;", startSec: 60.0, endSec: 61.5, hz: 329.63 }, // E4
  { caption: "Underneath the frozen grass, seeds are waking slow;", startSec: 61.5, endSec: 63.0, hz: 392.00 }, // G4
  { caption: "Underneath the frozen grass, seeds are waking slow;", startSec: 63.0, endSec: 65.0, hz: 440.00 }, // A4
  { caption: "Underneath the frozen grass, seeds are waking slow;", startSec: 65.0, endSec: 67.0, hz: 392.00 }, // G4
  { caption: "Underneath the frozen grass, seeds are waking slow;", startSec: 67.0, endSec: 70.0, hz: 349.23 }, // F4

  // Phrase 3 (Bars 19-21): "Carry now a gentle flame down beside the shore,"
  { caption: "Carry now a gentle flame down beside the shore,", startSec: 72.0, endSec: 73.5, hz: 349.23 }, // F4
  { caption: "Carry now a gentle flame down beside the shore,", startSec: 73.5, endSec: 75.0, hz: 329.63 }, // E4
  { caption: "Carry now a gentle flame down beside the shore,", startSec: 75.0, endSec: 77.0, hz: 293.66 }, // D4
  { caption: "Carry now a gentle flame down beside the shore,", startSec: 77.0, endSec: 79.0, hz: 261.63 }, // C4
  { caption: "Carry now a gentle flame down beside the shore,", startSec: 79.0, endSec: 82.0, hz: 220.00 }, // A3

  // Phrase 4 (Bars 22-24): "Till the harbor lantern rings, brighter than before."
  { caption: "Till the harbor lantern rings, brighter than before.", startSec: 84.0, endSec: 86.0, hz: 261.63 }, // C4
  { caption: "Till the harbor lantern rings, brighter than before.", startSec: 86.0, endSec: 88.0, hz: 293.66 }, // D4
  { caption: "Till the harbor lantern rings, brighter than before.", startSec: 88.0, endSec: 90.5, hz: 329.63 }, // E4
  { caption: "Till the harbor lantern rings, brighter than before.", startSec: 90.5, endSec: 95.0, hz: 293.66 }, // D4
]);

// Mode A (Offline Default): Pure Stepped Wooden Alto-Flute / Glass Harmonic Voice
// Zero sliding pitch swoops -> completely eliminates cetacean / whale artifacts
export function synthesizeSteppedFluteAria(notes = CHAMBER_ARIA_NOTES, totalSec = 96.0, sampleRate = DEFAULT_SAMPLE_RATE) {
  const total = (totalSec * sampleRate) | 0;
  const out = new Int32Array(total);
  const breathLP = new Q16OnePole(0.86);
  let rng = 0x51a7b3d9;
  let phase = 0;
  let nIdx = 0;

  for (let n = 0; n < total; n++) {
    const t = n / sampleRate;
    while (nIdx < notes.length && t >= notes.at(nIdx).endSec) {
      nIdx++;
    }
    if (nIdx >= notes.length) break;
    const note = notes.at(nIdx);
    if (t < note.startSec) continue;

    const elapsed = t - note.startSec;
    const remain = note.endSec - t;

    // Gentle 4.4 Hz chamber vibrato only after 0.45s on held notes
    const vib = elapsed > 0.45 ? Math.min(1.0, (elapsed - 0.45) * 1.5) * 1.2 * Math.sin(2 * Math.PI * 4.4 * elapsed) : 0;
    const f0 = note.hz + vib;

    phase = (phase + f0 / sampleRate) % 1.0;
    const p1 = Math.sin(2 * Math.PI * phase);
    const p2 = 0.22 * Math.sin(4 * Math.PI * phase); // Warm octave overtone
    const p3 = 0.06 * Math.sin(6 * Math.PI * phase); // Soft twelfth breath shimmer

    rng = (1664525 * rng + 1013904223) >>> 0;
    const white = ((rng >> 16) - 32768) / 32768;
    const breath = Q16.toFloat(breathLP.process(Q16.fromFloat(white * 0.03)));

    // Smooth 140 ms attack & 180 ms release per stepped note
    const env = Math.min(1.0, elapsed / 0.14) * Math.min(1.0, remain / 0.18);
    const sample = (p1 + p2 + p3 + breath) * env * 0.36;
    out.set(Int32Array.of(Q16.clamp(Q16.fromFloat(sample), -Q16.ONE, Q16.ONE)), n);
  }
  return out;
}

// Mode B: TD-PSOLA pitch-contour locker for real Piper VITS .wav files (stepped note locking)
export function lockExternalWavToScore(dryQ16, sourceF0 = 215, notes = CHAMBER_ARIA_NOTES, totalSec = 96.0, sampleRate = DEFAULT_SAMPLE_RATE) {
  const out = new Int32Array((totalSec * sampleRate) | 0);
  const srcPeriod = Math.max(32, (sampleRate / sourceF0) | 0);
  let synCursor = (48.0 * sampleRate) | 0;

  while (synCursor < out.length - srcPeriod * 2) {
    const t = synCursor / sampleRate;
    const note = notes.find((nt) => t >= nt.startSec && t < nt.endSec);
    if (!note) {
      synCursor += srcPeriod;
      continue;
    }

    const tgtPeriod = Math.max(32, (sampleRate / note.hz) | 0);
    const winRadius = Math.min(srcPeriod, tgtPeriod);
    const normScale = tgtPeriod / winRadius;

    const globalFrac = (t - 48.0) / 47.0;
    const rawSrc = (globalFrac * (dryQ16.length - winRadius * 3) + winRadius) | 0;
    const srcMark = ((rawSrc / srcPeriod) | 0) * srcPeriod;
    const gainQ16 = Q16.fromFloat(normScale * 0.85);

    for (let k = -winRadius; k <= winRadius; k++) {
      const sIdx = srcMark + k;
      const dIdx = synCursor + k;
      if (sIdx >= 0 && sIdx < dryQ16.length && dIdx >= 0 && dIdx < out.length) {
        const w = 0.5 * (1.0 + Math.cos((Math.PI * k) / winRadius));
        const grain = Q16.mul(dryQ16.at(sIdx), Q16.fromFloat(w));
        out.set(Int32Array.of(Q16.clamp((out.at(dIdx) + Q16.mul(grain, gainQ16)) | 0, -Q16.ONE, Q16.ONE)), dIdx);
      }
    }
    synCursor += tgtPeriod;
  }
  return out;
}
