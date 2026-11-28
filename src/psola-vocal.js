/**
 * src/psola-vocal.js
 * Deterministic Q16.16 Time-Domain Pitch-Synchronous Overlap-Add (TD-PSOLA)
 * Locks dry spoken VITS/formant waveforms onto exact chamber melody intervals.
 */

import { Q16, SAMPLE_RATE } from "./q16-dsp.js";

// Generates a clean, uninflected formant vowel buffer (simulating dry Piper VITS noise_w=0.1)
export function synthesizeDryFormantCarrier(durationSec = 2.0, baseF0 = 155, sampleRate = SAMPLE_RATE) {
  const total = (durationSec * sampleRate) | 0;
  const out = new Int32Array(total);
  const f1 = 440; // Warm dark 'oh'/'ah' chamber vowel formant 1
  const f2 = 880; // Formant 2

  for (let n = 0; n < total; n++) {
    const t = n / sampleRate;
    const glottalPhase = (t * baseF0) % 1.0;
    const pulse = Math.exp(-glottalPhase * 6.0) * Math.sin(2 * Math.PI * glottalPhase);
    const formant =
      0.65 * Math.sin(2 * Math.PI * f1 * t) * Math.exp(-glottalPhase * 4.5) +
      0.35 * Math.sin(2 * Math.PI * f2 * t) * Math.exp(-glottalPhase * 7.0);
    const env = Math.min(1.0, t * 8.0) * Math.min(1.0, (durationSec - t) * 6.0);
    out[n] = Q16.fromFloat((0.5 * pulse + 0.5 * formant) * env * 0.55);
  }
  return out;
}

/**
 * Applies TD-PSOLA pitch-contour locking & delayed chamber vibrato
 * @param {Int32Array} dryQ16 - Dry spoken/formant carrier in Q16.16
 * @param {number} sourceF0 - Estimated dry carrier F0 in Hz
 * @param {Array<{startSec: number, endSec: number, targetHz: number}>} scoreNotes
 */
export function renderPsolaChamberVocal(dryQ16, sourceF0, scoreNotes, sampleRate = SAMPLE_RATE) {
  const maxEnd = scoreNotes.reduce((m, note) => Math.max(m, note.endSec), 0);
  const outLen = Math.max(1, (maxEnd * sampleRate) | 0);
  const out = new Int32Array(outLen);

  const srcPeriod = Math.max(16, (sampleRate / sourceF0) | 0);
  const winRadius = srcPeriod;

  // Precompute symmetric Hann grain window in Q16.16
  const hann = new Int32Array(winRadius * 2 + 1);
  for (let k = -winRadius; k <= winRadius; k++) {
    const w = 0.5 * (1.0 + Math.cos((Math.PI * k) / winRadius));
    hann[k + winRadius] = Q16.fromFloat(w);
  }

  let synCursor = winRadius;
  while (synCursor < outLen - winRadius) {
    const curSec = synCursor / sampleRate;
    const note = scoreNotes.find((n) => curSec >= n.startSec && curSec < n.endSec);

    if (!note) {
      synCursor += srcPeriod;
      continue;
    }

    // Delayed vibrato (4.8 Hz) engaging gently after 350ms on sustained vowels
    const noteElapsed = curSec - note.startSec;
    const vibDepth = noteElapsed > 0.35 ? Math.min(1.0, (noteElapsed - 0.35) * 2.5) * 2.2 : 0;
    const vibratoHz = vibDepth * Math.sin(2 * Math.PI * 4.8 * noteElapsed);
    const instantF0 = note.targetHz + vibratoHz;

    const tgtPeriod = Math.max(16, (sampleRate / instantF0) | 0);

    // Map synthesis position proportionally into dry carrier source pitch mark
    const progress = (curSec - note.startSec) / Math.max(0.05, note.endSec - note.startSec);
    const rawSrcIdx = (progress * (dryQ16.length - winRadius * 2) + winRadius) | 0;
    const srcMark = ((rawSrcIdx / srcPeriod) | 0) * srcPeriod;

    // Gentle phrase breath envelope
    const fadeIn = Math.min(1.0, noteElapsed * 12.0);
    const fadeOut = Math.min(1.0, (note.endSec - curSec) * 10.0);
    const noteGainQ16 = Q16.fromFloat(fadeIn * fadeOut * 0.85);

    for (let k = -winRadius; k <= winRadius; k++) {
      const sIdx = srcMark + k;
      const dIdx = synCursor + k;
      if (sIdx >= 0 && sIdx < dryQ16.length && dIdx >= 0 && dIdx < outLen) {
        const windowed = Q16.mul(dryQ16[sIdx], hann[k + winRadius]);
        out[dIdx] = Q16.clamp((out[dIdx] + Q16.mul(windowed, noteGainQ16)) | 0, -Q16.ONE, Q16.ONE);
      }
    }

    synCursor += tgtPeriod;
  }

  return out;
}
