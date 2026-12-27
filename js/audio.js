// Procedural Web Audio sound effects engine

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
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

  playClick() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 0.03);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + 0.04);
  }

  playRattle() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.035 + Math.random() * 0.015;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(280 + Math.random() * 280, t);
      o.frequency.exponentialRampToValueAtTime(95, t + 0.035);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t); o.stop(t + 0.045);
    }
    this.vibe(15);
  }

  playBounce(mat, strength = 0.6) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.32, Math.max(0.03, strength * 0.24));
    if (mat === 'wood') {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(200 + Math.random() * 80, t);
      o.frequency.exponentialRampToValueAtTime(75, t + 0.05);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.06);
    } else if (mat === 'ivory') {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1050 + Math.random() * 180, t);
      o.frequency.exponentialRampToValueAtTime(340, t + 0.028);
      g.gain.setValueAtTime(vol * 0.85, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.036);
    } else if (mat === 'brass') {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(135, t);
      o.frequency.exponentialRampToValueAtTime(48, t + 0.095);
      g.gain.setValueAtTime(vol * 1.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.12);
    } else if (mat === 'glass') {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(2200 + Math.random() * 400, t);
      g.gain.setValueAtTime(vol * 0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.12);
    } else {
      // magnet double snap
      [0, 0.022].forEach(dt => {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(520, t + dt);
        o.frequency.exponentialRampToValueAtTime(180, t + dt + 0.018);
        g.gain.setValueAtTime(vol * 0.35, t + dt); g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.022);
        o.connect(g); g.connect(this.ctx.destination); o.start(t + dt); o.stop(t + dt + 0.025);
      });
    }
  }

  playShatter() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(hp); hp.connect(g); g.connect(this.ctx.destination);
    src.start(t); src.stop(t + 0.3);
    this.vibe([25, 20, 50]);
  }

  playChime(step) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(scale[Math.min(step, scale.length - 1)], t);
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + 0.18);
    this.vibe(10);
  }

  playVictory() {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t = now + i * 0.08;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.32);
    });
    this.vibe([20, 25, 45]);
  }
}

export const sfx = new SoundFX();
