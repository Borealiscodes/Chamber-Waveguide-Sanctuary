export const SAMPLE_RATE = 44100;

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

// Limit-Cycle-Free Chamberlin State-Variable Filter (Q24.8 internal integrators)
export class ChamberlinSVF {
  constructor(freqHz = 220, qFactor = 4.0, gainFloat = 1.0, sampleRate = SAMPLE_RATE) {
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

// 2-Channel Stereo Hadamard FDN Wooden Concert Hall
export class StereoChamberHallBus {
  constructor(sampleRate = SAMPLE_RATE) {
    const tapLens = Int32Array.of(1327, 1789, 2281, 2861);
    this.lines = Array.from(tapLens, (len) => new Q16DelayLine(len + 8));
    this.lensQ16 = Array.from(tapLens, (len) => len << 16);
    this.damps = Array.of(
      new Q16OnePole(0.76),
      new Q16OnePole(0.79),
      new Q16OnePole(0.82),
      new Q16OnePole(0.84)
    );
    this.fbGain = Q16.fromFloat(0.35);
    this.sanctuaryL = new Q16OnePole(0.89);
    this.sanctuaryR = new Q16OnePole(0.89);
    this.sanctuaryCeilingEnabled = false;
  }

  processStereo(dryLQ16, dryRQ16) {
    const d0 = this.damps.at(0).process(this.lines.at(0).readLinear(this.lensQ16.at(0)));
    const d1 = this.damps.at(1).process(this.lines.at(1).readLinear(this.lensQ16.at(1)));
    const d2 = this.damps.at(2).process(this.lines.at(2).readLinear(this.lensQ16.at(2)));
    const d3 = this.damps.at(3).process(this.lines.at(3).readLinear(this.lensQ16.at(3)));

    const h0 = ((d0 + d1 + d2 + d3) >> 1) | 0;
    const h1 = ((d0 - d1 + d2 - d3) >> 1) | 0;
    const h2 = ((d0 + d1 - d2 - d3) >> 1) | 0;
    const h3 = ((d0 - d1 - d2 + d3) >> 1) | 0;

    const injL = Q16.mul(dryLQ16, Q16.fromFloat(0.32));
    const injR = Q16.mul(dryRQ16, Q16.fromFloat(0.32));
    this.lines.at(0).write((injL + Q16.mul(h0, this.fbGain)) | 0);
    this.lines.at(1).write((injR + Q16.mul(h1, this.fbGain)) | 0);
    this.lines.at(2).write((injL + Q16.mul(h2, this.fbGain)) | 0);
    this.lines.at(3).write((injR + Q16.mul(h3, this.fbGain)) | 0);

    const wetL = ((h0 + h2) >> 2) | 0;
    const wetR = ((h1 + h3) >> 2) | 0;

    let outL = (Q16.mul(dryLQ16, Q16.fromFloat(0.78)) + Q16.mul(wetL, Q16.fromFloat(0.52))) | 0;
    let outR = (Q16.mul(dryRQ16, Q16.fromFloat(0.78)) + Q16.mul(wetR, Q16.fromFloat(0.52))) | 0;

    if (this.sanctuaryCeilingEnabled) {
      outL = this.sanctuaryL.process(outL);
      outR = this.sanctuaryR.process(outR);
    }
    return Int32Array.of(
      Q16.clamp(outL, -Q16.ONE, Q16.ONE),
      Q16.clamp(outR, -Q16.ONE, Q16.ONE)
    );
  }
}
