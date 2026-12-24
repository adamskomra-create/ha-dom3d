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
      if (m.name === 'santa') {
        const b = this.banner('Wykryto intruza przed domem');
        buzz([120, 60, 120, 60, 120]); this.beep(3, 0.28);
        for (let i = 0; i < 3; i++) { b.classList.add('flash'); await wait(140); b.classList.remove('flash'); await wait(140); }
        await wait(500); b.classList.remove('on');
      } else toast('Elfy w drodze…', { icon: 'info', ms: 1800 });
      if (!cam) { toast('Nie znaleziono kamery przed domem'); return; }
      const wasOpen = !!(Viewer.el && Viewer.eid === cam);
      if (!wasOpen) Viewer.open(cam);
      await wait(wasOpen ? 50 : 700);
      if (!Viewer.el) return;
      if (Viewer.live) { Viewer.live.stop(); Viewer.live = null; }
      Viewer.evMode = 'show';
      const media = Viewer.el.querySelector('.v-media');
      media.innerHTML = `<div class="live-el"><video id="show-video" autoplay playsinline src="${esc(clip)}"></video></div>`;
      Viewer.el.classList.remove('is-live', 'is-still', 'is-loading'); Viewer.el.classList.add('is-ev');
      Viewer.setLive(m.name === 'santa' ? 'NA ŻYWO' : 'NA ŻYWO');
      const v = document.getElementById('show-video');
      await new Promise((res) => {
        let done = false; const end = () => { if (!done) { done = true; res(); } };
        v.onended = end; v.onerror = end; setTimeout(end, 30000);
        v.muted = false; const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(end); });
      });
      if (Viewer.el && Viewer.evMode === 'show') { Viewer.load(cam); if (!wasOpen) setTimeout(() => { if (Viewer.el && Viewer.eid === cam) Viewer.close(); }, 6000); }
    } finally { this.busy = false; const b = document.getElementById('show-alert'); if (b) b.classList.remove('on'); }
  },
  async trigger(key) {
    try {
      const r = await REAL.json('api/show/' + encodeURIComponent(key), { method: 'POST' });
      if (r && r.ok === false) toast(r.error || 'Nie udało się', { icon: 'alert' });
    } catch (e) { toast(key === 'elfy' ? 'Brak filmiku Elfów (elfy.mp4)' : 'Nie udało się uruchomić', { icon: 'alert' }); }
  },
};
