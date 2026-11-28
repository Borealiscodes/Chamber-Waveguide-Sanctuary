export const DEFAULT_SAMPLE_RATE = 48000;

export const Q16 = Object.freeze({
  ONE: 1 << 16,
  HALF: 1 << 15,
  fromFloat(f) { return (f * 65536) | 0; },
  toFloat(q) { return q / 65536; },
  add(a, b) { return (a + b) | 0; },
  sub(a, b) { return (a - b) | 0; },
  mul(a, b) { return Number((BigInt(a) * BigInt(b)) >> 16n) | 0; },
  div(a, b) { return b === 0 ? 0 : Number((BigInt(a) << 16n) / BigInt(b)) | 0; },
  clamp(v, min, max) { return v < min ? min : v > max ? max : v; },
});

export class Q16DelayLine {
  constructor(maxSamples) {
    this.buf = new Int32Array(maxSamples);
    this.size = maxSamples;
    this.idx = 0;
  }
  write(sampleQ16) {
    this.buf.set(Int32Array.of(sampleQ16 | 0), this.idx);
    this.idx = (this.idx + 1) % this.size;
  }
  readLinear(delayQ16) {
    const intDelay = delayQ16 >> 16;
    const fracQ16 = delayQ16 & 0xffff;
    const i0 = (this.idx - intDelay + this.size * 4) % this.size;
    const i1 = (i0 - 1 + this.size) % this.size;
    const s0 = this.buf.at(i0);
    const s1 = this.buf.at(i1);
    return (s0 + Q16.mul(s1 - s0, fracQ16)) | 0;
  }
}

export class Q16OnePole {
  constructor(coeffFloat = 0.8) {
    this.b = Q16.fromFloat(coeffFloat);
    this.oneMinusB = Q16.sub(Q16.ONE, this.b);
    this.y = 0;
  }
  process(xQ16) {
    this.y = (Q16.mul(this.oneMinusB, xQ16) + Q16.mul(this.b, this.y)) | 0;
    return this.y;
  }
}

// First-order Allpass Filter for physical string stiffness dispersion
export class Q16Allpass {
  constructor(coeffFloat = -0.18) {
    this.a = Q16.fromFloat(coeffFloat);
    this.x1 = 0;
    this.y1 = 0;
  }
  process(xQ16) {
    const y = (Q16.mul(this.a, xQ16) + this.x1 - Q16.mul(this.a, this.y1)) | 0;
    this.x1 = xQ16;
    this.y1 = y;
    return y;
  }
}

// Limit-Cycle-Free Chamberlin State-Variable Filter (Q24.8 internal integrators)
export class ChamberlinSVF {
  constructor(freqHz = 220, qFactor = 4.0, gainFloat = 1.0, sampleRate = DEFAULT_SAMPLE_RATE) {
    this.sr = sampleRate;
    this.gainQ16 = Q16.fromFloat(gainFloat);
    this.lp = 0;
    this.bp = 0;
    this.setParams(freqHz, qFactor);
  }
  setParams(freqHz, qFactor = 4.0) {
    const clampedF = Math.min(freqHz, this.sr * 0.22);
    const f = 2.0 * Math.sin((Math.PI * clampedF) / this.sr);
    this.fQ24 = (f * 16777216) | 0;
    this.qQ24 = ((1.0 / Math.max(0.6, qFactor)) * 16777216) | 0;
  }
  processBandpass(xQ16) {
    const x24 = xQ16 << 8;
    const qBp = Number((BigInt(this.qQ24) * BigInt(this.bp)) >> 24n) | 0;
    const hp = (x24 - this.lp - qBp) | 0;
    this.bp = (this.bp + (Number((BigInt(this.fQ24) * BigInt(hp)) >> 24n) | 0)) | 0;
    this.lp = (this.lp + (Number((BigInt(this.fQ24) * BigInt(this.bp)) >> 24n) | 0)) | 0;
    return Q16.mul(this.bp >> 8, this.gainQ16);
  }
}

// Rational Q16.16 Soft-Knee Limiter: y = x / (1 + alpha * |x|)
export function softLimitQ16(xQ16, alphaQ16 = 22938) {
  const absX = xQ16 < 0 ? -xQ16 : xQ16;
  const denom = (Q16.ONE + Q16.mul(alphaQ16, absX)) | 0;
  return Q16.div(xQ16, denom);
}

// Calibrated 2-Channel Stereo Hadamard FDN with 120 Hz Mud Cut & Soft Limiter
export class StereoChamberHallBus {
  constructor(sampleRate = DEFAULT_SAMPLE_RATE) {
    const scale = sampleRate / 44100;
    const tapLens = Int32Array.of(
      (1327 * scale) | 0,
      (1789 * scale) | 0,
      (2281 * scale) | 0,
      (2861 * scale) | 0
    );
    this.lines = Array.from(tapLens, (len) => new Q16DelayLine(len + 8));
    this.lensQ16 = Array.from(tapLens, (len) => len << 16);

    // Pre-reverb 120 Hz low-pass trackers (subtracted to cut bass mud in hall)
    const hpCoeff = Math.exp((-2 * Math.PI * 120) / sampleRate);
    this.mudL = new Q16OnePole(hpCoeff);
    this.mudR = new Q16OnePole(hpCoeff);

    this.damps = Array.of(
      new Q16OnePole(0.80),
      new Q16OnePole(0.83),
      new Q16OnePole(0.85),
      new Q16OnePole(0.87)
    );
    this.injGain = Q16.fromFloat(0.14);
    this.fbGain = Q16.fromFloat(0.25);

    const lp780 = Math.exp((-2 * Math.PI * 780) / sampleRate);
    this.sanctuaryL = new Q16OnePole(lp780);
    this.sanctuaryR = new Q16OnePole(lp780);
    this.sanctuaryCeilingEnabled = false;
  }

  processStereo(dryLQ16, dryRQ16) {
    // High-pass reverb send at 120 Hz so cello/piano bass stays clean in dry center
    const sendL = (dryLQ16 - this.mudL.process(dryLQ16)) | 0;
    const sendR = (dryRQ16 - this.mudR.process(dryRQ16)) | 0;

    const d0 = this.damps.at(0).process(this.lines.at(0).readLinear(this.lensQ16.at(0)));
    const d1 = this.damps.at(1).process(this.lines.at(1).readLinear(this.lensQ16.at(1)));
    const d2 = this.damps.at(2).process(this.lines.at(2).readLinear(this.lensQ16.at(2)));
    const d3 = this.damps.at(3).process(this.lines.at(3).readLinear(this.lensQ16.at(3)));

    const h0 = ((d0 + d1 + d2 + d3) >> 1) | 0;
    const h1 = ((d0 - d1 + d2 - d3) >> 1) | 0;
    const h2 = ((d0 + d1 - d2 - d3) >> 1) | 0;
    const h3 = ((d0 - d1 - d2 + d3) >> 1) | 0;

    // Single-tap orthogonal injection (prevents double energy accumulation)
    const injL = Q16.mul(sendL, this.injGain);
    const injR = Q16.mul(sendR, this.injGain);
    this.lines.at(0).write((injL + Q16.mul(h0, this.fbGain)) | 0);
    this.lines.at(1).write((injR + Q16.mul(h1, this.fbGain)) | 0);
    this.lines.at(2).write(Q16.mul(h2, this.fbGain));
    this.lines.at(3).write(Q16.mul(h3, this.fbGain));

    const wetL = ((h0 + h2) >> 2) | 0;
    const wetR = ((h1 + h3) >> 2) | 0;

    let outL = (Q16.mul(dryLQ16, Q16.fromFloat(0.76)) + Q16.mul(wetL, Q16.fromFloat(0.42))) | 0;
    let outR = (Q16.mul(dryRQ16, Q16.fromFloat(0.76)) + Q16.mul(wetR, Q16.fromFloat(0.42))) | 0;

    if (this.sanctuaryCeilingEnabled) {
      outL = this.sanctuaryL.process(outL);
      outR = this.sanctuaryR.process(outR);
    }
    return Int32Array.of(
      Q16.clamp(softLimitQ16(outL), -Q16.ONE, Q16.ONE),
      Q16.clamp(softLimitQ16(outR), -Q16.ONE, Q16.ONE)
    );
  }
}
