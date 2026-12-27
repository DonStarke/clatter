// Procedural Web Audio engine tuned for warm, tactile wooden dice

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
    this.lastBounceTs = 0;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();

        // Soft compressor so rapid multi-die clacks stay crisp and never clip
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.08;

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        // Short white-noise buffer for organic wood transients
        const sr = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, sr, sr);
        const ch = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < sr; i++) ch[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (_) {}
  }

  vibe(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {}
  }

  // Warm, lower-toned comforting wooden knock transient
  _woodKnock(startTime, gain = 0.22, pitch = 1.0, hard = true) {
    if (!this.ctx || !this.noiseBuf || !this.master) return;

    // 1. Softened bandpass noise tap (warm contact transient)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((hard ? 960 : 620) * pitch, startTime);
    bp.Q.value = hard ? 1.8 : 1.3;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, startTime);
    ng.gain.linearRampToValueAtTime(gain * (hard ? 0.78 : 0.6), startTime + 0.0025);
    ng.gain.exponentialRampToValueAtTime(0.0001, startTime + (hard ? 0.028 : 0.04));
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.master);
    src.start(startTime);
    src.stop(startTime + 0.048);

    // 2. Deeper, comforting hardwood body resonance
    const o1 = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    o1.type = 'triangle';
    const f1 = (hard ? 310 : 185) * pitch;
    o1.frequency.setValueAtTime(f1 * 1.12, startTime);
    o1.frequency.exponentialRampToValueAtTime(f1 * 0.78, startTime + 0.048);
    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(gain * 0.72, startTime + 0.0022);
    g1.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.056);
    o1.connect(g1);
    g1.connect(this.master);
    o1.start(startTime);
    o1.stop(startTime + 0.062);

    // 3. Soft lower overtone for warmth
    const o2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    o2.type = 'sine';
    const f2 = (hard ? 640 : 395) * pitch;
    o2.frequency.setValueAtTime(f2, startTime);
    o2.frequency.exponentialRampToValueAtTime(f2 * 0.85, startTime + 0.026);
    g2.gain.setValueAtTime(0.0001, startTime);
    g2.gain.linearRampToValueAtTime(gain * 0.18, startTime + 0.0018);
    g2.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);
    o2.connect(g2);
    g2.connect(this.master);
    o2.start(startTime);
    o2.stop(startTime + 0.034);
  }

  // Soft muted felt thud when a wooden die lands on the tray
  _feltThud(startTime, gain = 0.18, pitch = 1.0) {
    if (!this.ctx || !this.master) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(112 * pitch, startTime);
    o.frequency.exponentialRampToValueAtTime(46 * pitch, startTime + 0.072);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gain, startTime + 0.0035);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.082);
    o.connect(g);
    g.connect(this.master);
    o.start(startTime);
    o.stop(startTime + 0.088);
  }

  playClick() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    this._woodKnock(this.ctx.currentTime, 0.16, 1.15 + Math.random() * 0.14, true);
  }

  // Satisfying wooden cup / hand rattle followed by scatter drop
  playRattle(diceCount = 6) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const hits = Math.max(5, Math.min(11, Math.round(diceCount * 1.45)));
    let cursor = 0;

    for (let i = 0; i < hits; i++) {
      // Cluster early hits tightly like a cupped shake, then loosen slightly
      const gap = i < hits * 0.65
        ? 0.022 + Math.random() * 0.028
        : 0.036 + Math.random() * 0.042;
      cursor += gap;
      const pitch = 0.8 + Math.random() * 0.52;
      const amp = (0.14 + Math.random() * 0.14) * (i === 0 ? 0.8 : 1.0);
      this._woodKnock(now + cursor, amp, pitch, true);
      if (i % 3 === 0) {
        this._feltThud(now + cursor + 0.008, amp * 0.32, 0.85 + Math.random() * 0.25);
      }
    }
    this.vibe(16);
  }

  // Soft continuous rattle pulse correlated with live phone shaking
  playShakePulse(strength = 0.6) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.max(0.2, Math.min(1.0, strength));
    const pitch = 0.8 + Math.random() * 0.42;
    this._woodKnock(t, 0.2 * s, pitch, true);
    if (Math.random() < 0.72) {
      this._woodKnock(t + 0.02 + Math.random() * 0.022, 0.14 * s, pitch * (0.9 + Math.random() * 0.24), false);
    }
    if (Math.random() < 0.4) {
      this._feltThud(t + 0.01, 0.12 * s, 0.82 + Math.random() * 0.26);
    }
  }

  // Hard-wood-on-hard-wood collision between two dice
  playClack(strength = 0.6) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = Math.max(0.25, Math.min(1, strength));
    const p = 0.88 + Math.random() * 0.44;
    this._woodKnock(t, 0.22 * s, p, true);
    // Tiny second tap mimics dice tumbling off each other
    if (Math.random() < 0.55) {
      this._woodKnock(t + 0.018 + Math.random() * 0.012, 0.1 * s, p * 1.12, true);
    }
  }

  playBounce(mat, strength = 0.6) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // Gentle rate-limit so 7 dice landing at once sound rich rather than muddy
    if (t - this.lastBounceTs < 0.022) return;
    this.lastBounceTs = t;

    const s = Math.max(0.18, Math.min(1.0, strength));
    const pitch = 0.82 + Math.random() * 0.38;

    // Felt tray thud underneath every die bounce
    this._feltThud(t, 0.2 * s, pitch);

    if (mat === 'wood') {
      this._woodKnock(t, 0.26 * s, pitch, false);
    } else if (mat === 'ivory') {
      this._woodKnock(t, 0.22 * s, pitch * 1.38, true);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1420 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(520 * pitch, t + 0.028);
      g.gain.setValueAtTime(0.09 * s, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.035);
    } else if (mat === 'brass') {
      this._woodKnock(t, 0.2 * s, pitch * 0.78, false);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(320 * pitch, t);
      o.frequency.exponentialRampToValueAtTime(185 * pitch, t + 0.095);
      g.gain.setValueAtTime(0.12 * s, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.115);
    } else if (mat === 'glass') {
      this._woodKnock(t, 0.14 * s, pitch * 1.6, true);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(2400 + Math.random() * 480, t);
      g.gain.setValueAtTime(0.09 * s, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.13);
    } else {
      // magnet double wooden snap
      this._woodKnock(t, 0.2 * s, pitch * 0.9, true);
      this._woodKnock(t + 0.022, 0.13 * s, pitch * 1.08, true);
    }
  }

  playShatter() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(hp); hp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.3);
    this.vibe([25, 20, 50]);
  }

  playChime(step) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(scale[Math.min(step, scale.length - 1)], t);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.18);
    this.vibe(10);
  }

  playVictory() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t = now + i * 0.08;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.32);
    });
    this.vibe([20, 25, 45]);
  }
}

export const sfx = new SoundFX();
