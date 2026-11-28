import { Q16, Q16DelayLine, Q16OnePole, Q16BiquadBandpass, SAMPLE_RATE } from "./q16-dsp.js";

export class FeltPianoVoice {
  constructor(sampleRate = SAMPLE_RATE) {
    this.sr = sampleRate;
    this.lineA = new Q16DelayLine(4096);
    this.lineB = new Q16DelayLine(4096);
    this.lineC = new Q16DelayLine(4096);
    this.feltLP = new Q16OnePole(0.86);
    this.boardBody1 = new Q16BiquadBandpass(115, 3.2, 0.9, sampleRate);
    this.boardBody2 = new Q16BiquadBandpass(280, 4.0, 0.65, sampleRate);
    this.delayAQ16 = Q16.fromFloat(200);
    this.delayBQ16 = Q16.fromFloat(200.4);
    this.delayCQ16 = Q16.fromFloat(199.6);
    this.decayQ16 = Q16.fromFloat(0.9965);
    this.activeSamples = 0;
  }

  pluck(freqHz, velocityFloat = 0.7) {
    this.delayAQ16 = Q16.fromFloat(this.sr / freqHz);
    this.delayBQ16 = Q16.fromFloat(this.sr / (freqHz * 1.0018));
    this.delayCQ16 = Q16.fromFloat(this.sr / (freqHz * 0.9982));
    const len = Math.min(4000, Math.max(16, (this.sr / freqHz) | 0));
    const amp = Q16.fromFloat(velocityFloat * 0.85);

    for (let i = 0; i < len; i++) {
      const p = (i / len) * Math.PI;
      const pulse = Math.pow(Math.sin(p), 3);
      const valQ16 = Q16.mul(Q16.fromFloat(pulse - 0.25), amp);
      this.lineA.write(valQ16);
      this.lineB.write(valQ16);
      this.lineC.write(valQ16);
    }
    this.activeSamples = this.sr * 4;
  }

  tick() {
    if (this.activeSamples <= 0) return 0;
    this.activeSamples--;

    const a = this.lineA.readLinear(this.delayAQ16);
    const b = this.lineB.readLinear(this.delayBQ16);
    const c = this.lineC.readLinear(this.delayCQ16);
    const unison = ((a + b + c) / 3) | 0;
    const damped = Q16.mul(this.feltLP.process(unison), this.decayQ16);

    this.lineA.write(damped);
    this.lineB.write(damped);
    this.lineC.write(damped);

    const body = (this.boardBody1.process(damped) + this.boardBody2.process(damped)) | 0;
    return (Q16.mul(damped, Q16.fromFloat(0.65)) + Q16.mul(body, Q16.fromFloat(0.55))) | 0;
  }
}

export class BowedStringVoice {
  constructor(isCello = true, sampleRate = SAMPLE_RATE) {
    this.sr = sampleRate;
    this.line = new Q16DelayLine(4096);
    this.stringLP = new Q16OnePole(0.76);

    if (isCello) {
      this.m1 = new Q16BiquadBandpass(102, 4.5, 1.15, sampleRate);
      this.m2 = new Q16BiquadBandpass(205, 5.2, 0.95, sampleRate);
      this.m3 = new Q16BiquadBandpass(390, 4.0, 0.55, sampleRate);
    } else {
      this.m1 = new Q16BiquadBandpass(218, 4.5, 1.05, sampleRate);
      this.m2 = new Q16BiquadBandpass(435, 5.0, 0.85, sampleRate);
      this.m3 = new Q16BiquadBandpass(680, 3.8, 0.45, sampleRate);
    }

    this.baseFreqHz = isCello ? 110.0 : 293.66;
    this.delayQ16 = Q16.fromFloat(sampleRate / this.baseFreqHz);
    this.bowVelQ16 = 0;
    this.bowEnvQ16 = 0;
    this.decayQ16 = Q16.fromFloat(0.995);
    this.vibPhase = 0;
    this.rng = 0x13579bdf;
  }

  bow(freqHz, pressureFloat = 0.5) {
    this.baseFreqHz = freqHz;
    this.delayQ16 = Q16.fromFloat(this.sr / freqHz);
    this.bowVelQ16 = Q16.fromFloat(pressureFloat * 0.22);
  }

  release() { this.bowVelQ16 = 0; }

  pluck(freqHz, velocityFloat = 0.7) {
    this.bowVelQ16 = 0;
    this.baseFreqHz = freqHz;
    const period = this.sr / freqHz;
    this.delayQ16 = Q16.fromFloat(period);
    const len = Math.min(4000, Math.max(16, period | 0));
    const amp = Q16.fromFloat(velocityFloat);
    for (let i = 0; i < len; i++) {
      const p = Math.sin((i / len) * Math.PI);
      this.line.write(Q16.mul(Q16.fromFloat(p * p - 0.3), amp));
    }
  }

  tick() {
    this.bowEnvQ16 = (this.bowEnvQ16 + ((this.bowVelQ16 - this.bowEnvQ16) >> 9)) | 0;

    this.vibPhase = (this.vibPhase + 1) % 9600;
    const vibMod = this.bowEnvQ16 > 128 ? Math.sin((this.vibPhase / 9600) * 2 * Math.PI) * 0.0045 : 0;
    const curDelay = Q16.fromFloat(this.sr / (this.baseFreqHz * (1 + vibMod)));

    const strVel = this.line.readLinear(curDelay);
    const dv = Q16.sub(this.bowEnvQ16, strVel);

    let friction = 0;
    if (this.bowEnvQ16 > 64) {
      const dvFloat = Q16.toFloat(dv);
      const refl = 1.0 / Math.pow(1.0 + Math.abs(dvFloat) * 4.5, 2);
      friction = Q16.fromFloat(dvFloat * refl * 0.55);

      this.rng = (1664525 * this.rng + 1013904223) >>> 0;
      const noise = ((this.rng >> 16) - 32768) / 32768;
      friction = (friction + Q16.mul(this.bowEnvQ16, Q16.fromFloat(noise * 0.04))) | 0;
    }

    const nextWave = Q16.clamp(Q16.mul(this.stringLP.process((strVel + friction) | 0), this.decayQ16), -Q16.ONE, Q16.ONE);
    this.line.write(nextWave);

    const bodyOut = (this.m1.process(nextWave) + this.m2.process(nextWave) + this.m3.process(nextWave)) | 0;
    return Q16.clamp((Q16.mul(nextWave, Q16.fromFloat(0.25)) + Q16.mul(bodyOut, Q16.fromFloat(0.85))) | 0, -Q16.ONE, Q16.ONE);
  }
}
