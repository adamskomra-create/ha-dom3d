// ------------------------------------------------------------------ podgląd kamery na pełnym ekranie
// Gesty: szczypanie = zoom, dwuklik = 2,5x w tym miejscu, przesuwanie przy zoomie, w bok = następna kamera,
// w dół = zamknij, dotknięcie = pokaż/ukryj przyciski. Migawka = zrzut do HA (przy zoomie zapisuje kadr).
const CAMCACHE = {};
const SHORT = { car: 'auto', person: 'osoba', motorcycle: 'motor', bicycle: 'rower' };
const Viewer = {
  el: null, eid: null, live: null, z: { s: 1, x: 0, y: 0 }, uiT: 0, alertT: 0, clockT: 0, evMode: null,
  open(eid, opt = {}) {
    if (Saver.on) Saver.hide(true);
    if (this.el && this.eid === eid) { if (opt.bell) this.setBell(opt.bell); if (opt.alert) this.setAlert(opt.alert, opt.title); return; }
    if (this.el) this.close(true);
    this.eid = eid; this.z = { s: 1, x: 0, y: 0 }; this.evMode = null;
    const X = index(); const cams = X.cameras;
    const el = document.createElement('div'); el.className = 'viewer'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="v-stage"><div class="v-media"></div><div class="v-flash"></div><div class="v-spin">${ic('cam', 28)}<span>Łączę z kamerą…</span></div></div>
      <div class="v-top">
        <button class="v-btn" data-v="close" aria-label="Zamknij">${ic('x', 22)}</button>
        <div class="v-title"><b></b><span class="v-sub"><span class="v-live"><i></i><span>ŁĄCZĘ</span></span><span class="v-clock"></span></span></div>
        <div class="v-dots" aria-hidden="true">${cams.map((c) => `<i data-c="${esc(c)}"></i>`).join('')}</div>
        <button class="v-snd" data-v="snd" hidden aria-pressed="false" aria-label="Posłuchaj na żywo">${ic('mute', 20)}<span>Posłuchaj</span></button>
        ${document.fullscreenEnabled ? `<button class="v-btn" data-v="full" aria-label="Pełny ekran">${ic('expand', 20)}</button>` : '<span class="v-sp"></span>'}
      </div>
      <button class="v-snap-fab" data-v="snap" aria-label="Zrób zdjęcie" title="Zrób zdjęcie (spacja)">${ic('photo', 26)}</button>
      <div class="v-alert" hidden></div>
      <div class="v-ptz" hidden></div>
      ${cams.length > 1 ? `<button class="v-nav l" data-v="prev" aria-label="Poprzednia kamera">${ic('left', 28)}</button><button class="v-nav r" data-v="next" aria-label="Następna kamera">${ic('right', 28)}</button>` : ''}
      <div class="v-bottom">
        <div class="v-evs" role="list"></div>
        <div class="v-gate"></div>
        <div class="v-ctrl">
          <div class="v-zoom" role="group" aria-label="Przybliżenie"><button data-v="z1" class="on">1×</button><button data-v="z2">2×</button><button data-v="z4">4×</button></div>
          <button class="v-shutter" data-v="snap" aria-label="Zrób zrzut ekranu"><i></i></button>
          <button class="v-gal" data-v="gallery" aria-label="Zrzuty"><span class="v-gal-in">${ic('images', 22)}</span></button>
        </div>
      </div>`;
    (S.dev.style === 'crt' ? document.documentElement : document.body).appendChild(el); this.el = el;
    document.documentElement.classList.add('viewer-open');
    el.addEventListener('click', (e) => this.onClick(e));
    const stage = el.querySelector('.v-stage');
    stage.addEventListener('pointerdown', (e) => this.down(e));
    stage.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Date.now() - (this.pokeAt || 0) > 400) { this.pokeAt = Date.now(); this.poke(); } });
    stage.addEventListener('pointerup', (e) => this.up(e));
    stage.addEventListener('pointercancel', (e) => this.up(e));
    stage.addEventListener('wheel', (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); this.zoomAt(this.z.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    this.ptr = new Map();
    this.load(eid);
    this.clockT = setInterval(() => { const c = el.querySelector('.v-clock'); if (c) { const d = new Date(); c.textContent = hhmm(d) + ':' + pad(d.getSeconds()); } }, 1000);
    if (opt.bell) this.setBell(opt.bell);
    if (opt.alert) { this.setAlert(opt.alert, opt.title); SFX.play('alarm'); }
    this.poke();
    requestAnimationFrame(() => el.classList.add('show'));
    loadEvents(true); loadShots();
  },
  load(eid) {
    const el = this.el; this.eid = eid; this.evMode = null;
    if (this.live) { this.live.stop(); this.live = null; }
    el.querySelector('.v-title b').textContent = camName(eid);
    el.setAttribute('aria-label', 'Kamera ' + camName(eid));
    el.querySelectorAll('.v-dots i').forEach((d) => d.classList.toggle('on', d.dataset.c === eid));
    const media = el.querySelector('.v-media'); media.innerHTML = '';
    if (CAMCACHE[eid]) { const img = document.createElement('img'); img.src = CAMCACHE[eid]; img.className = 'v-poster'; img.alt = ''; media.appendChild(img); }
    el.classList.remove('is-live', 'is-still', 'is-ev'); el.classList.add('is-loading');
    this.setLive('ŁĄCZĘ');
    const lv = API.live(eid, (stt, q) => {
      if (this.live !== lv) return;
      el.classList.remove('is-loading');
      if (stt === 'live') { el.classList.add('is-live'); el.classList.remove('is-still'); el.classList.toggle('is-hd', q === 'hd'); this.setLive(q === 'hd' ? 'NA ŻYWO · HD' : 'NA ŻYWO'); if (q === 'hd') [300, 1500, 4000].forEach((t) => setTimeout(() => this.renderSnd(), t)); }
      else if (stt === 'still') { el.classList.add('is-still'); this.setLive('KLATKI 1/s'); }
      else this.setLive('BRAK OBRAZU');
      const p = media.querySelector('.v-poster'); if (p && stt !== 'error') p.remove();
    });
    this.live = lv; media.appendChild(lv.el); this.renderSnd();
    this.resetZoom(true);
    this.renderGate(); this.renderEvents(); this.renderPtz();
  },
  setLive(t) { const s = this.el && this.el.querySelector('.v-live span'); if (s) s.textContent = t; },
  // strzałki obrotu na pełnym ekranie dla kamery psa (gdy Frigate ma ONVIF z obrotem)
  renderPtz() {
    const box = this.el && this.el.querySelector('.v-ptz'); if (!box) return;
    const isPet = this.eid && this.eid === petCam();
    if (isPet) petPtzLoad();
    const f = (isPet && PET.ptz && PET.ptz.features) || [];
    if (!f.includes('pt') || this.evMode) { box.innerHTML = ''; box.hidden = true; return; }
    const b = (cmd, icon, label) => `<button class="pz" data-ptz="${cmd}" aria-label="${label}" title="${label}">${ic(icon, 22)}</button>`;
    box.innerHTML = `<div class="pz-cross" role="group" aria-label="Obrót kamery"><span></span>${b('MOVE_UP', 'up', 'Do góry')}<span></span>${b('MOVE_LEFT', 'left', 'W lewo')}<span></span>${b('MOVE_RIGHT', 'right', 'W prawo')}<span></span>${b('MOVE_DOWN', 'down', 'W dół')}<span></span></div>`;
    box.hidden = false;
  },
  // „Posłuchaj”: widoczne, gdy obraz na żywo niesie dźwięk z mikrofonu kamery
  renderSnd() {
    const b = this.el && this.el.querySelector('.v-snd'); if (!b) return;
    const lv = this.live; const has = !!(lv && lv.audio && lv.audio() && !this.evMode);
    b.hidden = !has; if (!has) return;
    const on = !lv.muted();
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.innerHTML = `${ic(on ? 'speaker' : 'mute', 20)}<span>${on ? 'Wycisz' : 'Posłuchaj'}</span>`;
  },
  renderGate() {
    const box = this.el.querySelector('.v-gate'); const g = garage();
    if (g && g.okk && this.eid === gateCam()) { TPL.innerHTML = slideCtl(g); box.replaceChildren(TPL.content); box.hidden = false; } else { box.innerHTML = ''; box.hidden = true; }
  },
  renderEvents() {
    const box = this.el.querySelector('.v-evs');
    const evs = (S.events || []).filter((e) => camOfEvent(e) === this.eid).slice(0, 14);
    box.innerHTML = evs.length ? `<button class="v-ev live ${this.evMode ? '' : 'on'}" data-v="live">${ic('live', 18)}<span>Na żywo</span></button>` + evs.map((e) => `<button class="v-ev ${this.evMode === e.id ? 'on' : ''}" data-v="ev" data-id="${esc(e.id)}"><img alt="" loading="lazy" src="${esc(API.eventThumb(e))}"><span>${esc(hhmm(new Date(e.start * 1000)))} · ${esc(SHORT[e.label] || OBJ[e.label] || e.label)}</span></button>`).join('') : '';
    box.hidden = !evs.length;
  },
  showEvent(id) {
    const ev = (S.events || []).find((x) => String(x.id) === String(id)); if (!ev) return;
    if (this.live) { this.live.stop(); this.live = null; }
    this.evMode = ev.id; this.resetZoom(true);
    const media = this.el.querySelector('.v-media'); const clip = API.eventClip(ev);
    media.innerHTML = clip ? `<div class="live-el"><video autoplay muted playsinline controls loop poster="${esc(API.eventSnap(ev))}" src="${esc(clip)}"></video></div>` : `<div class="live-el"><img alt="" src="${esc(API.eventSnap(ev))}"></div>`;
    this.el.classList.remove('is-live', 'is-still', 'is-loading'); this.el.classList.add('is-ev');
    this.setLive((OBJ[ev.label] || ev.label).toUpperCase() + ' · ' + rel(ev.start * 1000));
    this.renderEvents();
  },
  setAlert(text, title) {
    const a = this.el.querySelector('.v-alert');
    a.innerHTML = `${ic('bell', 18)}<span><b>${esc(title || 'Ktoś przy bramie')}</b>${text ? ' · ' + esc(text) : ''}</span><span class="v-cd"></span>`;
    a.hidden = false; this.el.classList.add('alerting'); buzz([60, 80, 60]);
    let left = this.bellSince ? 90 : 60; clearInterval(this.alertT);
    const cd = a.querySelector('.v-cd');
    this.alertT = setInterval(() => { left--; if (cd) cd.textContent = 'zamknę za ' + left + ' s'; if (left <= 0) this.close(); }, 1000);
  },
  setBell(since) { this.bellSince = since; this.renderBell(); },
  renderBell() {
    if (!this.el || !this.bellSince) return;
    let box = this.el.querySelector('.v-bell');
    if (!box) { box = document.createElement('div'); box.className = 'v-bell'; this.el.appendChild(box); }
    const d = doorbell(); const fresh = d && d.last && d.last.getTime() > this.bellSince - 15000;
    box.innerHTML = fresh ? `<button class="v-bell-in" data-v="bell">${d.foto ? `<img alt="Zdjęcie spod bramy" src="${esc(d.foto)}">` : ''}<span><b>Dzwonek · ${esc(hhmm(d.last))}</b><i>${esc(d.opis && d.opis !== 'Brak opisu' ? d.opis : 'Bez opisu')}</i></span></button>`
      : `<div class="v-bell-in wait">${ic('photo', 18)}<span><b>Dzwonek · ${esc(hhmm(new Date(this.bellSince)))}</b><i>Robię zdjęcie i sprawdzam, kto stoi przy bramie…</i></span></div>`;
  },
  stopAlert() { clearInterval(this.alertT); this.alertT = 0; const a = this.el && this.el.querySelector('.v-cd'); if (a) a.textContent = ''; },
  close(instant) {
    if (!this.el) return;
    const el = this.el; this.el = null;
    if (this.live) { this.live.stop(); this.live = null; }
    clearInterval(this.clockT); clearInterval(this.alertT); clearTimeout(this.uiT); this.bellSince = 0;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.documentElement.classList.remove('viewer-open');
    if (instant) el.remove(); else { el.classList.remove('show'); el.classList.add('hiding'); setTimeout(() => el.remove(), 260); }
    S.lastInput = Date.now(); schedule();
  },
  step(dir) {
    const cams = index().cameras; if (cams.length < 2) return;
    const i = cams.indexOf(this.eid); const n = cams[(i + dir + cams.length) % cams.length];
    const m = this.el.querySelector('.v-media'); m.style.transition = 'none'; m.style.opacity = '0';
    this.load(n); buzz(6);
    requestAnimationFrame(() => { m.style.transition = ''; m.style.opacity = ''; });
  },
  poke() {
    if (!this.el) return;
    this.el.classList.remove('hide-ui'); clearTimeout(this.uiT);
    this.uiT = setTimeout(() => { if (this.el && !this.el.classList.contains('alerting')) this.el.classList.add('hide-ui'); }, 5000);
  },
  onClick(e) {
    const b = e.target.closest('[data-v],[data-act]'); if (this.alertT) this.stopAlert();
    if (!b) return;
    this.poke();
    if (b.hasAttribute('data-act')) return; // suwak bramy obsługuje wspólny kod
    e.stopPropagation();
    const v = b.dataset.v;
    if (v !== 'snap' && !/^z\d$/.test(v)) SFX.play('tap');
    if (v === 'close') this.close();
    else if (v === 'prev') this.step(-1);
    else if (v === 'next') this.step(1);
    else if (v === 'snap') this.snap();
    else if (v === 'gallery') { this.close(); go('cams'); }
    else if (v === 'snd') { const lv = this.live; if (lv && lv.setMuted) { lv.setMuted(!lv.muted()); this.renderSnd(); } }
    else if (v === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else this.el.requestFullscreen().catch(() => toast('Pełny ekran niedostępny w tej aplikacji')); }
    else if (v === 'z1' || v === 'z2' || v === 'z4') { const r = this.el.querySelector('.v-stage').getBoundingClientRect(); const s = +v.slice(1); this.zoomAt(s, r.width / 2, r.height / 2, true, true); }
    else if (v === 'live') this.load(this.eid);
    else if (v === 'ev') this.showEvent(b.dataset.id);
    else if (v === 'bell') { this.close(); openSheet('bell'); }
  },
  key(e) {
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowRight') this.step(1);
    else if (e.key === 'ArrowLeft') this.step(-1);
    else if (e.key === ' ') { e.preventDefault(); this.snap(); }
    else if (e.key === '+' || e.key === '=') { const r = this.el.querySelector('.v-stage').getBoundingClientRect(); this.zoomAt(this.z.s * 1.5, r.width / 2, r.height / 2, true); }
    else if (e.key === '-') { const r = this.el.querySelector('.v-stage').getBoundingClientRect(); this.zoomAt(this.z.s / 1.5, r.width / 2, r.height / 2, true); }
    this.poke();
  },
  // --- zoom i przesuwanie
  apply(anim) {
    const m = this.el.querySelector('.v-media');
    m.style.transition = anim ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none';
    m.style.transform = `translate(${this.z.x}px, ${this.z.y}px) scale(${this.z.s})`;
    this.el.classList.toggle('zoomed', this.z.s > 1.02);
    this.el.querySelectorAll('.v-zoom button').forEach((b) => b.classList.toggle('on', Math.abs(+b.dataset.v.slice(1) - this.z.s) < 0.15));
  },
  bounds() { const r = this.el.querySelector('.v-stage').getBoundingClientRect(); return { w: r.width, h: r.height }; },
  clampZ() { const { w, h } = this.bounds(); const s = this.z.s; this.z.x = clamp(this.z.x, w - w * s, 0); this.z.y = clamp(this.z.y, h - h * s, 0); },
  zoomAt(s1, px, py, anim, abs) {
    s1 = clamp(s1, 1, 6); const s0 = this.z.s;
    if (Math.abs(s1 - s0) > 0.05) SFX.play('zoom', s1 > s0);
    this.z.x = px - (px - this.z.x) * (s1 / s0); this.z.y = py - (py - this.z.y) * (s1 / s0); this.z.s = s1;
    if (abs && s1 === 1) { this.z.x = 0; this.z.y = 0; }
    this.clampZ(); this.apply(anim); this.poke();
  },
  resetZoom(instant) { this.z = { s: 1, x: 0, y: 0 }; if (this.el) this.apply(!instant); },
  down(e) {
    const stage = e.currentTarget; try { stage.setPointerCapture(e.pointerId); } catch (x) { /* */ }
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: Date.now() });
    if (this.alertT) this.stopAlert();
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: this.z.s }; this.swipe = null; }
    else { this.swipe = { dx: 0, dy: 0 }; this.pan0 = { x: this.z.x, y: this.z.y }; }
  },
  move(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    const r = this.el.querySelector('.v-stage').getBoundingClientRect();
    if (this.ptr.size >= 2 && this.pinch) {
      const [a, b] = [...this.ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoomAt(this.pinch.s * d / this.pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, false);
      return;
    }
    if (!this.swipe) return;
    const dx = p.x - p.x0; const dy = p.y - p.y0; this.swipe = { dx, dy };
    if (this.z.s > 1.02) { this.z.x = this.pan0.x + dx; this.z.y = this.pan0.y + dy; this.clampZ(); this.apply(false); return; }
    const m = this.el.querySelector('.v-media');
    if (Math.abs(dy) > Math.abs(dx) && dy > 0) { m.style.transition = 'none'; m.style.transform = `translateY(${dy}px) scale(${1 - Math.min(dy, 400) / 2000})`; this.el.style.setProperty('--fade', Math.max(0.35, 1 - dy / 500)); }
    else if (Math.abs(dx) > 8 && index().cameras.length > 1) { m.style.transition = 'none'; m.style.transform = `translateX(${dx}px)`; }
  },
  up(e) {
    const p = this.ptr.get(e.pointerId); this.ptr.delete(e.pointerId);
    if (this.pinch) { if (this.ptr.size < 2) { this.pinch = null; if (this.z.s < 1.05) this.resetZoom(); } return; }
    if (!p || !this.swipe) return;
    const { dx, dy } = this.swipe; this.swipe = null; this.el.style.setProperty('--fade', 1);
    const m = this.el.querySelector('.v-media');
    const tap = Math.hypot(dx, dy) < 9 && Date.now() - p.t < 300;
    if (tap) {
      const r = this.el.querySelector('.v-stage').getBoundingClientRect(); const x = p.x - r.left; const y = p.y - r.top;
      if (this.lastTap && Date.now() - this.lastTap.t < 300 && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < 40) {
        clearTimeout(this.tapT); this.lastTap = null;
        if (this.z.s > 1.02) this.resetZoom(); else this.zoomAt(2.5, x, y, true);
        buzz(5);
      } else {
        this.lastTap = { t: Date.now(), x, y };
        const mouse = e.pointerType === 'mouse';
        clearTimeout(this.tapT); this.tapT = setTimeout(() => { if (!this.el) return; if (mouse || this.el.classList.contains('hide-ui')) this.poke(); else { this.el.classList.add('hide-ui'); clearTimeout(this.uiT); } }, 300);
      }
      return;
    }
    if (this.z.s > 1.02) return;
    if (dy > 110 && Math.abs(dy) > Math.abs(dx)) { this.close(); return; }
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) && index().cameras.length > 1) { m.style.transition = 'transform .18s ease, opacity .18s'; m.style.transform = `translateX(${dx > 0 ? 160 : -160}px)`; m.style.opacity = '0'; setTimeout(() => { if (this.el) { m.style.transform = ''; this.step(dx > 0 ? -1 : 1); } }, 170); return; }
    this.apply(true);
  },
  cropRect() {
    // widoczny kadr w ułamkach obrazu (0-1), gdy jest zoom
    if (this.z.s <= 1.05) return null;
    const media = this.live && this.live.media(); if (!media) return null;
    const nw = media.naturalWidth || media.videoWidth || media.width; const nh = media.naturalHeight || media.videoHeight || media.height;
    if (!nw || !nh) return null;
    const { w, h } = this.bounds(); const k = Math.min(w / nw, h / nh); const ox = (w - nw * k) / 2; const oy = (h - nh * k) / 2;
    const u0 = (0 - this.z.x) / this.z.s; const v0 = (0 - this.z.y) / this.z.s; const u1 = (w - this.z.x) / this.z.s; const v1 = (h - this.z.y) / this.z.s;
    const x0 = clamp((u0 - ox) / (nw * k), 0, 1); const y0 = clamp((v0 - oy) / (nh * k), 0, 1); const x1 = clamp((u1 - ox) / (nw * k), 0, 1); const y1 = clamp((v1 - oy) / (nh * k), 0, 1);
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return null;
    return { x: +x0.toFixed(4), y: +y0.toFixed(4), w: +(x1 - x0).toFixed(4), h: +(y1 - y0).toFixed(4) };
  },
  async snap() {
    if (!this.el || this.snapping) return; this.snapping = true;
    SFX.play('shutter');
    const el = this.el; const f = el.querySelector('.v-flash');
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); buzz(20);
    const sh = el.querySelector('.v-shutter'); sh.classList.add('busy'); el.classList.add('busy-snap');
    const crop = this.cropRect();
    try {
      // z odtwarzacza wideo bierzemy klatkę w pełnej rozdzielczości (to, co widać), inaczej serwer pobiera obraz z HA
      const m = this.live && this.live.media(); let blob = null;
      if (m && m.tagName === 'VIDEO' && m.videoWidth) {
        try {
          const cv = document.createElement('canvas'); cv.width = m.videoWidth; cv.height = m.videoHeight;
          cv.getContext('2d').drawImage(m, 0, 0);
          blob = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.92));
        } catch (e) { blob = null; }
      }
      const r = await API.snapshot(this.eid, crop, blob);
      S.shots = [r].concat((S.shots || []).filter((x) => x.file !== r.file));
      const g = el.querySelector('.v-gal-in');
      if (g) { g.innerHTML = `<img alt="" src="${esc(r.thumb || r.url || API.shotUrl(r.file))}">`; g.parentElement.classList.remove('pop'); void g.offsetWidth; g.parentElement.classList.add('pop'); }
      toast(crop ? 'Zapisano przybliżony kadr w HA' : 'Zapisano zrzut w HA', { icon: 'images', action: ['Udostępnij', () => shareShot(r)] });
      schedule();
    } catch (e) { toast('Nie udało się zrobić zrzutu'); }
    sh.classList.remove('busy'); el.classList.remove('busy-snap'); this.snapping = false;
  },
};
// odświeżanie kafelków kamer (tylko widoczne, tylko gdy ekran aktywny)
const camBusy = {};
async function camRefresh() {
  try {
    if (document.hidden || Saver.on || Viewer.el || !S.loaded) return;
    const imgs = Array.from(document.querySelectorAll('img[data-camimg]'));
    const vh = innerHeight;
    await Promise.all(imgs.map(async (img) => {
      const r = img.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh || !r.width) return;
      const e = img.dataset.camimg; if (camBusy[e]) return; camBusy[e] = true;
      try {
        const u = await API.camFrame(e, r.width > 500 ? 960 : 640);
        const old = CAMCACHE[e]; CAMCACHE[e] = u;
        document.querySelectorAll(`img[data-camimg="${CSS.escape(e)}"]`).forEach((x) => { x.src = u; });
        if (old && old !== u && old.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 3000);
      } catch (x) { /* kamera chwilowo niedostępna */ }
      camBusy[e] = false;
    }));
  } catch (x) { /* */ }
}
function camLoop() {
  const wait = document.documentElement.classList.contains('wide') ? 2500 : 4000;
  camRefresh().finally(() => setTimeout(camLoop, wait));
}
