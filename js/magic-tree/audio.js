/**
 * Procedural Magical Christmas Chime & Sparkle Synthesizer (Web Audio API)
 * Zero external audio files needed — creates crystalline bell arpeggios.
 */
(function (global) {
  'use strict';

  const NS = (global.MagicTreeApp = global.MagicTreeApp || {});

  class MagicSoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    setEnabled(value) {
      this.enabled = Boolean(value);
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    playTone(freq, startTime, duration, volume = 0.08, type = 'sine') {
      const ctx = this.ctx;
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.04);
    }

    playExplode() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, i) => {
        this.playTone(f, now + i * 0.05, 0.9, 0.06, 'triangle');
      });
    }

    playReform() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [1046.5, 880, 783.99, 659.25, 523.25, 1046.5];
      notes.forEach((f, i) => {
        this.playTone(f, now + i * 0.06, 0.75, 0.055, 'sine');
      });
    }

    playWishOpen() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const chord = [587.33, 739.99, 880, 1174.66, 1479.98];
      chord.forEach((f, i) => {
        this.playTone(f, now + i * 0.055, 1.1, 0.055, 'sine');
      });
    }

    playSuperMagic() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const scale = [392, 523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98, 2093];
      scale.forEach((f, i) => {
        this.playTone(f, now + i * 0.065, 1.35, 0.065, i % 2 === 0 ? 'triangle' : 'sine');
      });
    }

    playChime() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playTone(1046.5, now, 0.45, 0.05, 'sine');
      this.playTone(1567.98, now + 0.06, 0.55, 0.045, 'sine');
    }
  }

  NS.sound = new MagicSoundEngine();
})(window);
