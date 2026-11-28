// 24-Bar (96.0s) Meditative 60 BPM Largo Chamber Arrangement in D Minor / Aeolian
// Act I (0-16s): Felt Piano | Act II (16-32s): + Cello | Act III (32-48s): + Viola Canon | Act IV (48-96s): + Flute/Piper Aria

export const TOTAL_DURATION_SEC = 96.0;

export function buildProgressiveChamberEvents() {
  const ev = [];
  const barLen = 4.0; // 60 BPM: 1 quarter beat = 1.0s, 4/4 bar = 4.0s

  // Spacious 4-note broken chords (half-second quarter/eighth breathing pace)
  const chords = [
    { root: 73.42, fifth: 110.0, arp: [146.83, 220.0, 293.66, 329.63, 293.66, 220.0] }, // Dm9
    { root: 110.0, fifth: 164.81, arp: [164.81, 220.0, 261.63, 329.63, 261.63, 220.0] }, // Am7
    { root: 116.54, fifth: 174.61, arp: [174.61, 233.08, 293.66, 349.23, 293.66, 233.08] }, // Bbmaj7
    { root: 98.0, fifth: 146.83, arp: [146.83, 196.0, 233.08, 293.66, 233.08, 196.0] }, // Gm7
  ];

  // Unhurried imitative viola counter-melody (Act III & IV)
  const violaCanon = [
    { off: 0.0, hz: 220.0, dur: 1.8 },
    { off: 2.0, hz: 293.66, dur: 1.8 },
    { off: 4.0, hz: 329.63, dur: 1.8 },
    { off: 6.0, hz: 349.23, dur: 2.6 },
    { off: 9.0, hz: 329.63, dur: 1.8 },
    { off: 11.0, hz: 261.63, dur: 1.8 },
    { off: 13.0, hz: 293.66, dur: 2.6 },
  ];

  for (let bar = 0; bar < 24; bar++) {
    const tBar = bar * barLen;
    const ch = chords.at(bar % 4);
    const isFinalBar = bar === 23;

    // Act I-IV: Spacious 6-step arpeggio over 3 seconds, followed by 1 full second of breath/decay
    const steps = isFinalBar ? 3 : 6;
    for (let s = 0; s < steps; s++) {
      const vel = (s === 0 ? 0.64 : s === 3 ? 0.56 : 0.45) * (isFinalBar ? 0.72 : 1.0);
      ev.push({ sec: tBar + s * 0.5, voice: "piano", mode: "pluck", hz: ch.arp.at(s), vel });
    }

    // Act II-IV (Bar >= 4): Cello enters warm pizzicato (Bars 4-5), then slow arco sustain (Bars 6-23)
    if (bar >= 4 && bar < 6) {
      ev.push({ sec: tBar, voice: "cello", mode: "pluck", hz: ch.root, vel: 0.68 });
      ev.push({ sec: tBar + 2.0, voice: "cello", mode: "pluck", hz: ch.fifth, vel: 0.55 });
    } else if (bar >= 6) {
      ev.push({ sec: tBar, voice: "cello", mode: "bow", hz: ch.root, vel: isFinalBar ? 0.30 : 0.48 });
      if (isFinalBar) ev.push({ sec: tBar + 3.0, voice: "cello", mode: "release", hz: 0, vel: 0 });
    }

    // Act III-IV (Bar >= 8): Imitative Viola counter-melody every 4 bars
    if (bar >= 8 && (bar % 4 === 0)) {
      for (const note of violaCanon) {
        const tNote = tBar + note.off;
        if (tNote < 94.0) {
          ev.push({ sec: tNote, voice: "viola", mode: "bow", hz: note.hz, vel: bar >= 12 ? 0.34 : 0.42 });
          ev.push({ sec: Math.min(95.2, tNote + note.dur), voice: "viola", mode: "release", hz: 0, vel: 0 });
        }
      }
    }
  }

  return ev.sort((a, b) => a.sec - b.sec);
}
