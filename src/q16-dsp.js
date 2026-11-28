/**
 * src/q16-dsp.js
 * Deterministic Q16.16 Fixed-Point DSP Primitives & Early-Reflection Hall Bus
 * Zero external dependencies — Browser & Node.js ESM Ready.
 */

export const SAMPLE_RATE = 22050;

export const Q16 = Object.freeze({
  ONE: 1 << 16,
  HALF: 1 << 15,
  fromFloat(f) {
    return (f * 65536) | 0;
  },
  toFloat(q) {
    return q / 65536;
  },
  add(a, b) {
    return (a + b) | 0;
  },
  sub(a, b) {
    return (a - b) | 0;
  },
  mul(a, b) {
    return Number((BigInt(a) * BigInt(b)) >> 16n) | 0;
  },
  div(a, b) {
    if (b === 0) return 0;
    return Number((BigInt(a) << 16n) / BigInt(b)) | 0;
  },
  clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  },
});

// Fractional-capable circular delay line in Q16.16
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

// One-pole low-pass filter: y[n] = (1 - b)*x[n] + b*y[n-1]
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

// Intimate Wooden Concert Hall Early-Reflection & Comb Bus (Heimathafen topology)
export class ChamberHallBus {
  constructor(sampleRate = SAMPLE_RATE) {
    this.sr = sampleRate;
    // Prime-spaced tap delays (~18ms to 67ms)
    this.taps = [
      { delay: new Q16DelayLine(2048), lenQ16: Q16.fromFloat(0.018 * sampleRate), gainQ16: Q16.fromFloat(0.28) },
      { delay: new Q16DelayLine(2048), lenQ16: Q16.fromFloat(0.029 * sampleRate), gainQ16: Q16.fromFloat(0.22) },
      { delay: new Q16DelayLine(2048), lenQ16: Q16.fromFloat(0.043 * sampleRate), gainQ16: Q16.fromFloat(0.18) },
      { delay: new Q16DelayLine(2048), lenQ16: Q16.fromFloat(0.067 * sampleRate), gainQ16: Q16.fromFloat(0.14) },
    ];
    this.damp = new Q16OnePole(0.65);
    this.sanctuaryLP = new Q16OnePole(0.84); // Optional <= 780 Hz sensory regulation ceiling
    this.sanctuaryCeilingEnabled = false;
  }

  process(dryQ16) {
    let wet = 0;
    for (let i = 0; i < this.taps.length; i++) {
      const t = this.taps[i];
      const delayed = t.delay.readLinear(t.lenQ16);
      wet = (wet + Q16.mul(delayed, t.gainQ16)) | 0;
      const fb = (dryQ16 + Q16.mul(this.damp.process(delayed), Q16.fromFloat(0.42))) | 0;
      t.delay.write(fb);
    }
    let out = (Q16.mul(dryQ16, Q16.fromFloat(0.78)) + wet) | 0;
    if (this.sanctuaryCeilingEnabled) {
      out = this.sanctuaryLP.process(out);
    }
    return Q16.clamp(out, -Q16.ONE, Q16.ONE);
  }
}
