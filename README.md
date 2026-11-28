# 🎻🎹 Chamber-Waveguide-Sanctuary

**Zero-Dependency `Q16.16` Physical-Modeling Chamber Trio & Pitch-Locked Vocal Toy Prototype**

An offline-first, full-screen acoustic sandbox synthesizing sparse, intimate chamber music modeled on Agnes Obel's 2013 live Berlin session of *"The Curse"* at Heimathafen Neukölln using `Q16.16` digital waveguides and Time-Domain Pitch-Synchronous Overlap-Add (`TD-PSOLA`) vocal conditioning.

---

## ⚠️ Author Context & Epistemic Prototype Disclaimer

* **Human Context & Constrained Creation Posture:** Created by a neurodivergent human rights defender working on constrained mobile hardware under institutional duress and systemic hurdles. Built as an honest attempt to craft quiet, accessible sensory sanctuaries on self-paced terms—functioning as an experimental toy prototype rather than a finished commercial audio engine.
* **Rapid AI-Assisted Synthesis & Approximated Failure Modes:** Portions of the architectural preprint and formal LaTeX specification (`AppendixF.tex`) were drafted rapidly using Google's Gemini as exploratory scaffolding. Trade-offs reflect theoretical DSP approximations rather than exhaustive studio perceptual benchmarks.
* **LLM Structural Limits (Softmax Simplex Collapse):** Autoregressive models remain prone to probabilistic sampling and interpolation; all equations and acoustic claims should be treated as open research scaffolding subject to human auditory verification.

---

## 🕯 Why This Specimen? (Sparse Chamber Acoustics as Honest Testbed)

Agnes Obel's live arrangement strips *"The Curse"* down to four exposed acoustic sources sharing a single wooden hall:
1. **Felt Upright Piano:** Muted hammer transients over dual-detuned `Q16.16` delay lines.
2. **Bowed & Plucked Cello (`180 Hz` chest resonance):** Stick-slip friction waveguide driving *arco* sustain and *pizzicato* ostinatos.
3. **Bowed Viola (`420 Hz` bridge resonance):** Mid-register counter-melodies harmonically coupling with the cello.
4. **Pitch-Locked Vocal Formants (`Q16.16` TD-PSOLA):** Transforms dry speech from local [`Piper VITS`](https://github.com) (`noise_w = 0.1`), locking F₀ and vowel sustain onto modal chamber intervals.

Stems feed a shared **`Q16.16` Early-Reflection Hall Bus** (RT₆₀ ≈ 1.15 s) with an optional **`<= 780 Hz` Sensory Regulation Low-Pass Ceiling**.

---

## 🎹 Interactive Controls & Accessibility (`Rasa-Darśan` Parity)

Built for full-screen legibility (`100dvh`, `>= 48px` high-contrast controls) with complete keyboard/screen-reader support:
* **Mute-by-Default Safety:** Initialized silent until explicitly awakened (`🔊 Awaken Chamber`).
* **Keyboard & Touch Phrasing:** Use keys `1`–`4` for D-minor chamber ostinatos, `Space` for felt damper/bow pressure, `V` for pitch-locked vocal phrases, `F` to toggle the `780 Hz` low-pass sanctuary ceiling, and `Enter` for full-screen view.
* **Throttled `aria-live` Narration:** Announces qualitative harmonic and timbral shifts without parameter spam.

---

## 🧭 Ecosystem Crosswalk & Formal Specification

* **Formal LaTeX Blueprint (`Appendix F`):** [`Borealiscodes/omnispherepop/Tinkering/Appendices/AppendixF.tex`](https://github.com)
* **Spoken-Word Preprint Studio:** [`Borealiscodes/NonDual-Audio-Preprint-Studio`](https://github.com)
* **Full-Screen Soft Calculus Playground:** [`Borealiscodes/NDH-Pocket-World-Kidz`](https://github.com)
* **Darkness-First Embodied Audio Sanctuary:** [`Borealiscodes/Zen-Parable-Embodied-Voice-Edition`](https://github.com)

---

## 📁 Repository Scaffolding

```text
Chamber-Waveguide-Sanctuary/
├── README.md                   # Specimen rationale, disclaimers, controls & ecosystem links
├── index.html                  # Full-screen, keyboard-accessible chamber console (100dvh)
├── style.css                   # High-contrast, low-glare twilight typography & >= 48px controls
├── src/
│   ├── q16-dsp.js              # Q16.16 fixed-point math, fractional delay lines & wood-body biquads
│   ├── chamber-trio.js         # Felt upright piano + stick-slip cello/viola + early-reflection hall bus
│   ├── psola-vocal.js          # Pure-JS Q16.16 TD-PSOLA pitch-contour locker (Piper WAV or built-in vowel)
│   └── chamber-app.js          # Rubato tick sequencer, keyboard/touch router & debounced aria-live cues
└── test/
    └── waveguide.test.mjs      # Zero-dependency node --test verifying bit-exact Q16.16 DSP parity
```

---

## 🚀 Zero-Dependency Quickstart

```bash
# 1. Run deterministic Q16.16 waveguide & TD-PSOLA tests
node --test test/waveguide.test.mjs

# 2. Launch local server (desktop, tablet, or ARM64/Termux)
python3 -m http.server 8090 --bind 127.0.0.1
```

Open **`http://127.0.0.1:8090`**, tap **`🔊 Awaken Chamber`**, and play phrases using keys `1`–`4`, `Space`, and `V`.
