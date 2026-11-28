# 🎻🎹 Chamber-Waveguide-Sanctuary

**Zero-Dependency `Q16.16` Physical-Modeling Chamber Trio & Pitch-Locked Vocal Toy Prototype (`v0.6.2` — Currently Non-Working in Browser)**

> **⚠️ Current Build Status (`v0.6.2` — Known Non-Working / Silent Browser Playback):**  
> This repository is an active, unpolished experimental research sandbox. While the offline Node.js DSP test suite (`node --test test/waveguide.test.mjs`) and GitHub Actions CI `.wav` renderer (`scripts/render-ci-wavs.mjs`) pass and emit 16-bit stereo PCM artifacts, **live browser playback on mobile/Android WebAudio currently fails to output audible sound** (`silent playback` across `ScriptProcessorNode` and `AudioBufferSourceNode` builds). Treat this repository strictly as an open DSP research specimen and empirical audit trail (`v0.1` \(\to\) `v0.6.2`), not a functioning audio player.

An offline-first, full-screen acoustic sandbox exploring sparse, intimate chamber synthesis modeled on Agnes Obel's 2013 live Berlin session of *"The Curse"* at Heimathafen Neukölln using `Q16.16` fixed-point digital waveguides, Schroeder series allpass diffusion, and Time-Domain Pitch-Synchronous Overlap-Add (`TD-PSOLA`) vocal conditioning.

---

## ⚠️ Author Context & Epistemic Prototype Disclaimer

* **Human Context & Constrained Creation Posture:** Created by a neurodivergent human rights defender working on constrained mobile hardware under institutional duress and systemic hurdles. Built as an honest attempt to craft quiet, accessible sensory sanctuaries on self-paced terms—functioning as an experimental toy prototype rather than a finished commercial audio engine.
* **Rapid AI-Assisted Synthesis & Approximated Failure Modes:** Portions of the architectural preprint and formal LaTeX specifications (`AppendixF.tex` – `AppendixJ.tex`) were drafted rapidly using Google's Gemini as exploratory scaffolding. Trade-offs reflect theoretical DSP approximations rather than exhaustive studio perceptual benchmarks.
* **LLM Structural Limits (Softmax Simplex Collapse):** Autoregressive models remain prone to probabilistic sampling and interpolation; all equations and acoustic claims should be treated as open research scaffolding subject to human auditory verification.

---

## 🔬 Empirical Iteration & Failure Log (`v0.1` \(\to\) `v0.6.2`)

Every iteration of this prototype is documented openly in [`Borealiscodes/omnispherepop/Tinkering`](https://github.com) as empirical evidence of the gap between textbook DSP equations and real acoustic/browser behavior:

* **`v0.1` (`Appendix F`):** Initial `22.05 kHz` mono waveguide + synthetic glottal pulse. Produced thin instrumental output and harsh upper-harmonic vocal "screaming."
* **`v0.2` (`Appendix G`):** Upgraded to `44.1 kHz` Direct-Form I biquad wooden resonators and Rosenberg glottal pulses. Eliminated screaming, but introduced low-frequency biquad limit-cycle feedback whine and a flat 3-tone vocal contour.
* **`v0.4` (`Appendix H`):** Replaced biquads with Chamberlin State-Variable Filters (SVFs), added a 6-voice polyphonic felt piano pool, and introduced a 4-act progressive arrangement. Eliminated limit-cycle whine, but caused FDN reverb energy buildup and 16-bit formant-switching artifacts.
* **`v0.5` (`Appendix I`):** Added a `120 Hz` pre-reverb mud cut, soft-knee limiter, and wordless `"oo/mm"` *vocalise* glides. Exposed un-diffused FDN pulsing, rushed `120 BPM` pacing, and slow low-formant pitch swoops.
* **`v0.6` – `v0.6.2` (`Appendix J`):** Added 2-stage Schroeder series allpass diffusers, slowed pacing to `60 BPM` *Largo*, added CI female `Piper VITS` (`en_GB-alba-medium`) synthesis, and refactored browser playback toward pre-rendered `AudioBufferSourceNode` + auto-`.wav` discovery. **Current blocker:** browser playback remains completely silent on target mobile hardware.

---

## 🕯 Why This Specimen? (Sparse Chamber Acoustics as Honest Testbed)

Agnes Obel's live arrangement strips *"The Curse"* down to four exposed acoustic sources sharing a single wooden hall:
1. **6-Voice Polyphonic Felt Upright Piano:** Muted hammer transients over dual-detuned `Q16.16` delay lines with first-order allpass string dispersion and sympathetic `D3/A3` soundboard resonance.
2. **Bowed & Plucked Cello (`82–385 Hz` 4-mode SVF soundbox):** Stick-slip friction waveguide driving *pizzicato* and *arco* ground lines.
3. **Bowed Viola (`175–670 Hz` 4-mode SVF soundbox):** Imitative counter-melodies phased against the piano and cello.
4. **Pitch-Locked Vocal / Alto-Flute Solo (`Q16.16` TD-PSOLA):** Pitch-locks dry speech from local [`Piper VITS`](https://github.com) (`en_GB-alba-medium`, `noise_w = 0.1`) or falls back offline to a stepped breath-flute overtone voice.

Stems feed a **`Q16.16` Stereo Schroeder-Allpass + Hadamard FDN Hall Bus** with an optional **`<= 780 Hz` Sensory Regulation Low-Pass Ceiling**.

---

## 🎹 Interactive Controls & Accessibility (`Rasa-Darśan` Parity)

Built for full-screen legibility (`100dvh`, `>= 52px` high-contrast controls) with complete keyboard/screen-reader support:
* **Mute-by-Default Safety:** Initialized silent until explicitly triggered (`▶ Play 60 BPM Largo`).
* **Movement Seek & Controls:** Jump across `Act I (0s)` through `Act IV (48s)`, toggle the `<= 780 Hz` low-pass ceiling (`F`), load an external `.wav` file, or toggle full-screen (`Enter`).
* **Throttled `aria-live` Narration:** Announces structural movement transitions without rapid parameter spam.

---

## 🧭 Ecosystem Crosswalk & Formal Specifications

* **Formal LaTeX Blueprints (`Appendix F` – `Appendix J`):** [`Borealiscodes/omnispherepop/Tinkering`](https://github.com)
* **Spoken-Word Preprint Studio:** [`Borealiscodes/NonDual-Audio-Preprint-Studio`](https://github.com)
* **Full-Screen Soft Calculus Playground:** [`Borealiscodes/NDH-Pocket-World-Kidz`](https://github.com)
* **Darkness-First Embodied Audio Sanctuary:** [`Borealiscodes/Zen-Parable-Embodied-Voice-Edition`](https://github.com)

---

## 📁 Repository Scaffolding

```text
Chamber-Waveguide-Sanctuary/
├── .github/workflows/
│   └── ci-render-wav.yml       # Automated CI test & female Piper VITS + Largo WAV render
├── README.md                   # Specimen rationale, current non-working status & failure log
├── index.html                  # Full-screen, keyboard-accessible chamber console (100dvh)
├── scripts/
│   └── render-ci-wavs.mjs      # Offline Node.js 16-bit stereo PCM .wav renderer
├── src/
│   ├── q16-dsp.js              # Q16.16 fixed-point math, SVFs, Schroeder allpass & stereo FDN
│   ├── chamber-trio.js         # 6-voice polyphonic felt piano + 4-mode SVF cello & viola
│   ├── chamber-score.js        # 24-bar (96s) 60 BPM Largo 4-act progressive event scheduler
│   └── psola-vocal.js          # Pure-JS Q16.16 TD-PSOLA pitch locker & stepped flute fallback
└── test/
    └── waveguide.test.mjs      # Zero-dependency node --test verifying bit-exact Q16.16 DSP parity
```

---

## 🚀 Offline DSP Verification & Local Server Quickstart

```bash
# 1. Run deterministic Q16.16 waveguide & allpass unit tests (passing)
node --test test/waveguide.test.mjs

# 2. Render 96s 16-bit stereo PCM WAV offline (passing)
node scripts/render-ci-wavs.mjs

# 3. Launch local server (note: live browser audio currently silent on mobile)
python3 -m http.server 8090 --bind 127.0.0.1
```
