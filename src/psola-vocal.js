import { Q16, ChamberlinSVF, Q16OnePole, DEFAULT_SAMPLE_RATE } from "./q16-dsp.js";

// Legato Wordless Mezzo-Soprano Vocalise Melodic Arc (Act IV: 24s -> 48s)
// Replaces fake synthetic English syllable babble with pure, warm closed-lip 'oo/mm' hum phrasing
export const VOCALISE_PHRASES = Object.freeze([
  // Phrase 1 (Bars 13-15): Gentle ascending chamber hum
  { caption: "Phrase I — Quietly the winter frost covers every stone", startSec: 24.0, endSec: 29.0, f0Start: 220.0, f0Mid: 293.66, f0End: 261.63 },
  // Phrase 2 (Bars 16-18): Arching legato suspension
  { caption: "Phrase II — Underneath the frozen grass, seeds are waking slow", startSec: 30.0, endSec: 35.0, f0Start: 261.63, f0Mid: 349.23, f0End: 293.66 },
  // Phrase 3 (Bars 19-21): Warm descending modal sigh
  { caption: "Phrase III — Carry now a gentle flame down beside the shore", startSec: 36.0, endSec: 41.0, f0Start: 329.63, f0Mid: 293.66, f0End: 246.94 },
  // Phrase 4 (Bars 22-24): Settling into D3 stillness
  { caption: "Phrase IV — Till the harbor lantern rings, brighter than before", startSec: 42.0, endSec: 47.4, f0Start: 261.63, f0Mid: 220.0, f0End: 146.83 },
]);

// Mode A: Invariant 2-Formant Warm Chamber Vocalise ('oo'/'mm' closed-lip hum, zero F3 SVF ringing)
export function synthesizeVocaliseBuffer(phrases = VOCALISE_PHRASES, totalSec = 48.0, sampleRate = DEFAULT_SAMPLE_RATE) {
  const total = (totalSec * sampleRate) | 0;
  const out = new Int32Array(total);

  // Warm, stable chest/head hum resonances (well below SVF warping ceiling)
  const f1 = new ChamberlinSVF(310, 4.2, 1.15, sampleRate);
  const f2 = new ChamberlinSVF(690, 4.8, 0.58, sampleRate);
  const tilt = new Q16OnePole(0.88); // Deep warm spectral tilt
  const breathLP = new Q16OnePole(0.82);

  // Slow 140 ms exponential legato glide coefficient scaled to hardware sampleRate
  const glideAlpha = 1.0 - Math.exp(-1.0 / (0.14 * sampleRate));

  let rng = 0x51a7b3d9;
  let glottalPhase = 0;
  let curF0 = 220.0;
  let pIdx = 0;

  for (let n = 0; n < total; n++) {
    const t = n / sampleRate;
    while (pIdx < phrases.length && t >= phrases.at(pIdx).endSec) {
      pIdx++;
    }
    if (pIdx >= phrases.length) break;
    const phr = phrases.at(pIdx);
    if (t < phr.startSec) continue;

    const dur = Math.max(0.1, phr.endSec - phr.startSec);
    const elapsed = t - phr.startSec;
    const frac = elapsed / dur;

    // Smooth two-segment legato arch across the phrase
    const targetF0 = frac < 0.5
      ? phr.f0Start + (phr.f0Mid - phr.f0Start) * (frac * 2.0)
      : phr.f0Mid + (phr.f0End - phr.f0Mid) * ((frac - 0.5) * 2.0);

    const vib = elapsed > 0.45 ? Math.min(1.0, (elapsed - 0.45) * 1.8) * 1.4 * Math.sin(2 * Math.PI * 4.5 * elapsed) : 0;
    curF0 += (targetF0 + vib - curF0) * glideAlpha;

    // Smooth Rosenberg glottal wave
    glottalPhase = (glottalPhase + curF0 / sampleRate) % 1.0;
    let g = 0;
    if (glottalPhase < 0.65) {
      g = 0.5 * (1.0 - Math.cos((Math.PI * glottalPhase) / 0.65));
    } else if (glottalPhase < 0.90) {
      g = Math.cos((Math.PI * (glottalPhase - 0.65)) / 0.50);
    }

    rng = (1664525 * rng + 1013904223) >>> 0;
    const white = ((rng >> 16) - 32768) / 32768;
    const breathQ16 = breathLP.process(Q16.fromFloat(white * 0.025));

    const glottalQ16 = (tilt.process(Q16.fromFloat((g - 0.36) * 0.68)) + breathQ16) | 0;
    const tractQ16 = (f1.processBandpass(glottalQ16) + f2.processBandpass(glottalQ16)) | 0;

    // Slow 350ms breath swell in and 450ms fade out
    const env = Math.min(1.0, elapsed / 0.35) * Math.min(1.0, (phr.endSec - t) / 0.45);
    out.set(Int32Array.of(Q16.clamp(Q16.mul(tractQ16, Q16.fromFloat(env * 0.72)), -Q16.ONE, Q16.ONE)), n);
  }
  return out;
}

// Mode B: TD-PSOLA pitch-contour locker for authentic external Piper VITS .wav files
export function lockExternalWavToScore(dryQ16, sourceF0 = 155, phrases = VOCALISE_PHRASES, totalSec = 48.0, sampleRate = DEFAULT_SAMPLE_RATE) {
  const out = new Int32Array((totalSec * sampleRate) | 0);
  const srcPeriod = Math.max(32, (sampleRate / sourceF0) | 0);
  let synCursor = (24.0 * sampleRate) | 0;
  let curF0 = 220.0;

  while (synCursor < out.length - srcPeriod * 2) {
    const t = synCursor / sampleRate;
    const phr = phrases.find((p) => t >= p.startSec && t < p.endSec);
    if (!phr) {
      synCursor += srcPeriod;
      continue;
    }
    const elapsed = t - phr.startSec;
    const frac = elapsed / Math.max(0.1, phr.endSec - phr.startSec);
    const targetF0 = frac < 0.5
      ? phr.f0Start + (phr.f0Mid - phr.f0Start) * (frac * 2.0)
      : phr.f0Mid + (phr.f0End - phr.f0Mid) * ((frac - 0.5) * 2.0);
    curF0 += (targetF0 - curF0) * 0.04;

    const tgtPeriod = Math.max(32, (sampleRate / curF0) | 0);
    const winRadius = Math.min(srcPeriod, tgtPeriod);
    const normScale = tgtPeriod / winRadius;

    const globalFrac = (t - 24.0) / 23.4;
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
