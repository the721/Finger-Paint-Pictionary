// 100% Synthesized Web Audio Party SFX (zero external audio files)
(() => {
const FPP = (window.FPP = window.FPP || {});

const MUTE_KEY = 'fpp_muted_v1';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = this._loadMute();
  }

  _loadMute() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  _ensureReady() {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, volume = 0.18, delay = 0 }) {
    const ctx = this._ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPop() {
    this._tone({ freq: 380, endFreq: 680, type: 'sine', duration: 0.075, volume: 0.14 });
  }

  playBucketSplash() {
    this._tone({ freq: 260, endFreq: 520, type: 'triangle', duration: 0.11, volume: 0.16 });
    this._tone({ freq: 540, endFreq: 340, type: 'sine', duration: 0.14, volume: 0.12, delay: 0.05 });
  }

  playTick(urgent = false) {
    this._tone({
      freq: urgent ? 880 : 660,
      endFreq: urgent ? 620 : 520,
      type: 'triangle',
      duration: 0.055,
      volume: urgent ? 0.16 : 0.09
    });
  }

  playCloseGuess() {
    this._tone({ freq: 440, type: 'sine', duration: 0.12, volume: 0.15, delay: 0 });
    this._tone({ freq: 554.37, type: 'sine', duration: 0.16, volume: 0.15, delay: 0.08 });
  }

  playCorrectFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((n, idx) => {
      this._tone({
        freq: n,
        type: idx === notes.length - 1 ? 'triangle' : 'sine',
        duration: idx === notes.length - 1 ? 0.34 : 0.14,
        volume: 0.18,
        delay: idx * 0.08
      });
    });
  }

  playStealAlert() {
    this._tone({ freq: 587.33, endFreq: 783.99, type: 'sawtooth', duration: 0.16, volume: 0.11, delay: 0 });
    this._tone({ freq: 783.99, endFreq: 587.33, type: 'sawtooth', duration: 0.18, volume: 0.11, delay: 0.17 });
    this._tone({ freq: 880, type: 'triangle', duration: 0.22, volume: 0.15, delay: 0.36 });
  }

  playBuzzer() {
    this._tone({ freq: 196, endFreq: 130, type: 'sawtooth', duration: 0.24, volume: 0.12, delay: 0 });
    this._tone({ freq: 155, endFreq: 110, type: 'sawtooth', duration: 0.32, volume: 0.12, delay: 0.16 });
  }

  playGameWin() {
    const fanfare = [
      { freq: 523.25, delay: 0, dur: 0.12 },
      { freq: 659.25, delay: 0.1, dur: 0.12 },
      { freq: 783.99, delay: 0.2, dur: 0.12 },
      { freq: 1046.5, delay: 0.32, dur: 0.28 },
      { freq: 783.99, delay: 0.56, dur: 0.12 },
      { freq: 1046.5, delay: 0.7, dur: 0.45 }
    ];
    for (const step of fanfare) {
      this._tone({ freq: step.freq, type: 'triangle', duration: step.dur, volume: 0.2, delay: step.delay });
    }
  }
}

const sound = new SoundEngine();
FPP.sound = sound;
})();
