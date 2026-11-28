import { Q16, Q16DelayLine, Q16OnePole, Q16Allpass, ChamberlinSVF, DEFAULT_SAMPLE_RATE } from "./q16-dsp.js";

class FeltPianoSingleVoice {
  constructor(sampleRate = DEFAULT_SAMPLE_RATE) {
    this.sr = sampleRate;
    this.lineA = new Q16DelayLine(4096);
    this.lineB = new Q16DelayLine(4096);
    this.dispA = new Q16Allpass(-0.18); // Physical stiff-string dispersion
    this.dispB = new Q16Allpass(-0.16);
    this.feltLP = new Q16OnePole(0.88);
    this.board1 = new ChamberlinSVF(118, 2.6, 0.65, sampleRate);
    this.board2 = new ChamberlinSVF(275, 3.2, 0.48, sampleRate);
    this.delayAQ16 = Q16.fromFloat(200);
    this.delayBQ16 = Q16.fromFloat(200.4);
    this.decayQ16 = Q16.fromFloat(0.9974);
    this.activeSamples = 0;
  }

  pluck(freqHz, velocityFloat = 0.65) {
    this.delayAQ16 = Q16.fromFloat(this.sr / freqHz);
    this.delayBQ16 = Q16.fromFloat(this.sr / (freqHz * 1.0016));
    const len = Math.min(4000, Math.max(16, (this.sr / freqHz) | 0));
    const amp = Q16.fromFloat(velocityFloat * 0.65);
    for (let i = 0; i < len; i++) {
      const p = (i / len) * Math.PI;
      const pulse = Math.pow(Math.sin(p), 3);
      const valQ16 = Q16.mul(Q16.fromFloat(pulse - 0.25), amp);
      this.lineA.write(valQ16);
      this.lineB.write(valQ16);
    }
    this.activeSamples = (this.sr * 3.8) | 0;
  }

  tick() {
    if (this.activeSamples <= 0) return 0;
    this.activeSamples--;
    const a = this.dispA.process(this.lineA.readLinear(this.delayAQ16));
    const b = this.dispB.process(this.lineB.readLinear(this.delayBQ16));
    const unison = (a + b) >> 1;
    const damped = Q16.mul(this.feltLP.process(unison), this.decayQ16);
    this.lineA.write(damped);
    this.lineB.write(damped);
    const body = (this.board1.processBandpass(damped) + this.board2.processBandpass(damped)) | 0;
    return (Q16.mul(damped, Q16.fromFloat(0.58)) + Q16.mul(body, Q16.fromFloat(0.44))) | 0;
  }
}

export class PolyFeltPianoPool {
  constructor(voices = 6, sampleRate = DEFAULT_SAMPLE_RATE) {
    this.pool = Array.from({ length: voices }, () => new FeltPianoSingleVoice(sampleRate));
    // Sympathetic open-string soundboard resonators (D3 & A3)
    this.sympD3 = new ChamberlinSVF(146.83, 14.0, 0.14, sampleRate);
    this.sympA3 = new ChamberlinSVF(220.0, 14.0, 0.11, sampleRate);
    this.cursor = 0;
  }
  pluck(freqHz, velocityFloat = 0.65) {
    this.pool.at(this.cursor).pluck(freqHz, velocityFloat);
    this.cursor = (this.cursor + 1) % this.pool.length;
  }
  tick() {
    let sum = 0;
    for (let i = 0; i < this.pool.length; i++) {
      sum = (sum + this.pool.at(i).tick()) | 0;
    }
    const symp = (this.sympD3.processBandpass(sum) + this.sympA3.processBandpass(sum)) | 0;
    return Q16.clamp((sum + symp) | 0, -Q16.ONE, Q16.ONE);
  }
}

// 4-Mode Wooden Soundbox Bowed Cello & Viola with Bow-Pressure Harmonic Brightening
export class BowedStringVoice {
  constructor(isCello = true, sampleRate = DEFAULT_SAMPLE_RATE) {
    this.sr = sampleRate;
    this.line = new Q16DelayLine(4096);
    this.stringLP = new Q16OnePole(0.80);
    this.rosinLP = new Q16OnePole(0.88);

    // 4-mode wooden soundbox (Sub-octave back plate + Helmholtz cavity + main wood modes)
    if (isCello) {
      this.m0 = new ChamberlinSVF(82, 3.2, 0.55, sampleRate);  // Wood-back chest warmth
      this.m1 = new ChamberlinSVF(102, 3.6, 0.85, sampleRate); // Helmholtz A0
      this.m2 = new ChamberlinSVF(205, 4.0, 0.72, sampleRate); // Main top-plate mode
      this.m3 = new ChamberlinSVF(385, 3.4, 0.40, sampleRate); // Bridge contour
    } else {
      this.m0 = new ChamberlinSVF(175, 3.2, 0.48, sampleRate); // Viola back-plate warmth
      this.m1 = new ChamberlinSVF(218, 3.6, 0.78, sampleRate); // Helmholtz A0
      this.m2 = new ChamberlinSVF(435, 3.8, 0.65, sampleRate); // Main wood mode
      this.m3 = new ChamberlinSVF(670, 3.0, 0.34, sampleRate); // Alto bridge contour
    }

    this.baseFreqHz = isCello ? 110.0 : 293.66;
    this.bowVelQ16 = 0;
    this.bowEnvQ16 = 0;
    this.decayQ16 = Q16.fromFloat(0.9962);
    this.vibPhase = 0;
    this.vibPeriod = (sampleRate / 4.6) | 0;
    this.rng = isCello ? 0x13579bdf : 0x2468ace1;
  }

  bow(freqHz, pressureFloat = 0.48) {
    this.baseFreqHz = freqHz;
    this.bowVelQ16 = Q16.fromFloat(pressureFloat * 0.20);
  }

  release() { this.bowVelQ16 = 0; }

  pluck(freqHz, velocityFloat = 0.65) {
    this.bowVelQ16 = 0;
    this.baseFreqHz = freqHz;
    const period = this.sr / freqHz;
    const len = Math.min(4000, Math.max(16, period | 0));
    const amp = Q16.fromFloat(velocityFloat);
    for (let i = 0; i < len; i++) {
      const p = Math.sin((i / len) * Math.PI);
      this.line.write(Q16.mul(Q16.fromFloat(p * p - 0.3), amp));
    }
  }

  tick() {
    const prevEnv = this.bowEnvQ16;
    this.bowEnvQ16 = (this.bowEnvQ16 + ((this.bowVelQ16 - this.bowEnvQ16) >> 9)) | 0;
    const onsetTransient = Math.abs(this.bowEnvQ16 - prevEnv);

    this.vibPhase = (this.vibPhase + 1) % this.vibPeriod;
    const vibMod = this.bowEnvQ16 > 128 ? Math.sin((this.vibPhase / this.vibPeriod) * 2 * Math.PI) * 0.0038 : 0;
    const curDelay = Q16.fromFloat(this.sr / (this.baseFreqHz * (1 + vibMod)));

    const strVel = this.line.readLinear(curDelay);
    const dv = Q16.sub(this.bowEnvQ16, strVel);

    let friction = 0;
    if (this.bowEnvQ16 > 64) {
      const dvFloat = Q16.toFloat(dv);
      const refl = 1.0 / Math.pow(1.0 + Math.abs(dvFloat) * 4.5, 2);
      friction = Q16.fromFloat(dvFloat * refl * 0.50);

      this.rng = (1664525 * this.rng + 1013904223) >>> 0;
      const white = ((this.rng >> 16) - 32768) / 32768;
      const rosin = this.rosinLP.process(Q16.fromFloat(white * 0.06));
      friction = (friction + Q16.mul(onsetTransient << 4, rosin)) | 0;
    }

    const nextWave = Q16.clamp(Q16.mul(this.stringLP.process((strVel + friction) | 0), this.decayQ16), -Q16.ONE, Q16.ONE);
    this.line.write(nextWave);

    const bodyOut = (
      this.m0.processBandpass(nextWave) +
      this.m1.processBandpass(nextWave) +
      this.m2.processBandpass(nextWave) +
      this.m3.processBandpass(nextWave)
    ) | 0;
    return Q16.clamp((Q16.mul(nextWave, Q16.fromFloat(0.22)) + Q16.mul(bodyOut, Q16.fromFloat(0.76))) | 0, -Q16.ONE, Q16.ONE);
  }
}
