// 24-Bar (48.0s) Staged Contrapuntal Chamber Score in D Minor / Aeolian
// Act I (0-8s): Felt Piano | Act II (8-16s): + Cello | Act III (16-24s): + Viola Canon | Act IV (24-48s): + Derived-Lyric Vocal

export const TOTAL_DURATION_SEC = 48.0;

export function buildProgressiveChamberEvents() {
  const ev = [];
  const barLen = 2.0; // 120 BPM quarter = 0.5s, 4/4 bar = 2.0s

  // Harmonic progression per 4-bar phrase: Dm -> Am -> Bbmaj7 -> Gm
  const chords = [
    { root: 73.42, fifth: 110.0, arp: [146.83, 220.0, 261.63, 293.66, 349.23, 329.63, 261.63, 220.0] }, // Dm9
    { root: 110.0, fifth: 164.81, arp: [164.81, 220.0, 261.63, 329.63, 392.0, 329.63, 261.63, 220.0] }, // Am7
    { root: 116.54, fifth: 174.61, arp: [174.61, 233.08, 293.66, 349.23, 440.0, 349.23, 293.66, 233.08] }, // Bbmaj7
    { root: 98.0, fifth: 146.83, arp: [146.83, 196.0, 233.08, 293.66, 349.23, 293.66, 233.08, 196.0] }, // Gm7
  ];

  // Imitative viola counter-melody motifs (Act III & IV)
  const violaCanon = [
    { off: 0.0, hz: 220.0, dur: 0.9 },
    { off: 1.0, hz: 293.66, dur: 0.9 },
    { off: 2.0, hz: 329.63, dur: 0.9 },
    { off: 3.0, hz: 349.23, dur: 1.4 },
    { off: 4.5, hz: 329.63, dur: 0.9 },
    { off: 5.5, hz: 261.63, dur: 0.9 },
    { off: 6.5, hz: 293.66, dur: 1.3 },
  ];

  for (let bar = 0; bar < 24; bar++) {
    const tBar = bar * barLen;
    const ch = chords.at(bar % 4);
    const isFinalBar = bar === 23;

    // Act I-IV: Syncopated 8-eighth-note felt piano ostinato
    const steps = isFinalBar ? 4 : 8;
    for (let s = 0; s < steps; s++) {
      const vel = (s === 0 ? 0.68 : s === 3 ? 0.58 : 0.48) * (isFinalBar ? 0.75 : 1.0);
      ev.push({ sec: tBar + s * 0.25, voice: "piano", mode: "pluck", hz: ch.arp.at(s), vel });
    }

    // Act II-IV (Bar >= 4): Cello enters pizzicato (Bars 4-5), then arco sustain (Bars 6-23)
    if (bar >= 4 && bar < 6) {
      ev.push({ sec: tBar, voice: "cello", mode: "pluck", hz: ch.root, vel: 0.72 });
      ev.push({ sec: tBar + 1.0, voice: "cello", mode: "pluck", hz: ch.fifth, vel: 0.58 });
    } else if (bar >= 6) {
      ev.push({ sec: tBar, voice: "cello", mode: "bow", hz: ch.root, vel: isFinalBar ? 0.35 : 0.52 });
      if (isFinalBar) ev.push({ sec: tBar + 1.5, voice: "cello", mode: "release", hz: 0, vel: 0 });
    }

    // Act III-IV (Bar >= 8): Imitative Viola counter-melody every 4 bars
    if (bar >= 8 && (bar % 4 === 0)) {
      for (const note of violaCanon) {
        const tNote = tBar + note.off;
        if (tNote < 47.0) {
          ev.push({ sec: tNote, voice: "viola", mode: "bow", hz: note.hz, vel: bar >= 12 ? 0.36 : 0.46 });
          ev.push({ sec: Math.min(47.6, tNote + note.dur), voice: "viola", mode: "release", hz: 0, vel: 0 });
        }
      }
    }
  }

  return ev.sort((a, b) => a.sec - b.sec);
}
