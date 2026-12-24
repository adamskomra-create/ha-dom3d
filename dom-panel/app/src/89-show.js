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
  // komunikat głosowy: plik mp3 z TTS Home Assistanta (polski), potem synteza przeglądarki, na końcu piknięcia
  async say(text) {
    try {
      const au = new Audio('api/show-audio?v=1'); au.volume = 1;
      await au.play(); return true;
    } catch (e) { /* blokada lub brak pliku */ }
    try {
      const ss = window.speechSynthesis; if (ss && window.SpeechSynthesisUtterance) {
        ss.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'pl-PL'; u.rate = 1.05;
        const pl = ss.getVoices().find((v) => /^pl/i.test(v.lang)); if (pl) u.voice = pl;
        ss.speak(u); return true;
      }
    } catch (e) { /* dalej */ }
    return false;
  },
  banner(text) {
    let b = document.getElementById('show-alert');
    if (!b) { b = document.createElement('div'); b.id = 'show-alert'; b.setAttribute('role', 'alert'); document.body.appendChild(b); }
    b.innerHTML = `${ic('alert', 34)}<span>${esc(text)}</span>`; b.classList.add('on');
    return b;
  },
  async run(m) {
    if (this.busy) return; this.busy = true;
    const cam = gateCam(); const clip = m.clip; let ov = null; let timer = 0;
    try {
      if (!cam) { toast('Nie znaleziono kamery przed domem'); return; }
      const santa = m.name === 'santa';
      if (Viewer.el) Viewer.close();
      // 1) komunikat + piknięcia na tablecie (bez głosu na Nest)
      if (santa) { this.banner('UWAGA! Intruz przed domem'); buzz([120, 60, 120, 60, 120]); this.say('Uwaga! Wykryto intruza przed domem').then((ok) => { if (!ok) this.beep(3, 0.28); }); }
      // 2) mały podgląd: film wchodzi na kafelek kamery przed domem
      if (S.view !== 'home' && S.view !== 'cams') { go('home'); await wait(700); }
      let tile = document.querySelector('.cam-tile[data-e="' + cam + '"]');
      await wait(santa ? 1800 : 300);
      tile = document.querySelector('.cam-tile[data-e="' + cam + '"]');
      ov = document.createElement('div'); ov.className = 'show-ov small';
      ov.innerHTML = `<video id="show-video" playsinline preload="auto" muted src="${esc(clip)}"></video>`;
      document.body.appendChild(ov);
      const place = (r) => { ov.style.left = r.left + 'px'; ov.style.top = r.top + 'px'; ov.style.width = r.width + 'px'; ov.style.height = r.height + 'px'; };
      if (tile) { tile.scrollIntoView({ block: 'center' }); place(tile.getBoundingClientRect()); } else place({ left: innerWidth * 0.3, top: innerHeight * 0.3, width: innerWidth * 0.4, height: innerHeight * 0.4 });
      const v = ov.querySelector('video');
      const ended = new Promise((res) => { v.onended = res; v.onerror = res; timer = setTimeout(res, 40000); });
      v.muted = true; await v.play().catch(() => {});
      // 3) po kilku sekundach podglądu - powiększenie na cały ekran
      await Promise.race([ended, wait(1000)]);
      if (!v.ended) {
        ov.classList.remove('small'); ov.classList.add('full');
        ov.style.left = '0px'; ov.style.top = '0px'; ov.style.width = '100vw'; ov.style.height = '100vh';
        const bn = document.getElementById('show-alert'); if (bn) bn.classList.remove('on');
        try { v.muted = false; await v.play(); } catch (e) { v.muted = true; v.play().catch(() => {}); }
        await ended;
      }
    } finally {
      clearTimeout(timer);
      if (ov) { ov.style.opacity = '0'; const o = ov; setTimeout(() => o.remove(), 500); }
      const b = document.getElementById('show-alert'); if (b) b.classList.remove('on');
      this.busy = false;
    }
  },
  async trigger(key) {
    try {
      const r = await REAL.json('api/show/' + encodeURIComponent(key), { method: 'POST' });
      if (r && r.ok === false) toast(r.error || 'Nie udało się', { icon: 'alert' });
    } catch (e) { toast(key === 'elfy' ? 'Brak filmiku Elfów (elfy.mp4)' : 'Nie udało się uruchomić', { icon: 'alert' }); }
  },
};
