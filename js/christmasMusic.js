/**
 * Polyphonic Christmas Music Box & Celesta Engine + Optional Local MP3 Support
 * - 100% self-contained Web Audio API synthesizer (works offline & on file:// or localhost)
 * - 4 classic Christmas songs with warm celesta melody, lush chord accompaniment, stereo echo & gentle sleigh bells
 * - Also supports loading a custom local audio file (MP3/WAV/M4A/OGG) from the user's device
 */
(function (global) {
  'use strict';

  const PREFS_KEY = 'noelMusicPrefs_v1';

  // Exact musical note frequencies (Hz)
  const NOTE = {
    C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94,
    C4: 261.63, Cs4: 277.18, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Ab4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
    C5: 523.25, Cs5: 554.37, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, Bb5: 932.33, B5: 987.77,
    C6: 1046.50,
  };

  // Helper: each step is [melodyNoteOrNull, beats, optionalChordNotesArray, optionalSleighAccent]
  const TRACKS = [
    {
      id: 'jingle-bells',
      title: 'Jingle Bells',
      subtitle: 'Celesta & Sleigh Bells',
      bpm: 136,
      sleigh: true,
      notes: [
        // Jingle bells, jingle bells, jingle all the way
        ['E5', 1, ['C4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 2, ['E4', 'G4'], 1],
        ['E5', 1, ['C4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 2, ['E4', 'G4'], 1],
        ['E5', 1, ['C4', 'G4'], 1], ['G5', 1, null, 0], ['C5', 1.5, ['E4', 'G4'], 1], ['D5', 0.5, null, 0],
        ['E5', 4, ['C4', 'E4', 'G4'], 1],
        // Oh what fun it is to ride
        ['F5', 1, ['F3', 'A3', 'C4'], 1], ['F5', 1, null, 0], ['F5', 1.5, ['F3', 'C4'], 1], ['F5', 0.5, null, 0],
        ['F5', 1, ['C4', 'E4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 1, ['C4', 'G4'], 1], ['E5', 0.5, null, 0], ['E5', 0.5, null, 0],
        ['E5', 1, ['D3', 'A3', 'D4'], 1], ['D5', 1, null, 0], ['D5', 1, ['G3', 'B3', 'D4'], 1], ['E5', 1, null, 0],
        ['D5', 2, ['G3', 'B3', 'D4'], 1], ['G5', 2, ['G3', 'B3', 'F4'], 1],
        // Repeat chorus with bright finish
        ['E5', 1, ['C4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 2, ['E4', 'G4'], 1],
        ['E5', 1, ['C4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 2, ['E4', 'G4'], 1],
        ['E5', 1, ['C4', 'G4'], 1], ['G5', 1, null, 0], ['C5', 1.5, ['E4', 'G4'], 1], ['D5', 0.5, null, 0],
        ['E5', 4, ['C4', 'E4', 'G4'], 1],
        ['F5', 1, ['F3', 'A3', 'C4'], 1], ['F5', 1, null, 0], ['F5', 1.5, ['F3', 'C4'], 1], ['F5', 0.5, null, 0],
        ['F5', 1, ['C4', 'E4', 'G4'], 1], ['E5', 1, null, 0], ['E5', 1, ['C4', 'G4'], 1], ['E5', 0.5, null, 0], ['E5', 0.5, null, 0],
        ['G5', 1, ['G3', 'B3', 'D4'], 1], ['G5', 1, null, 0], ['F5', 1, ['G3', 'D4'], 1], ['D5', 1, null, 0],
        ['C5', 4, ['C3', 'G3', 'C4', 'E4'], 1],
      ],
    },
    {
      id: 'we-wish-you',
      title: 'We Wish You a Merry Christmas',
      subtitle: 'Festive Music Box Waltz',
      bpm: 132,
      sleigh: true,
      notes: [
        ['D4', 1, null, 0],
        ['G4', 1, ['G3', 'B3', 'D4'], 1], ['G4', 0.5, null, 0], ['A4', 0.5, null, 0], ['G4', 0.5, null, 0], ['Fs4', 0.5, null, 0],
        ['E4', 1, ['C3', 'G3', 'C4'], 1], ['E4', 1, null, 0], ['E4', 1, ['C4', 'E4'], 0],
        ['A4', 1, ['A3', 'C4', 'E4'], 1], ['A4', 0.5, null, 0], ['B4', 0.5, null, 0], ['A4', 0.5, null, 0], ['G4', 0.5, null, 0],
        ['Fs4', 1, ['D3', 'A3', 'D4'], 1], ['D4', 1, null, 0], ['D4', 1, ['D4', 'Fs4'], 0],
        ['B4', 1, ['G3', 'B3', 'D4'], 1], ['B4', 0.5, null, 0], ['C5', 0.5, null, 0], ['B4', 0.5, null, 0], ['A4', 0.5, null, 0],
        ['G4', 1, ['E3', 'B3', 'E4'], 1], ['E4', 1, null, 0], ['D4', 0.5, null, 0], ['D4', 0.5, null, 0],
        ['E4', 1, ['C3', 'G3', 'C4'], 1], ['A4', 1, ['D3', 'A3', 'D4'], 1], ['Fs4', 1, ['D3', 'A3', 'C4'], 0],
        ['G4', 2, ['G3', 'B3', 'D4'], 1], ['D4', 1, null, 0],
        // Good tidings we bring...
        ['G4', 1, ['G3', 'B3', 'D4'], 1], ['G4', 1, null, 0], ['G4', 1, ['G3', 'D4'], 0],
        ['Fs4', 2, ['D3', 'A3', 'D4'], 1], ['Fs4', 1, null, 0],
        ['G4', 1, ['E3', 'B3', 'E4'], 1], ['Fs4', 1, ['B3', 'D4'], 0], ['E4', 1, null, 0],
        ['D4', 2, ['D3', 'A3', 'D4'], 1], ['A4', 1, null, 0],
        ['B4', 1, ['G3', 'B3', 'D4'], 1], ['A4', 1, ['D4', 'Fs4'], 0], ['G4', 1, null, 0],
        ['D5', 1, ['G3', 'B3', 'D4'], 1], ['D4', 1, null, 0], ['D4', 0.5, null, 0], ['D4', 0.5, null, 0],
        ['E4', 1, ['C3', 'G3', 'C4'], 1], ['A4', 1, ['D3', 'A3', 'D4'], 1], ['Fs4', 1, ['D3', 'A3', 'C4'], 0],
        ['G4', 3, ['G3', 'B3', 'D4', 'G4'], 1],
      ],
    },
    {
      id: 'silent-night',
      title: 'Silent Night (Đêm Thánh Vô Cùng)',
      subtitle: 'Dreamy Winter Bell Lullaby',
      bpm: 84,
      sleigh: false,
      notes: [
        // Silent night, holy night
        ['G4', 1.5, ['C3', 'G3', 'C4', 'E4'], 0], ['A4', 0.5, null, 0], ['G4', 1, null, 0],
        ['E4', 3, ['C3', 'G3', 'C4'], 0],
        ['G4', 1.5, ['C3', 'G3', 'C4', 'E4'], 0], ['A4', 0.5, null, 0], ['G4', 1, null, 0],
        ['E4', 3, ['C3', 'G3', 'C4'], 0],
        // All is calm, all is bright
        ['D5', 2, ['G3', 'B3', 'F4'], 0], ['D5', 1, null, 0],
        ['B4', 3, ['G3', 'B3', 'D4'], 0],
        ['C5', 2, ['C3', 'G3', 'E4'], 0], ['C5', 1, null, 0],
        ['G4', 3, ['C3', 'G3', 'C4'], 0],
        // Round yon virgin mother and child
        ['A4', 2, ['F3', 'A3', 'C4'], 0], ['A4', 1, null, 0],
        ['C5', 1.5, ['F3', 'A3', 'C4'], 0], ['B4', 0.5, null, 0], ['A4', 1, null, 0],
        ['G4', 1.5, ['C3', 'G3', 'E4'], 0], ['A4', 0.5, null, 0], ['G4', 1, null, 0],
        ['E4', 3, ['C3', 'G3', 'C4'], 0],
        // Sleep in heavenly peace
        ['D5', 2, ['G3', 'B3', 'F4'], 0], ['D5', 1, null, 0],
        ['F5', 1.5, ['G3', 'B3', 'D4'], 0], ['D5', 0.5, null, 0], ['B4', 1, null, 0],
        ['C5', 3, ['C3', 'G3', 'E4'], 0],
        ['E5', 3, ['C3', 'G3', 'C4', 'E4'], 0],
        ['C5', 1.5, ['C3', 'G3', 'E4'], 0], ['G4', 0.5, null, 0], ['E4', 1, null, 0],
        ['G4', 1.5, ['G3', 'B3', 'F4'], 0], ['F4', 0.5, null, 0], ['D4', 1, null, 0],
        ['C4', 4.5, ['C3', 'G3', 'C4', 'E4'], 0],
      ],
    },
    {
      id: 'o-christmas-tree',
      title: 'O Christmas Tree (O Tannenbaum)',
      subtitle: 'Royal Christmas Chimes',
      bpm: 102,
      sleigh: false,
      notes: [
        ['C4', 1, null, 0],
        ['F4', 1.5, ['F3', 'A3', 'C4'], 0], ['F4', 0.5, null, 0], ['F4', 1, null, 0],
        ['G4', 1, ['C3', 'G3', 'Bb3'], 0], ['A4', 1.5, ['F3', 'A3', 'C4'], 0], ['A4', 0.5, null, 0],
        ['A4', 1.5, ['F3', 'C4'], 0], ['A4', 0.5, null, 0], ['G4', 0.5, ['C3', 'G3', 'Bb3'], 0], ['A4', 0.5, null, 0],
        ['Bb4', 1, ['Bb3', 'D4', 'F4'], 0], ['E4', 1, ['C3', 'G3', 'Bb3'], 0], ['G4', 1, null, 0],
        ['F4', 2, ['F3', 'A3', 'C4'], 0], ['C4', 1, null, 0],
        ['F4', 1.5, ['F3', 'A3', 'C4'], 0], ['F4', 0.5, null, 0], ['F4', 1, null, 0],
        ['G4', 1, ['C3', 'G3', 'Bb3'], 0], ['A4', 1.5, ['F3', 'A3', 'C4'], 0], ['A4', 0.5, null, 0],
        ['A4', 1.5, ['F3', 'C4'], 0], ['A4', 0.5, null, 0], ['G4', 0.5, ['C3', 'G3', 'Bb3'], 0], ['A4', 0.5, null, 0],
        ['Bb4', 1, ['Bb3', 'D4', 'F4'], 0], ['E4', 1, ['C3', 'G3', 'Bb3'], 0], ['G4', 1, null, 0],
        ['F4', 2, ['F3', 'A3', 'C4'], 0], ['C5', 0.5, null, 0], ['C5', 0.5, null, 0],
        ['A4', 0.5, ['F3', 'A3', 'C4'], 0], ['D5', 1.5, ['Bb3', 'D4', 'F4'], 0], ['C5', 0.5, null, 0], ['C5', 0.5, null, 0],
        ['Bb4', 1.5, ['C3', 'G3', 'Bb3'], 0], ['Bb4', 0.5, null, 0], ['Bb4', 0.5, null, 0], ['G4', 0.5, null, 0],
        ['C5', 1.5, ['C3', 'G3', 'Bb3'], 0], ['Bb4', 0.5, null, 0], ['Bb4', 0.5, null, 0], ['A4', 0.5, null, 0],
        ['A4', 2, ['F3', 'A3', 'C4'], 0], ['C4', 1, null, 0],
        ['F4', 1.5, ['F3', 'A3', 'C4'], 0], ['F4', 0.5, null, 0], ['F4', 1, null, 0],
        ['G4', 1, ['C3', 'G3', 'Bb3'], 0], ['A4', 1.5, ['F3', 'A3', 'C4'], 0], ['A4', 0.5, null, 0],
        ['A4', 1.5, ['F3', 'C4'], 0], ['A4', 0.5, null, 0], ['G4', 0.5, ['C3', 'G3', 'Bb3'], 0], ['A4', 0.5, null, 0],
        ['Bb4', 1, ['Bb3', 'D4', 'F4'], 0], ['E4', 1, ['C3', 'G3', 'Bb3'], 0], ['G4', 1, null, 0],
        ['F4', 3.5, ['F3', 'A3', 'C4', 'F4'], 0],
      ],
    },
  ];

  class ChristmasMusicPlayer {
    constructor() {
      const saved = this.loadPrefs();
      this.trackIndex = saved.trackIndex || 0;
      this.volume = typeof saved.volume === 'number' ? saved.volume : 0.65;
      this.wantsPlaying = Boolean(saved.wantsPlaying);
      this.isPlaying = false;
      this.mode = 'synth'; // 'synth' | 'custom'

      this.ctx = null;
      this.masterGain = null;
      this.delayNode = null;
      this.noiseBuffer = null;

      this.stepIndex = 0;
      this.nextNoteTime = 0;
      this.schedulerTimer = null;

      // Optional user-selected local audio file
      this.customAudioEl = null;
      this.customObjectUrl = null;
      this.customTitle = '';

      this.listeners = new Set();
    }

    loadPrefs() {
      try {
        const raw = global.localStorage.getItem(PREFS_KEY);
        if (!raw) return {};
        return JSON.parse(raw) || {};
      } catch (_) {
        return {};
      }
    }

    savePrefs() {
      try {
        global.localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({
            trackIndex: this.trackIndex,
            volume: this.volume,
            wantsPlaying: this.wantsPlaying,
          })
        );
      } catch (_) {}
    }

    onChange(fn) {
      this.listeners.add(fn);
      fn(this.getState());
      return () => this.listeners.delete(fn);
    }

    emit() {
      const snapshot = this.getState();
      this.listeners.forEach((fn) => fn(snapshot));
    }

    getState() {
      const track = TRACKS[this.trackIndex % TRACKS.length];
      return {
        isPlaying: this.isPlaying,
        volume: this.volume,
        mode: this.mode,
        trackIndex: this.trackIndex,
        tracks: TRACKS,
        currentTitle: this.mode === 'custom' && this.customTitle ? this.customTitle : track.title,
        currentSubtitle: this.mode === 'custom' ? 'Nhạc Noel cá nhân' : track.subtitle,
      };
    }

    ensureAudioGraph() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      }

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume * 0.72;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Warm cathedral echo/delay bus for authentic dreamy music-box glow
      const delay = ctx.createDelay(0.6);
      delay.delayTime.value = 0.28;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2600;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.34;

      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(wetGain);
      wetGain.connect(master);
      this.delayNode = delay;

      // Short filtered shimmer noise buffer for soft sleigh-bell accents
      const len = Math.floor(ctx.sampleRate * 0.14);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.32));
      }
      this.noiseBuffer = buf;

      return ctx;
    }

    playCelestaNote(freq, startTime, duration) {
      const ctx = this.ctx;
      if (!ctx || !freq) return;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      // Warm celesta/music-box timbre: fundamental sine + gentle octave harmonic triangle
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.14, startTime);
      overtoneGain.gain.exponentialRampToValueAtTime(0.005, startTime + Math.min(0.45, duration * 0.75));

      const release = Math.max(0.45, duration * 1.35);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.26, startTime + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.08, startTime + Math.min(0.3, duration));
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + release);

      osc1.connect(gain);
      osc2.connect(overtoneGain);
      overtoneGain.connect(gain);

      gain.connect(this.masterGain);
      if (this.delayNode) gain.connect(this.delayNode);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + release + 0.04);
      osc2.stop(startTime + release + 0.04);
    }

    playWarmChord(noteNames, startTime, duration) {
      const ctx = this.ctx;
      if (!ctx || !Array.isArray(noteNames)) return;

      const dur = Math.max(0.7, duration * 1.4);
      noteNames.forEach((n) => {
        const freq = NOTE[n];
        if (!freq) return;

        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(920, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.055, startTime + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        if (this.delayNode) gain.connect(this.delayNode);

        osc.start(startTime);
        osc.stop(startTime + dur + 0.05);
      });
    }

    playSleighBell(startTime) {
      const ctx = this.ctx;
      if (!ctx || !this.noiseBuffer) return;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(7600, startTime);
      hp.Q.setValueAtTime(2.6, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.036, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.13);

      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.masterGain);

      src.start(startTime);
      src.stop(startTime + 0.15);
    }

    scheduleTick() {
      if (!this.isPlaying || this.mode !== 'synth' || !this.ctx) return;

      const track = TRACKS[this.trackIndex % TRACKS.length];
      const secPerBeat = 60 / track.bpm;
      const lookahead = 0.22;

      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        const step = track.notes[this.stepIndex];
        if (!step) {
          this.stepIndex = 0;
          continue;
        }

        const [melNote, beats, chord, sleighHit] = step;
        const dur = beats * secPerBeat;

        if (melNote && NOTE[melNote]) {
          this.playCelestaNote(NOTE[melNote], this.nextNoteTime, dur);
        }
        if (chord) {
          this.playWarmChord(chord, this.nextNoteTime, dur * 1.25);
        }
        if (track.sleigh && sleighHit) {
          this.playSleighBell(this.nextNoteTime);
        }

        this.nextNoteTime += dur;
        this.stepIndex++;

        if (this.stepIndex >= track.notes.length) {
          // Gentle pause then smoothly advance to the next Christmas carol!
          this.stepIndex = 0;
          this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
          this.nextNoteTime += 0.9;
          this.savePrefs();
          this.emit();
          break;
        }
      }
    }

    play() {
      this.wantsPlaying = true;
      this.savePrefs();

      if (this.mode === 'custom' && this.customAudioEl) {
        this.customAudioEl.volume = this.volume;
        this.customAudioEl
          .play()
          .then(() => {
            this.isPlaying = true;
            this.emit();
          })
          .catch(() => {});
        return;
      }

      const ctx = this.ensureAudioGraph();
      if (!ctx) return;

      if (this.isPlaying) return;
      this.isPlaying = true;
      this.nextNoteTime = ctx.currentTime + 0.06;
      this.schedulerTimer = global.setInterval(() => this.scheduleTick(), 65);
      this.scheduleTick();
      this.emit();
    }

    pause(preserveIntent = false) {
      if (!preserveIntent) {
        this.wantsPlaying = false;
        this.savePrefs();
      }
      this.isPlaying = false;
      if (this.schedulerTimer) {
        global.clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.customAudioEl) {
        this.customAudioEl.pause();
      }
      this.emit();
    }

    resumeIfWanted() {
      if (!this.wantsPlaying || this.isPlaying) return;
      const ctx = this.ensureAudioGraph();
      if (!ctx) return;

      const startNow = () => {
        if (!this.wantsPlaying || this.isPlaying) return;
        this.play();
      };

      if (ctx.state === 'running') {
        startNow();
      } else {
        ctx.resume().then(() => {
          if (ctx.state === 'running') startNow();
        }).catch(() => {});

        // If browser requires a user gesture on the new page, resume instantaneously on first touch/click/key!
        const unlock = () => {
          global.removeEventListener('pointerdown', unlock, true);
          global.removeEventListener('keydown', unlock, true);
          if (this.wantsPlaying && !this.isPlaying) {
            this.play();
          }
        };
        global.addEventListener('pointerdown', unlock, true);
        global.addEventListener('keydown', unlock, true);
      }
    }

    toggle() {
      if (this.isPlaying) this.pause();
      else this.play();
    }

    selectTrack(index, autoPlay = true) {
      const wasPlaying = this.isPlaying;
      this.pause();
      this.mode = 'synth';
      this.trackIndex = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
      this.stepIndex = 0;
      this.savePrefs();
      if (autoPlay || wasPlaying) this.play();
      else this.emit();
    }

    next() {
      this.selectTrack(this.trackIndex + 1, true);
    }

    prev() {
      this.selectTrack(this.trackIndex - 1, true);
    }

    setVolume(val) {
      const v = Math.max(0, Math.min(1, Number(val)));
      this.volume = Number.isFinite(v) ? v : 0.65;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.volume * 0.72, this.ctx.currentTime, 0.04);
      }
      if (this.customAudioEl) {
        this.customAudioEl.volume = this.volume;
      }
      this.savePrefs();
      this.emit();
    }

    loadCustomFile(file) {
      if (!file) return;
      this.pause();

      if (this.customObjectUrl) {
        URL.revokeObjectURL(this.customObjectUrl);
      }
      this.customObjectUrl = URL.createObjectURL(file);
      this.customTitle = (file.name || 'Nhạc Giáng Sinh').replace(/\.[^.]+$/, '');

      if (!this.customAudioEl) {
        this.customAudioEl = new Audio();
        this.customAudioEl.loop = true;
      }
      this.customAudioEl.src = this.customObjectUrl;
      this.customAudioEl.volume = this.volume;
      this.mode = 'custom';
      this.play();
    }
  }

  // Expose singleton player + helper to mount UI bindings cleanly on any page
  const player = new ChristmasMusicPlayer();

  function bindMusicWidget(ids) {
    const playBtn = document.getElementById(ids.playBtn);
    const prevBtn = document.getElementById(ids.prevBtn);
    const nextBtn = document.getElementById(ids.nextBtn);
    const titleEl = document.getElementById(ids.titleEl);
    const subEl = document.getElementById(ids.subEl);
    const volEl = document.getElementById(ids.volEl);
    const fileInput = document.getElementById(ids.fileInput);
    const uploadBtn = document.getElementById(ids.uploadBtn);
    const rootEl = document.getElementById(ids.rootEl);
    const headerBtn = ids.headerBtn ? document.getElementById(ids.headerBtn) : null;
    const trackListEl = ids.trackListEl ? document.getElementById(ids.trackListEl) : null;

    if (playBtn) playBtn.addEventListener('click', () => player.toggle());
    if (prevBtn) prevBtn.addEventListener('click', () => player.prev());
    if (nextBtn) nextBtn.addEventListener('click', () => player.next());
    if (volEl) {
      volEl.value = String(Math.round(player.volume * 100));
      volEl.addEventListener('input', (e) => player.setVolume(Number(e.target.value) / 100));
    }
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', () => {
        fileInput.value = '';
        fileInput.click();
      });
      fileInput.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          player.loadCustomFile(e.target.files[0]);
        }
      });
    }

    if (headerBtn && ids.headerTogglesWidget && rootEl) {
      headerBtn.addEventListener('click', () => {
        rootEl.classList.toggle('hidden');
      });
    } else if (headerBtn) {
      headerBtn.addEventListener('click', () => player.toggle());
    }

    if (trackListEl) {
      trackListEl.innerHTML = '';
      TRACKS.forEach((tr, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'music-track-item';
        b.dataset.trackIndex = String(idx);
        b.innerHTML = `<span class="music-track-item__icon">♪</span><span class="music-track-item__name">${tr.title}</span>`;
        b.addEventListener('click', () => player.selectTrack(idx, true));
        trackListEl.appendChild(b);
      });
    }

    player.onChange((st) => {
      if (rootEl) rootEl.classList.toggle('is-playing', st.isPlaying);
      if (playBtn) {
        playBtn.setAttribute('aria-pressed', String(st.isPlaying));
        playBtn.textContent = st.isPlaying ? '❚❚' : '▶';
        playBtn.title = st.isPlaying ? 'Tạm dừng nhạc Noel' : 'Phát nhạc Noel';
      }
      if (titleEl) titleEl.textContent = st.currentTitle;
      if (subEl) subEl.textContent = st.currentSubtitle;
      if (volEl) volEl.value = String(Math.round(st.volume * 100));
      if (headerBtn) {
        headerBtn.classList.toggle('is-music-playing', st.isPlaying);
        if (!ids.headerTogglesWidget) {
          headerBtn.setAttribute('aria-pressed', String(st.isPlaying));
        }
      }
      if (trackListEl) {
        trackListEl.querySelectorAll('.music-track-item').forEach((btn) => {
          const active = st.mode === 'synth' && Number(btn.dataset.trackIndex) === st.trackIndex;
          btn.classList.toggle('is-active', active);
        });
      }
    });

    // Auto-resume music smoothly when navigating from index.html <-> magic-tree.html!
    player.resumeIfWanted();

    // Stop audio cleanly on page exit WITHOUT erasing wantsPlaying so the next page resumes it!
    global.addEventListener('pagehide', () => player.pause(true));
  }

  global.ChristmasMusic = {
    player,
    bindMusicWidget,
    TRACKS,
  };
})(window);
