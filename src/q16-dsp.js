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
    this.buf[this.idx] = sampleQ16 | 0;
    this.idx = (this.idx + 1) % this.size;
  }
  readLinear(delayQ16) {
    const intDelay = delayQ16 >> 16;
    const fracQ16 = delayQ16 & 0xffff;
    const i0 = (this.idx - intDelay + this.size * 4) % this.size;
    const i1 = (i0 - 1 + this.size) % this.size;
    const s0 = this.buf[i0];
    const s1 = this.buf[i1];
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

export class Q16BiquadBandpass {
  constructor(freqHz, qFactor = 5.0, gainFloat = 1.0, sampleRate = SAMPLE_RATE) {
    const w0 = (2 * Math.PI * freqHz) / sampleRate;
    const alpha = Math.sin(w0) / (2 * qFactor);
    const a0 = 1 + alpha;
    this.b0 = Q16.fromFloat((alpha * gainFloat) / a0);
    this.b2 = Q16.fromFloat((-alpha * gainFloat) / a0);
    this.a1 = Q16.fromFloat((-2 * Math.cos(w0)) / a0);
    this.a2 = Q16.fromFloat((1 - alpha) / a0);
    this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0;
  }
  process(xQ16) {
    const y = (
      Q16.mul(this.b0, xQ16) +
      Q16.mul(this.b2, this.x2) -
      Q16.mul(this.a1, this.y1) -
      Q16.mul(this.a2, this.y2)
    ) | 0;
    this.x2 = this.x1; this.x1 = xQ16;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export class ChamberHallBus {
  constructor(sampleRate = SAMPLE_RATE) {
    const tapLens = new Int32Array([1327, 1789, 2267, 2857]);
    this.lines = Array.from(tapLens, (len) => new Q16DelayLine(len + 8));
    this.lensQ16 = Array.from(tapLens, (len) => len << 16);
    this.damps = [new Q16OnePole(0.72), new Q16OnePole(0.75), new Q16OnePole(0.78), new Q16OnePole(0.80)];
    this.fbGain = Q16.fromFloat(0.41);
    this.sanctuaryLP = new Q16OnePole(0.89);
    this.sanctuaryCeilingEnabled = false;
  }

  process(dryQ16) {
    const d0 = this.damps.at(0).process(this.lines.at(0).readLinear(this.lensQ16.at(0)));
    const d1 = this.damps.at(1).process(this.lines.at(1).readLinear(this.lensQ16.at(1)));
    const d2 = this.damps.at(2).process(this.lines.at(2).readLinear(this.lensQ16.at(2)));
    const d3 = this.damps.at(3).process(this.lines.at(3).readLinear(this.lensQ16.at(3)));

    const h0 = ((d0 + d1 + d2 + d3) >> 1) | 0;
    const h1 = ((d0 - d1 + d2 - d3) >> 1) | 0;
    const h2 = ((d0 + d1 - d2 - d3) >> 1) | 0;
    const h3 = ((d0 - d1 - d2 + d3) >> 1) | 0;

    const inj = Q16.mul(dryQ16, Q16.fromFloat(0.35));
    this.lines.at(0).write((inj + Q16.mul(h0, this.fbGain)) | 0);
    this.lines.at(1).write((inj + Q16.mul(h1, this.fbGain)) | 0);
    this.lines.at(2).write((inj + Q16.mul(h2, this.fbGain)) | 0);
    this.lines.at(3).write((inj + Q16.mul(h3, this.fbGain)) | 0);

    const wet = ((d0 + d1 + d2 + d3) >> 2) | 0;
    let out = (Q16.mul(dryQ16, Q16.fromFloat(0.75)) + Q16.mul(wet, Q16.fromFloat(0.55))) | 0;
    if (this.sanctuaryCeilingEnabled) out = this.sanctuaryLP.process(out);
    return Q16.clamp(out, -Q16.ONE, Q16.ONE);
  }
}
