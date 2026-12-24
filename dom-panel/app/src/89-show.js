// ------------------------------------------------------------------ pokaz „Mikołaj” (M) i „Elfy” (E)
// Ukryte przyciski w Ustawieniach (administrator). Serwer rozsyła polecenie do wszystkich otwartych paneli.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const Show = {
  busy: false, ac: null,
  beep(n, gap) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ac = this.ac || new AC(); if (this.ac.state === 'suspended') this.ac.resume();
      const t0 = this.ac.currentTime + 0.02;
      for (let i = 0; i < n; i++) {
        const o = this.ac.createOscillator(); const g = this.ac.createGain();
        o.type = 'square'; o.frequency.value = 1050; g.gain.setValueAtTime(0.0001, t0 + i * gap);
        g.gain.exponentialRampToValueAtTime(0.35, t0 + i * gap + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * gap + 0.17);
        o.connect(g); g.connect(this.ac.destination); o.start(t0 + i * gap); o.stop(t0 + i * gap + 0.2);
      }
    } catch (e) { /* bez dźwięku */ }
  },
  banner(text) {
    let b = document.getElementById('show-alert');
    if (!b) { b = document.createElement('div'); b.id = 'show-alert'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = `${ic('alert', 34)}<span>${esc(text)}</span>`; b.classList.add('on');
    return b;
  },
  async run(m) {
    if (this.busy) return; this.busy = true;
    const cam = gateCam(); const clip = m.clip;
    try {
      if (!cam) { toast('Nie znaleziono kamery przed domem'); return; }
      // kamera na żywo otwiera się od razu - piknięcia i 6 s pauzy lecą na normalnym obrazie
      const wasOpen = !!(Viewer.el && Viewer.eid === cam);
      if (!wasOpen) { Viewer.open(cam); await wait(900); }
      if (!Viewer.el) return;
      if (m.name === 'santa') {
        this.beep(3, 0.28); buzz([120, 60, 120, 60, 120]);
        await wait(6000);
      } else await wait(800);
      if (!Viewer.el) return;
      const media = Viewer.el.querySelector('.v-media');
      const box = document.createElement('div'); box.className = 'live-el show-ov';
      box.innerHTML = `<video id="show-video" playsinline preload="auto" src="${esc(clip)}"></video>`;
      media.appendChild(box);
      const v = box.querySelector('video');
      await new Promise((res) => {
        let done = false; const end = () => { if (!done) { done = true; res(); } };
        v.onended = end; v.onerror = end; setTimeout(end, 40000);
        // obraz na żywo zostaje pod spodem, aż filmik naprawdę ruszy (bez czarnej klatki)
        v.onplaying = () => { Viewer.evMode = 'show'; if (Viewer.live) { Viewer.live.stop(); Viewer.live = null; } };
        v.muted = false; const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(end); });
      });
      if (Viewer.el && Viewer.evMode === 'show') { Viewer.evMode = false; Viewer.load(cam); if (!wasOpen) setTimeout(() => { if (Viewer.el && Viewer.eid === cam) Viewer.close(); }, 6000); }
      else if (box.parentNode) box.remove();
    } finally { this.busy = false; }
  },
  async trigger(key) {
    try {
      const r = await REAL.json('api/show/' + encodeURIComponent(key), { method: 'POST' });
      if (r && r.ok === false) toast(r.error || 'Nie udało się', { icon: 'alert' });
    } catch (e) { toast(key === 'elfy' ? 'Brak filmiku Elfów (elfy.mp4)' : 'Nie udało się uruchomić', { icon: 'alert' }); }
  },
};
