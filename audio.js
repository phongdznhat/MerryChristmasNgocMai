(() => {
  "use strict";

  // Dual music engine:
  // - Track "xmas": We Wish You a Merry Christmas (music-box + soft piano chords)
  // - Track "lawrence": Merry Christmas Mr. Lawrence (expressive felt piano)
  // Uses Web Audio API synthesis so it works 100% offline with zero broken links.
  // Optional MP3 files can also be configured in config.js (musicUrl / maiMusicUrl).

  const NOTE_HZ = {
    C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, Bb2: 116.54, B2: 123.47,
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, Fs3: 185.00, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, A4: 440.00, Bb4: 466.16, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, Bb5: 932.33, B5: 987.77,
    C6: 1046.50, D6: 1174.66, E6: 1318.51, F6: 1396.91, G6: 1567.98
  };

  // --- Track 1: We Wish You a Merry Christmas (G major, 3/4 waltz) ---
  // Format: [beatOffset, note, durationBeats, velocity, voice("bell"|"piano")]
  const XMAS_BPM = 138;
  const XMAS_LOOP_BEATS = 48;
  const XMAS_SCORE = [
    // Phrase 1: We wish you a Merry Christmas
    [0, "D4", 1.0, 0.72, "bell"],
    [1, "G4", 1.0, 0.85, "bell"], [1, "G2", 3.0, 0.35, "piano"], [1, "B3", 2.0, 0.25, "piano"],
    [2, "G4", 0.5, 0.75, "bell"], [2.5, "A4", 0.5, 0.72, "bell"], [3, "G4", 0.5, 0.72, "bell"], [3.5, "Fs4", 0.5, 0.72, "bell"],
    [4, "E4", 1.0, 0.82, "bell"], [4, "C3", 3.0, 0.35, "piano"], [4, "G3", 2.0, 0.25, "piano"],
    [5, "E4", 1.0, 0.78, "bell"],
    [6, "E4", 1.0, 0.76, "bell"],

    // Phrase 2: We wish you a Merry Christmas
    [7, "A4", 1.0, 0.85, "bell"], [7, "A2", 3.0, 0.35, "piano"], [7, "E3", 2.0, 0.25, "piano"],
    [8, "A4", 0.5, 0.75, "bell"], [8.5, "B4", 0.5, 0.72, "bell"], [9, "A4", 0.5, 0.72, "bell"], [9.5, "G4", 0.5, 0.72, "bell"],
    [10, "Fs4", 1.0, 0.82, "bell"], [10, "D3", 3.0, 0.35, "piano"], [10, "A3", 2.0, 0.25, "piano"],
    [11, "D4", 1.0, 0.78, "bell"],
    [12, "D4", 1.0, 0.76, "bell"],

    // Phrase 3: We wish you a Merry Christmas
    [13, "B4", 1.0, 0.88, "bell"], [13, "G2", 3.0, 0.35, "piano"], [13, "D3", 2.0, 0.25, "piano"],
    [14, "B4", 0.5, 0.76, "bell"], [14.5, "C5", 0.5, 0.74, "bell"], [15, "B4", 0.5, 0.74, "bell"], [15.5, "A4", 0.5, 0.74, "bell"],
    [16, "G4", 1.0, 0.84, "bell"], [16, "E3", 3.0, 0.34, "piano"], [16, "B3", 2.0, 0.24, "piano"],
    [17, "E4", 1.0, 0.78, "bell"],
    [18, "D4", 0.5, 0.72, "bell"], [18.5, "D4", 0.5, 0.72, "bell"],

    // Phrase 4: And a Happy New Year!
    [19, "E4", 1.0, 0.82, "bell"], [19, "C3", 3.0, 0.35, "piano"], [19, "G3", 2.0, 0.25, "piano"],
    [20, "A4", 1.0, 0.84, "bell"], [20, "D3", 2.0, 0.34, "piano"],
    [21, "Fs4", 1.0, 0.86, "bell"],
    [22, "G4", 2.0, 0.9, "bell"], [22, "G2", 3.0, 0.38, "piano"], [22, "D3", 2.5, 0.26, "piano"], [22, "B3", 2.5, 0.25, "piano"],

    // Phrase 5: Good tidings we bring...
    [24, "D4", 1.0, 0.72, "bell"],
    [25, "G4", 1.0, 0.84, "bell"], [25, "G2", 3.0, 0.34, "piano"], [25, "B3", 2.5, 0.24, "piano"],
    [26, "G4", 1.0, 0.78, "bell"],
    [27, "G4", 1.0, 0.76, "bell"],
    [28, "Fs4", 2.0, 0.82, "bell"], [28, "D3", 3.0, 0.34, "piano"], [28, "A3", 2.5, 0.24, "piano"],
    [30, "Fs4", 1.0, 0.78, "bell"],
    [31, "G4", 1.0, 0.82, "bell"], [31, "E3", 3.0, 0.34, "piano"], [31, "B3", 2.5, 0.24, "piano"],
    [32, "Fs4", 1.0, 0.76, "bell"],
    [33, "E4", 1.0, 0.76, "bell"],
    [34, "D4", 2.0, 0.84, "bell"], [34, "B2", 3.0, 0.32, "piano"], [34, "Fs3", 2.5, 0.22, "piano"],

    // Phrase 6: We wish you a Merry Christmas and a Happy New Year!
    [36, "A4", 1.0, 0.84, "bell"], [36, "A2", 3.0, 0.34, "piano"],
    [37, "B4", 1.0, 0.86, "bell"], [37, "G2", 3.0, 0.34, "piano"],
    [38, "A4", 1.0, 0.8, "bell"],
    [39, "G4", 1.0, 0.8, "bell"],
    [40, "D5", 1.0, 0.9, "bell"], [40, "D3", 3.0, 0.36, "piano"], [40, "A3", 2.5, 0.24, "piano"],
    [41, "D4", 1.0, 0.75, "bell"],
    [42, "D4", 0.5, 0.72, "bell"], [42.5, "D4", 0.5, 0.72, "bell"],
    [43, "E4", 1.0, 0.82, "bell"], [43, "C3", 2.0, 0.34, "piano"],
    [44, "A4", 1.0, 0.86, "bell"], [44, "D3", 2.0, 0.34, "piano"],
    [45, "Fs4", 1.0, 0.88, "bell"],
    [46, "G4", 2.0, 0.92, "bell"], [46, "G2", 2.2, 0.38, "piano"], [46, "D3", 2.2, 0.26, "piano"], [46, "G3", 2.2, 0.26, "piano"], [46, "B3", 2.2, 0.24, "piano"]
  ];

  // --- Track 2: Merry Christmas Mr. Lawrence (Expressive Felt Piano) ---
  // Iconic emotional pentatonic motif in F major / D minor (Ryuichi Sakamoto inspired)
  const LAWRENCE_BPM = 94;
  const LAWRENCE_LOOP_BEATS = 32;
  const LAWRENCE_SCORE = [
    // Bar 1 (BbMaj7 feel)
    [0.0, "Bb2", 4.0, 0.42, "felt"], [0.0, "F3", 3.8, 0.26, "felt"], [0.5, "A3", 3.2, 0.22, "felt"],
    [0.0, "G5", 0.5, 0.72, "felt"], [0.5, "F5", 0.5, 0.68, "felt"], [1.0, "D5", 0.5, 0.66, "felt"], [1.5, "C5", 0.5, 0.64, "felt"],
    [2.0, "G5", 0.5, 0.74, "felt"], [2.5, "F5", 0.5, 0.70, "felt"], [3.0, "D5", 0.5, 0.66, "felt"], [3.5, "C5", 0.5, 0.64, "felt"],

    // Bar 2 (C6 / Am7 feel)
    [4.0, "C3", 4.0, 0.42, "felt"], [4.0, "G3", 3.8, 0.26, "felt"], [4.5, "A3", 3.2, 0.22, "felt"],
    [4.0, "G5", 0.5, 0.74, "felt"], [4.5, "A5", 0.5, 0.78, "felt"], [5.0, "C6", 0.5, 0.80, "felt"], [5.5, "A5", 0.5, 0.74, "felt"],
    [6.0, "G5", 1.0, 0.72, "felt"], [7.0, "F5", 1.0, 0.68, "felt"],

    // Bar 3 (Dm9)
    [8.0, "D2", 4.0, 0.44, "felt"], [8.0, "A2", 3.8, 0.3, "felt"], [8.5, "E3", 3.2, 0.24, "felt"], [9.0, "F3", 2.8, 0.22, "felt"],
    [8.0, "G5", 0.5, 0.76, "felt"], [8.5, "F5", 0.5, 0.72, "felt"], [9.0, "D5", 0.5, 0.68, "felt"], [9.5, "C5", 0.5, 0.64, "felt"],
    [10.0, "G5", 0.5, 0.78, "felt"], [10.5, "F5", 0.5, 0.72, "felt"], [11.0, "D5", 1.0, 0.68, "felt"],

    // Bar 4 (Am7 / C)
    [12.0, "A2", 4.0, 0.42, "felt"], [12.0, "E3", 3.8, 0.26, "felt"], [12.5, "G3", 3.2, 0.24, "felt"],
    [12.0, "C5", 0.5, 0.68, "felt"], [12.5, "D5", 0.5, 0.72, "felt"], [13.0, "F5", 1.0, 0.78, "felt"],
    [14.0, "G5", 1.0, 0.74, "felt"], [15.0, "A5", 1.0, 0.76, "felt"],

    // Bar 5 (Soaring emotional high phrase — BbMaj7)
    [16.0, "Bb2", 4.0, 0.46, "felt"], [16.0, "F3", 3.8, 0.3, "felt"], [16.5, "A3", 3.2, 0.25, "felt"], [17.0, "D4", 2.8, 0.24, "felt"],
    [16.0, "C6", 1.5, 0.86, "felt"], [17.5, "Bb5", 0.5, 0.76, "felt"], [18.0, "A5", 1.0, 0.80, "felt"], [19.0, "G5", 1.0, 0.74, "felt"],

    // Bar 6 (C7sus4 -> C)
    [20.0, "C3", 4.0, 0.45, "felt"], [20.0, "G3", 3.8, 0.28, "felt"], [20.5, "C4", 3.2, 0.24, "felt"],
    [20.0, "F5", 1.0, 0.78, "felt"], [21.0, "G5", 0.5, 0.76, "felt"], [21.5, "A5", 0.5, 0.80, "felt"],
    [22.0, "G5", 1.0, 0.74, "felt"], [23.0, "D5", 1.0, 0.70, "felt"],

    // Bar 7 (Dm9 emotional swell)
    [24.0, "D2", 4.0, 0.48, "felt"], [24.0, "A2", 3.8, 0.32, "felt"], [24.5, "F3", 3.2, 0.26, "felt"], [25.0, "A3", 2.8, 0.22, "felt"],
    [24.0, "G5", 0.75, 0.82, "felt"], [24.75, "F5", 0.75, 0.76, "felt"], [25.5, "D5", 0.5, 0.72, "felt"],
    [26.0, "C5", 1.0, 0.70, "felt"], [27.0, "D5", 1.0, 0.74, "felt"],

    // Bar 8 (Gentle resolving cadence — Fmaj7)
    [28.0, "F2", 4.0, 0.46, "felt"], [28.0, "C3", 3.8, 0.28, "felt"], [28.5, "E3", 3.2, 0.24, "felt"], [29.0, "A3", 3.0, 0.24, "felt"],
    [28.0, "F5", 1.5, 0.82, "felt"], [29.5, "G5", 0.5, 0.72, "felt"], [30.0, "A5", 2.0, 0.80, "felt"]
  ];

  let ctx = null;
  let masterGain = null;
  let reverbNode = null;
  let currentTrack = null; // "xmas" | "lawrence" | null
  let playing = false;
  let schedulerTimer = null;
  let loopStart = 0;
  let lastBeatScheduled = -1;
  let externalAudio = null;
  let externalUrl = null;
  let onStateChange = null;

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.72;
      masterGain.connect(ctx.destination);

      // Soft warm concert-hall impulse response for realistic piano/bell sustain
      const sampleRate = ctx.sampleRate;
      const len = Math.floor(sampleRate * 2.4);
      const ir = ctx.createBuffer(2, len, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
        }
      }
      reverbNode = ctx.createConvolver();
      reverbNode.buffer = ir;
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.34;
      reverbNode.connect(reverbGain);
      reverbGain.connect(masterGain);
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playNote(freq, startTime, durationSec, velocity, voice) {
    if (!ctx) return;
    const gain = ctx.createGain();

    if (voice === "bell") {
      // Sparkling warm music-box / celesta
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "sine";
      osc2.type = "triangle";
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const g2 = ctx.createGain();
      g2.gain.value = 0.14;
      osc1.connect(gain);
      osc2.connect(g2);
      g2.connect(gain);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(velocity * 0.22, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.45, durationSec * 1.45));

      gain.connect(masterGain);
      gain.connect(reverbNode);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + Math.max(0.5, durationSec * 1.5));
      osc2.stop(startTime + Math.max(0.5, durationSec * 1.5));
    } else if (voice === "felt") {
      // Warm felt piano (Sakamoto style)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc1.type = "triangle";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc2.detune.value = 3;

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(3200, freq * 3.8 + 420), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), startTime + Math.max(0.8, durationSec * 1.6));

      const g2 = ctx.createGain();
      g2.gain.value = 0.2;
      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(gain);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(velocity * 0.30, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(1.2, durationSec * 2.1));

      gain.connect(masterGain);
      gain.connect(reverbNode);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + Math.max(1.3, durationSec * 2.2));
      osc2.stop(startTime + Math.max(1.3, durationSec * 2.2));
    } else {
      // Soft accompanying piano chord voice
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, startTime);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(1800, freq * 4.5), startTime);
      osc.connect(filter);
      filter.connect(gain);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(velocity * 0.18, startTime + 0.028);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.9, durationSec * 1.4));

      gain.connect(masterGain);
      gain.connect(reverbNode);

      osc.start(startTime);
      osc.stop(startTime + Math.max(0.95, durationSec * 1.5));
    }
  }

  function startSynth(track) {
    stopExternal();
    const ac = ensureContext();
    if (!ac) return;

    currentTrack = track;
    playing = true;
    const isLawrence = track === "lawrence";
    const bpm = isLawrence ? LAWRENCE_BPM : XMAS_BPM;
    const loopBeats = isLawrence ? LAWRENCE_LOOP_BEATS : XMAS_LOOP_BEATS;
    const score = isLawrence ? LAWRENCE_SCORE : XMAS_SCORE;
    const secPerBeat = 60 / bpm;

    loopStart = ac.currentTime + 0.08;
    lastBeatScheduled = -0.001;

    clearInterval(schedulerTimer);
    schedulerTimer = setInterval(() => {
      if (!playing || !ctx || currentTrack !== track) return;
      const now = ctx.currentTime;
      const lookahead = 0.25;
      let elapsedBeats = (now - loopStart) / secPerBeat;

      if (elapsedBeats >= loopBeats) {
        loopStart += loopBeats * secPerBeat;
        elapsedBeats -= loopBeats;
        lastBeatScheduled = -0.001;
      }

      const endBeat = elapsedBeats + lookahead / secPerBeat;
      for (let i = 0; i < score.length; i++) {
        const [b, noteName, dur, vel, voice] = score[i];
        if (b > lastBeatScheduled && b <= endBeat) {
          const hz = NOTE_HZ[noteName];
          if (hz) {
            playNote(hz, loopStart + b * secPerBeat, dur * secPerBeat, vel, voice);
          }
        }
      }
      lastBeatScheduled = endBeat;
    }, 60);

    onStateChange?.(true, track);
  }

  function stopExternal() {
    if (externalAudio) {
      externalAudio.pause();
      externalAudio = null;
      externalUrl = null;
    }
  }

  function stop() {
    playing = false;
    clearInterval(schedulerTimer);
    schedulerTimer = null;
    stopExternal();
    onStateChange?.(false, currentTrack);
  }

  async function play(track) {
    const cfg = window.NOEL_CONFIG || {};
    const customUrl = track === "lawrence" ? cfg.maiMusicUrl : cfg.musicUrl;

    if (customUrl) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
      // Seamless continuous playback when both modes use the exact same music file!
      if (externalAudio && externalUrl === customUrl) {
        currentTrack = track;
        if (externalAudio.paused) {
          try {
            await externalAudio.play();
            playing = true;
            onStateChange?.(true, track);
          } catch {
            playing = false;
            onStateChange?.(false, track);
          }
        }
        return;
      }
      stopExternal();
      currentTrack = track;
      try {
        externalAudio = new Audio(customUrl);
        externalUrl = customUrl;
        externalAudio.loop = true;
        externalAudio.volume = 0.72;
        await externalAudio.play();
        playing = true;
        onStateChange?.(true, track);
        return;
      } catch {
        externalAudio = null;
        externalUrl = null;
      }
    }

    startSynth(track);
  }

  window.NoelAudio = {
    play,
    stop,
    isPlaying: () => playing,
    getTrack: () => currentTrack,
    setOnStateChange: (cb) => {
      onStateChange = cb;
    }
  };
})();
