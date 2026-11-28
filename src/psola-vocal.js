import { Q16, ChamberlinSVF, Q16OnePole, SAMPLE_RATE } from "./q16-dsp.js";

// Vowel formant targets (F1, F2, F3 in Hz)
const VOWELS = Object.freeze({
  oo: Float32Array.of(320, 720, 2350),
  oh: Float32Array.of(430, 820, 2450),
  ah: Float32Array.of(680, 1120, 2500),
  eh: Float32Array.of(520, 1750, 2480),
  ee: Float32Array.of(300, 2150, 2750),
  uh: Float32Array.of(500, 1250, 2450),
});

// Original derived winter-shore stanza ("Underneath the Winter Shore")
export const DERIVED_LYRIC_SCORE = Object.freeze([
  // Line 1 (Bars 13-15): "Qui-et-ly the win-ter frost..."
  { word: "Qui-", startSec: 24.0, endSec: 24.65, f0Start: 220.0, f0End: 293.66, vowel: "ah", cons: true },
  { word: "et-",  startSec: 24.65, endSec: 25.1, f0Start: 293.66, f0End: 293.66, vowel: "eh", cons: false },
  { word: "ly",   startSec: 25.1, endSec: 25.8, f0Start: 293.66, f0End: 261.63, vowel: "ee", cons: false },
  { word: "the",  startSec: 25.9, endSec: 26.3, f0Start: 261.63, f0End: 261.63, vowel: "uh", cons: true },
  { word: "win-", startSec: 26.3, endSec: 26.95, f0Start: 261.63, f0End: 329.63, vowel: "ee", cons: false },
  { word: "ter",  startSec: 26.95, endSec: 27.45, f0Start: 329.63, f0End: 293.66, vowel: "uh", cons: true },
  { word: "frost",startSec: 27.45, endSec: 28.8, f0Start: 293.66, f0End: 220.0, vowel: "oh", cons: true },

  // Line 2 (Bars 16-18): "Un-der-neath the fro-zen grass..."
  { word: "Un-",  startSec: 30.0, endSec: 30.5, f0Start: 220.0, f0End: 261.63, vowel: "uh", cons: false },
  { word: "der-", startSec: 30.5, endSec: 30.95, f0Start: 261.63, f0End: 293.66, vowel: "uh", cons: true },
  { word: "neath",startSec: 30.95, endSec: 31.75, f0Start: 293.66, f0End: 349.23, vowel: "ee", cons: false },
  { word: "the",  startSec: 31.85, endSec: 32.2, f0Start: 349.23, f0End: 329.63, vowel: "uh", cons: true },
  { word: "fro-", startSec: 32.2, endSec: 32.9, f0Start: 329.63, f0End: 293.66, vowel: "oh", cons: true },
  { word: "zen",  startSec: 32.9, endSec: 33.4, f0Start: 293.66, f0End: 261.63, vowel: "eh", cons: false },
  { word: "grass",startSec: 33.4, endSec: 34.9, f0Start: 261.63, f0End: 220.0, vowel: "ah", cons: true },

  // Line 3 (Bars 19-21): "Car-ry now a gen-tle flame..."
  { word: "Car-", startSec: 36.0, endSec: 36.55, f0Start: 293.66, f0End: 349.23, vowel: "ah", cons: true },
  { word: "ry",   startSec: 36.55, endSec: 37.1, f0Start: 349.23, f0End: 329.63, vowel: "ee", cons: false },
  { word: "now",  startSec: 37.1, endSec: 37.85, f0Start: 329.63, f0End: 293.66, vowel: "ah", cons: false },
  { word: "a",    startSec: 37.95, endSec: 38.3, f0Start: 293.66, f0End: 293.66, vowel: "uh", cons: false },
  { word: "gen-", startSec: 38.3, endSec: 38.9, f0Start: 293.66, f0End: 261.63, vowel: "eh", cons: true },
  { word: "tle",  startSec: 38.9, endSec: 39.4, f0Start: 261.63, f0End: 246.94, vowel: "uh", cons: true },
  { word: "flame",startSec: 39.4, endSec: 41.0, f0Start: 246.94, f0End: 220.0, vowel: "eh", cons: true },

  // Line 4 (Bars 22-24): "Bright-er than be-fore."
  { word: "Bright-",startSec: 42.0, endSec: 42.8, f0Start: 261.63, f0End: 293.66, vowel: "ah", cons: true },
  { word: "er",   startSec: 42.8, endSec: 43.35, f0Start: 293.66, f0End: 261.63, vowel: "uh", cons: false },
  { word: "than", startSec: 43.35, endSec: 43.9, f0Start: 261.63, f0End: 246.94, vowel: "eh", cons: true },
  { word: "be-",  startSec: 43.9, endSec: 44.5, f0Start: 246.94, f0End: 220.0, vowel: "ee", cons: true },
  { word: "fore.",startSec: 44.5, endSec: 47.2, f0Start: 220.0, f0End: 146.83, vowel: "oh", cons: true },
]);

// Path B: Zero-Dependency Multi-Syllable Rosenberg + SVF Formant Trajectory Synthesizer
export function synthesizeLyricAriaBuffer(score = DERIVED_LYRIC_SCORE, totalSec = 48.0, sampleRate = SAMPLE_RATE) {
  const total = (totalSec * sampleRate) | 0;
  const out = new Int32Array(total);

  const f1 = new ChamberlinSVF(430, 4.5, 1.25, sampleRate);
  const f2 = new ChamberlinSVF(820, 5.2, 0.72, sampleRate);
  const f3 = new ChamberlinSVF(2450, 6.5, 0.16, sampleRate);
  const tilt = new Q16OnePole(0.84);
  const breathLP = new Q16OnePole(0.76);
  const consBP = new ChamberlinSVF(3200, 2.5, 0.22, sampleRate);

  let rng = 0x51a7b3d9;
  let glottalPhase = 0;
  let curF0 = 220.0;
  let curF1 = 430, curF2 = 820, curF3 = 2450;
  let sylIdx = 0;

  for (let n = 0; n < total; n++) {
    const t = n / sampleRate;
    while (sylIdx < score.length && t >= score.at(sylIdx).endSec) {
      sylIdx++;
    }
    if (sylIdx >= score.length) break;
    const syl = score.at(sylIdx);
    if (t < syl.startSec) continue;

    const dur = Math.max(0.05, syl.endSec - syl.startSec);
    const elapsed = t - syl.startSec;
    const frac = elapsed / dur;

    // 55 ms exponential portamento + contour glide
    const targetF0 = syl.f0Start + (syl.f0End - syl.f0Start) * frac;
    const vib = elapsed > 0.35 ? Math.min(1.0, (elapsed - 0.35) * 2.0) * 1.6 * Math.sin(2 * Math.PI * 4.6 * elapsed) : 0;
    curF0 += (targetF0 + vib - curF0) * 0.0012;

    // Smooth formant glide into syllable vowel
    const vTargets = VOWELS[syl.vowel] || VOWELS.oh;
    curF1 += (vTargets.at(0) - curF1) * 0.0015;
    curF2 += (vTargets.at(1) - curF2) * 0.0015;
    curF3 += (vTargets.at(2) - curF3) * 0.0015;
    if ((n & 15) === 0) {
      f1.setParams(curF1, 4.5);
      f2.setParams(curF2, 5.2);
      f3.setParams(curF3, 6.5);
    }

    // Rosenberg glottal pulse
    glottalPhase = (glottalPhase + curF0 / sampleRate) % 1.0;
    let g = 0;
    if (glottalPhase < 0.62) {
      g = 0.5 * (1.0 - Math.cos((Math.PI * glottalPhase) / 0.62));
    } else if (glottalPhase < 0.86) {
      g = Math.cos((Math.PI * (glottalPhase - 0.62)) / 0.48);
    }

    rng = (1664525 * rng + 1013904223) >>> 0;
    const white = ((rng >> 16) - 32768) / 32768;
    const breathQ16 = breathLP.process(Q16.fromFloat(white * 0.04));

    // Soft consonant air transient on first 45 ms of consonant-initial syllables
    let consQ16 = 0;
    if (syl.cons && elapsed < 0.045) {
      const cEnv = Math.sin((elapsed / 0.045) * Math.PI);
      consQ16 = consBP.processBandpass(Q16.fromFloat(white * cEnv * 0.35));
    }

    const glottalQ16 = (tilt.process(Q16.fromFloat((g - 0.35) * 0.72)) + breathQ16) | 0;
    const tractQ16 = (
      f1.processBandpass(glottalQ16) +
      f2.processBandpass(glottalQ16) +
      f3.processBandpass(glottalQ16) +
      consQ16
    ) | 0;

    const env = Math.min(1.0, elapsed * 10.0) * Math.min(1.0, (syl.endSec - t) * 8.0);
    out.set(Int32Array.of(Q16.clamp(Q16.mul(tractQ16, Q16.fromFloat(env * 0.85)), -Q16.ONE, Q16.ONE)), n);
  }
  return out;
}

// Path A: TD-PSOLA pitch-contour locker for imported real Piper VITS .wav files
export function lockExternalWavToScore(dryQ16, sourceF0 = 155, score = DERIVED_LYRIC_SCORE, totalSec = 48.0, sampleRate = SAMPLE_RATE) {
  const out = new Int32Array((totalSec * sampleRate) | 0);
  const srcPeriod = Math.max(32, (sampleRate / sourceF0) | 0);
  let synCursor = (24.0 * sampleRate) | 0;
  let curF0 = 220.0;

  while (synCursor < out.length - srcPeriod * 2) {
    const t = synCursor / sampleRate;
    const syl = score.find((s) => t >= s.startSec && t < s.endSec);
    if (!syl) {
      synCursor += srcPeriod;
      continue;
    }
    const elapsed = t - syl.startSec;
    const frac = elapsed / Math.max(0.05, syl.endSec - syl.startSec);
    const targetF0 = syl.f0Start + (syl.f0End - syl.f0Start) * frac;
    curF0 += (targetF0 - curF0) * 0.08;

    const tgtPeriod = Math.max(32, (sampleRate / curF0) | 0);
    const winRadius = Math.min(srcPeriod, tgtPeriod);
    const normScale = tgtPeriod / winRadius;

    const globalFrac = (t - 24.0) / 23.2;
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
