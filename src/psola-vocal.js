import { Q16, Q16BiquadBandpass, Q16OnePole, SAMPLE_RATE } from "./q16-dsp.js";

export function synthesizeDryFormantCarrier(durationSec = 2.6, baseF0 = 165, sampleRate = SAMPLE_RATE) {
  const total = (durationSec * sampleRate) | 0;
  const out = new Int32Array(total);

  const f1 = new Q16BiquadBandpass(360, 4.5, 1.35, sampleRate);
  const f2 = new Q16BiquadBandpass(740, 5.5, 0.75, sampleRate);
  const f3 = new Q16BiquadBandpass(2450, 7.0, 0.18, sampleRate);
  const glottalTilt = new Q16OnePole(0.82);
  const breathLP = new Q16OnePole(0.75);

  let rng = 0x98765432;
  const openQuota = 0.62;
  const closeQuota = 0.24;

  for (let n = 0; n < total; n++) {
    const t = n / sampleRate;
    const phase = (t * baseF0) % 1.0;

    let g = 0;
    if (phase < openQuota) {
      g = 0.5 * (1.0 - Math.cos((Math.PI * phase) / openQuota));
    } else if (phase < openQuota + closeQuota) {
      g = Math.cos((Math.PI * (phase - openQuota)) / (2.0 * closeQuota));
    }

    rng = (1664525 * rng + 1013904223) >>> 0;
    const white = ((rng >> 16) - 32768) / 32768;
    const breathQ16 = breathLP.process(Q16.fromFloat(white * 0.045));

    const glottalQ16 = (glottalTilt.process(Q16.fromFloat((g - 0.35) * 0.75)) + breathQ16) | 0;
    const tractQ16 = (f1.process(glottalQ16) + f2.process(glottalQ16) + f3.process(glottalQ16)) | 0;

    const env = Math.min(1.0, t * 4.5) * Math.min(1.0, (durationSec - t) * 4.0);
    out[n] = Q16.clamp(Q16.mul(tractQ16, Q16.fromFloat(env * 0.9)), -Q16.ONE, Q16.ONE);
  }
  return out;
}

export function renderPsolaChamberVocal(dryQ16, sourceF0, scoreNotes, sampleRate = SAMPLE_RATE) {
  const maxEnd = scoreNotes.reduce((m, note) => Math.max(m, note.endSec), 0);
  const outLen = Math.max(1, (maxEnd * sampleRate) | 0);
  const out = new Int32Array(outLen);
  const srcPeriod = Math.max(32, (sampleRate / sourceF0) | 0);

  let synCursor = srcPeriod;
  while (synCursor < outLen - srcPeriod * 2) {
    const curSec = synCursor / sampleRate;
    const note = scoreNotes.find((n) => curSec >= n.startSec && curSec < n.endSec);

    if (!note) {
      synCursor += srcPeriod;
      continue;
    }

    const noteElapsed = curSec - note.startSec;
    const vibDepth = noteElapsed > 0.35 ? Math.min(1.0, (noteElapsed - 0.35) * 2.2) * 1.8 : 0;
    const instantF0 = note.targetHz + vibDepth * Math.sin(2 * Math.PI * 4.6 * noteElapsed);
    const tgtPeriod = Math.max(32, (sampleRate / instantF0) | 0);

    const winRadius = Math.min(srcPeriod, tgtPeriod);
    const normScale = tgtPeriod / winRadius;

    const progress = (curSec - note.startSec) / Math.max(0.05, note.endSec - note.startSec);
    const rawSrcIdx = (progress * (dryQ16.length - winRadius * 3) + winRadius) | 0;
    const srcMark = ((rawSrcIdx / srcPeriod) | 0) * srcPeriod;

    const fadeIn = Math.min(1.0, noteElapsed * 7.0);
    const fadeOut = Math.min(1.0, (note.endSec - curSec) * 6.0);
    const gainQ16 = Q16.fromFloat(fadeIn * fadeOut * normScale * 0.85);

    for (let k = -winRadius; k <= winRadius; k++) {
      const sIdx = srcMark + k;
      const dIdx = synCursor + k;
      if (sIdx >= 0 && sIdx < dryQ16.length && dIdx >= 0 && dIdx < outLen) {
        const w = 0.5 * (1.0 + Math.cos((Math.PI * k) / winRadius));
        const grain = Q16.mul(dryQ16[sIdx], Q16.fromFloat(w));
        out[dIdx] = Q16.clamp((out[dIdx] + Q16.mul(grain, gainQ16)) | 0, -Q16.ONE, Q16.ONE);
      }
    }
    synCursor += tgtPeriod;
  }
  return out;
}
