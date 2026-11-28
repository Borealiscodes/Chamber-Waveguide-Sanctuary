/**
 * src/chamber-trio.js
 * Deterministic Q16.16 Chamber Trio: Felt Upright Piano, Bowed/Plucked Cello & Viola
 */

import { Q16, Q16DelayLine, Q16OnePole, SAMPLE_RATE } from "./q16-dsp.js";

// Dual-detuned Karplus-Strong Felt Upright Piano
export class FeltPianoVoice {
  constructor(sampleRate = SAMPLE_RATE) {
    this.sr = sampleRate;
    this.lineA = new Q16DelayLine(2048);
    this.lineB = new Q16DelayLine(2048);
    this.feltLP = new Q16OnePole(0.82); // Soft hammer-felt warmth
    this.delayAQ16 = Q16.fromFloat(100);
    this.delayBQ16 = Q16.fromFloat(100.3);
    this.decayQ16 = Q16.fromFloat(0.994);
    this.activeSamples = 0;
  }

  pluck(freqHz, velocityFloat = 0.7) {
    const period = this.sr / freqHz;
    this.delayAQ16 = Q16.fromFloat(period);
    this.delayBQ16 = Q16.fromFloat(this.sr / (freqHz + 0.35));
    const len = Math.min(2000, Math.max(8, period | 0));
    const amp = Q16.fromFloat(velocityFloat);

    // Cosine-squared soft hammer excitation (no harsh white-noise click)
    for (let i = 0; i < len; i++) {
      const phase = (i / len) * Math.PI;
      const pulse = Math.sin(phase) * Math.sin(phase);
      const valQ16 = Q16.mul(Q16.fromFloat(pulse - 0.35), amp);
      this.lineA.write(valQ16);
      this.lineB.write(valQ16);
    }
    this.activeSamples = this.sr * 3;
  }

  tick() {
    if (this.activeSamples <= 0) return 0;
    this.activeSamples--;

    const a = this.lineA.readLinear(this.delayAQ16);
    const b = this.lineB.readLinear(this.delayBQ16);
    const mixed = (a + b) >> 1;
    const filtered = Q16.mul(this.feltLP.process(mixed), this.decayQ16);

    this.lineA.write(filtered);
    this.lineB.write(filtered);
    return filtered;
  }
}

// Stick-Slip Bowed & Pizzicato Waveguide (Cello / Viola)
export class BowedStringVoice {
  constructor(bodyFreqHz = 180, sampleRate = SAMPLE_RATE) {
    this.sr = sampleRate;
    this.line = new Q16DelayLine(2048);
    this.stringLP = new Q16OnePole(0.68);
    this.bodyLP = new Q16OnePole(bodyFreqHz < 250 ? 0.86 : 0.74);
    this.delayQ16 = Q16.fromFloat(sampleRate / 146.83); // D3 default
    this.bowVelQ16 = 0;
    this.bowEnvQ16 = 0;
    this.decayQ16 = Q16.fromFloat(0.992);
  }

  bow(freqHz, pressureFloat = 0.45) {
    this.delayQ16 = Q16.fromFloat(this.sr / freqHz);
    this.bowVelQ16 = Q16.fromFloat(pressureFloat * 0.25);
  }

  release() {
    this.bowVelQ16 = 0;
  }

  pluck(freqHz, velocityFloat = 0.65) {
    this.bowVelQ16 = 0;
    const period = this.sr / freqHz;
    this.delayQ16 = Q16.fromFloat(period);
    const len = Math.min(2000, Math.max(8, period | 0));
    const amp = Q16.fromFloat(velocityFloat);
    for (let i = 0; i < len; i++) {
      const tri = 1.0 - Math.abs((2 * i) / len - 1.0);
      this.line.write(Q16.mul(Q16.fromFloat(tri - 0.5), amp));
    }
  }

  tick() {
    // Smooth bow pressure envelope
    const diff = this.bowVelQ16 - this.bowEnvQ16;
    this.bowEnvQ16 = (this.bowEnvQ16 + (diff >> 7)) | 0;

    const strVel = this.line.readLinear(this.delayQ16);
    const relVel = Q16.sub(this.bowEnvQ16, strVel);

    // Piecewise-nonlinear stick-slip friction approximation
    let friction = 0;
    if (this.bowEnvQ16 > 64) {
      const clamped = Q16.clamp(relVel, -Q16.HALF, Q16.HALF);
      friction = Q16.mul(clamped, Q16.fromFloat(0.38));
    }

    const nextWave = Q16.mul(this.stringLP.process((strVel + friction) | 0), this.decayQ16);
    this.line.write(Q16.clamp(nextWave, -Q16.ONE, Q16.ONE));

    return this.bodyLP.process(nextWave);
  }
}
