// ------------------------------------------------------------------ dźwięki stylu Kineskop (własne, syntetyzowane w przeglądarce)
// Klimat terminala z lat 80.: krótkie piski klawiszy, seria pisków przy przybliżaniu, migawka z „wydrukiem”,
// trzask i buczenie lampy przy włączeniu, dwutonowy alarm. Żadnych plików ani nagrań - wszystko z Web Audio.
// Grają tylko w stylu Kineskop i gdy są włączone w Ustawieniach. Nocą (22:00-6:30) tylko alarmy, ciszej.
const SFX = {
  ctx: null, out: null, noiseBuf: null, last: {},
  on(kind) {
    if (S.dev.style !== 'crt' || !S.dev.sfx) return false;
    if (isNight() && kind !== 'alarm') return false;
    return true;
  },
  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try {
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = 0.9;
      // lekko przytłumione wysokie tony, jak z małego głośnika obudowy
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      this.out.connect(lp); lp.connect(this.ctx.destination);
      const n = this.ctx.sampleRate; const b = this.ctx.createBuffer(1, n, n); const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    } catch (e) { this.ctx = null; }
    return this.ctx;
  },
  // przeglądarka pozwala grać dopiero po pierwszym dotknięciu
  unlock() { const c = this.init(); if (c && c.state === 'suspended') c.resume().catch(() => {}); },
  ready() { const c = this.init(); return c && c.state === 'running' ? c : null; },
  vol() { return isNight() ? 0.35 : 1; },
  throttle(k, ms) { const t = Date.now(); if (t - (this.last[k] || 0) < ms) return true; this.last[k] = t; return false; },
  tone(c, { f, f2, t0 = 0, dur = 0.05, type = 'square', g = 0.12, a = 0.003 }) {
    const o = c.createOscillator(); const v = c.createGain(); const now = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, now); if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    v.gain.setValueAtTime(0, now); v.gain.linearRampToValueAtTime(g * this.vol(), now + a); v.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(v); v.connect(this.out); o.start(now); o.stop(now + dur + 0.02);
  },
  noise(c, { t0 = 0, dur = 0.1, g = 0.1, type = 'bandpass', f = 2000, f2, q = 1, a = 0.002, am = 0 }) {
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; const v = c.createGain(); const now = c.currentTime + t0;
    fl.frequency.setValueAtTime(f, now); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + dur);
    v.gain.setValueAtTime(0, now); v.gain.linearRampToValueAtTime(g * this.vol(), now + a); v.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    s.connect(fl); fl.connect(v);
    if (am) { // szarpane „drukowanie”: modulacja głośności
      const m = c.createGain(); const lfo = c.createOscillator(); const d = c.createGain();
      lfo.type = 'square'; lfo.frequency.value = am; d.gain.value = 0.5; m.gain.value = 0.5;
      lfo.connect(d); d.connect(m.gain); v.connect(m); m.connect(this.out); lfo.start(now); lfo.stop(now + dur + 0.05);
    } else v.connect(this.out);
    s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
  },
  play(kind, arg) {
    if (!this.on(kind)) return;
    const c = this.ready(); if (!c) return;
    const r = (x) => x * (0.97 + Math.random() * 0.06);
    if (kind === 'tap') {
      if (this.throttle('tap', 40)) return;
      this.tone(c, { f: r(1850), dur: 0.035, g: 0.07 });
      this.tone(c, { f: r(3700), dur: 0.02, g: 0.025, type: 'triangle' });
    } else if (kind === 'toggle') {
      const up = arg !== false;
      this.tone(c, { f: up ? 1200 : 1600, dur: 0.04, g: 0.07 });
      this.tone(c, { f: up ? 1600 : 1200, t0: 0.05, dur: 0.05, g: 0.07 });
    } else if (kind === 'nav') {
      if (this.throttle('nav', 120)) return;
      this.tone(c, { f: 980, dur: 0.03, g: 0.06 });
      this.tone(c, { f: 1470, t0: 0.035, dur: 0.045, g: 0.06 });
      this.noise(c, { dur: 0.06, g: 0.03, f: 5000, q: 0.7 });
    } else if (kind === 'zoom') {
      if (this.throttle('zoom', 260)) return;
      const out = arg !== false; const n = 7;
      for (let i = 0; i < n; i++) {
        const k = out ? i : n - 1 - i;
        this.tone(c, { f: 1050 + k * 115, t0: i * 0.045, dur: 0.028, g: 0.06 });
      }
      this.noise(c, { dur: n * 0.045 + 0.05, g: 0.05, f: out ? 900 : 2200, f2: out ? 2200 : 900, q: 6, a: 0.02 });
    } else if (kind === 'shutter') {
      this.noise(c, { dur: 0.05, g: 0.25, type: 'highpass', f: 2500, q: 0.5 });
      this.tone(c, { f: 220, f2: 90, dur: 0.08, g: 0.12, type: 'sine' });
      this.noise(c, { t0: 0.12, dur: 0.55, g: 0.06, f: 3200, q: 2, a: 0.01, am: 38 });
      this.tone(c, { f: 2100, t0: 0.7, dur: 0.06, g: 0.05 });
    } else if (kind === 'alarm') {
      if (this.throttle('alarm', 2500)) return;
      for (let i = 0; i < 3; i++) {
        this.tone(c, { f: 880, t0: i * 0.42, dur: 0.18, g: 0.09, a: 0.01 });
        this.tone(c, { f: 660, t0: i * 0.42 + 0.2, dur: 0.18, g: 0.09, a: 0.01 });
      }
    } else if (kind === 'power') {
      if (this.throttle('power', 3000)) return;
      this.noise(c, { dur: 0.05, g: 0.3, type: 'lowpass', f: 1800, q: 0.7 });
      this.tone(c, { f: 70, f2: 45, dur: 0.35, g: 0.25, type: 'sine', a: 0.005 });
      this.tone(c, { f: 100, dur: 1.4, g: 0.05, type: 'sawtooth', a: 0.15 });
      this.tone(c, { f: 11500, dur: 1.2, g: 0.012, type: 'sine', a: 0.3 });
      this.noise(c, { t0: 0.05, dur: 0.9, g: 0.04, f: 4000, f2: 800, q: 0.8, a: 0.05 });
    }
  },
};
['pointerdown', 'keydown'].forEach((t) => addEventListener(t, () => SFX.unlock(), { capture: true, passive: true }));
Object.assign(ACT, {
  sfx: () => { S.dev.sfx = !S.dev.sfx; LS.set('sfx', S.dev.sfx ? '1' : '0'); schedule(); if (S.dev.sfx) setTimeout(() => SFX.play('toggle', true), 30); },
});
