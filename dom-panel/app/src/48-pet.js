// ------------------------------------------------------------------ Fika: pies w salonie
// Kamera z Frigate (domyślnie „salon”), obrót kamery, raport nocy: ile razy wstawała, ile się ruszała,
// najdłuższy sen, wykres ruchu co 5 minut i zdjęcia z każdego przebudzenia.
const PET = { range: LS.get('petRange', 'noc'), data: null, at: 0, key: '', loading: false, err: '', ptz: null, ptzAt: 0, moving: '' };

function petName() { return (S.settings && S.settings.pet_name) || 'Fika'; }
function petCamName() { return (S.settings && S.settings.pet_camera) || 'salon'; }
function petCam() {
  const X = index(); const n = petCamName();
  return X.cameras.find((c) => attr(c, 'camera_name') === n) || (S.states['camera.' + n] ? 'camera.' + n : null);
}

// okno czasu: „noc” = od 20:00 do 9:00 (ostatnia noc albo trwająca), „dziś” = od północy, „24 h”
function petWindow(range) {
  const now = new Date(); const d = (dd, h) => { const x = new Date(now); x.setDate(x.getDate() + dd); x.setHours(h, 0, 0, 0); return x; };
  if (range === 'dzis') return [d(0, 0), now];
  if (range === '24h') return [new Date(+now - 864e5), now];
  const h = now.getHours();
  const start = h >= 20 ? d(0, 20) : d(-1, 20);
  const end = h >= 20 ? now : new Date(Math.min(+d(0, 9), +now));
  return [start, end];
}

function petLoad(force) {
  const [a, b] = petWindow(PET.range);
  const key = PET.range + ':' + Math.floor(+a / 6e4);
  if (PET.loading || (!force && PET.key === key && Date.now() - PET.at < 120000)) return;
  PET.loading = true; PET.err = '';
  API.pet(+a / 1000, +b / 1000).then((d) => {
    PET.loading = false; PET.at = Date.now(); PET.key = key;
    if (!d || d.error) { PET.err = (d && d.error) || 'Brak danych z Frigate'; schedule(); return; }
    PET.data = d;
    // zdarzenia przebudzeń do arkusza zdjęcia/filmu
    const cam = d.cam; const extra = [];
    (d.wakes || []).forEach((w) => { if (w.ev) extra.push({ id: w.ev, camera: cam, label: w.label || 'dog', start: w.start, end: w.end, has_clip: !!w.clip, has_snapshot: true, zones: [] }); });
    (d.people || []).forEach((p) => { if (p.snap) extra.push({ id: p.id, camera: cam, label: 'person', start: p.start, end: p.end, has_clip: !!p.clip, has_snapshot: true, zones: [] }); });
    const known = new Set((S.events || []).map((e) => e.id));
    S.events = [...(S.events || []), ...extra.filter((e) => !known.has(e.id))];
    schedule();
  }).catch((e) => { PET.loading = false; PET.at = Date.now(); PET.err = String(e && e.message || e || 'błąd'); schedule(); });
}

function petPtzLoad() {
  // bez obrotu pytamy co 30 s (np. zaraz po wpisaniu loginu ONVIF), z obrotem co 5 min
  if (Date.now() - PET.ptzAt < (PET.ptz && (PET.ptz.features || []).length ? 300000 : 30000)) return;
  PET.ptzAt = Date.now();
  API.petPtz().then((p) => { PET.ptz = p; schedule(); if (Viewer.el) Viewer.renderPtz(); }).catch(() => { PET.ptz = { features: [] }; });
}

function petPtz(cmd) {
  if (!API.send) return;
  PET.moving = cmd.startsWith('MOVE_') || cmd.startsWith('ZOOM_') ? cmd : '';
  API.send({ type: 'ptz', cmd });
  if (cmd !== 'STOP') buzz(6);
}

const durTxt = (s) => {
  const m = Math.round((s || 0) / 60);
  if (m < 1) return 'mniej niż minutę';
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
};
const tHM = (ts) => hhmm(new Date(ts * 1000));

// wykres: słupki ruchu w kadrze co 5 min, pasek ruchu psa, kropki ludzi; podpisy co 2-3 godziny
function petChart(d, a, b) {
  const W = 600; const H = 130; const top = 10; const base = 92; const t0 = +a / 1000; const t1 = Math.max(+b / 1000, t0 + 60);
  const x = (t) => Math.max(0, Math.min(W, ((t - t0) / (t1 - t0)) * W));
  const bw = Math.max(1.2, (300 / (t1 - t0)) * W - 1);
  const bars = (d.motion || []).filter(([t]) => t >= t0 && t < t1).map(([t, m]) => m > 0 ? `<rect x="${x(t).toFixed(1)}" y="${(base - (m / 100) * (base - top)).toFixed(1)}" width="${bw.toFixed(1)}" height="${((m / 100) * (base - top)).toFixed(1)}" rx="1" class="pc-m"/>` : '').join('');
  const segs = (d.segs || []).map(([s, e]) => `<rect x="${x(s).toFixed(1)}" y="${base + 6}" width="${Math.max(2, x(e) - x(s)).toFixed(1)}" height="10" rx="3" class="pc-d"/>`).join('');
  const ppl = (d.people || []).map((p) => `<circle cx="${x(p.start).toFixed(1)}" cy="${base + 24}" r="3.5" class="pc-p"/>`).join('');
  const span = (t1 - t0) / 3600; const step = span > 16 ? 4 : span > 8 ? 2 : 1;
  const lines = []; const labels = []; const first = new Date(t0 * 1000); first.setMinutes(0, 0, 0); first.setHours(first.getHours() + 1);
  for (let t = +first / 1000; t < t1; t += 3600) {
    const h = new Date(t * 1000).getHours(); if (h % step) continue;
    lines.push(`<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${top}" y2="${base}" class="pc-g"/>`);
    labels.push(`<span style="left:${((x(t) / W) * 100).toFixed(2)}%">${pad(h)}:00</span>`);
  }
  // podpisy godzin w HTML - tekst w rozciągniętym SVG byłby zniekształcony
  return `<div class="pet-chart-w"><svg class="pet-chart" viewBox="0 0 ${W} ${H - 14}" preserveAspectRatio="none" role="img" aria-label="Ruch w salonie w wybranym okresie">
    ${lines.join('')}<line x1="0" x2="${W}" y1="${base}" y2="${base}" class="pc-b"/>${bars}${segs}${ppl}</svg><div class="pc-x">${labels.join('')}</div></div>
    <div class="pet-leg"><span><i class="lg-m"></i>ruch w kadrze</span><span><i class="lg-d"></i>${esc(petName())} się rusza</span><span><i class="lg-p"></i>ktoś w salonie</span></div>`;
}

// pierścień sterowania: krótkie dotknięcie = mały krok (serwer zatrzymuje po 350 ms), przytrzymanie = ruch do puszczenia
function ptzRing(size) {
  const w = (cmd, rot, label) => `<button class="pr-w" data-ptz="${cmd}" style="--r:${rot}deg" aria-label="${label}" title="${label}"><span>${ic('up', 22)}</span></button>`;
  return `<div class="ptz-ring ${size || ''}" role="group" aria-label="Obrót kamery: dotknij - mały krok, przytrzymaj - obrót">
    ${w('MOVE_UP', 0, 'Do góry')}${w('MOVE_RIGHT', 90, 'W prawo')}${w('MOVE_DOWN', 180, 'W dół')}${w('MOVE_LEFT', 270, 'W lewo')}
    <span class="pr-c">${ic('cam', 18)}</span></div>`;
}

function petPad() {
  const p = PET.ptz; if (!p) return '';
  const f = p.features || [];
  if (!f.length) {
    return S.me.admin ? `<p class="hint">${ic('info', 16)}Obrót kamery: we Frigate wejdź w Ustawienia → Ustawienia Kamery → Salon → ONVIF i wpisz login i hasło konta kamery. Wtedy pojawi się tu sterowanie.</p>` : '';
  }
  const b = (cmd, icon, label) => `<button class="pz" data-ptz="${cmd}" aria-label="${label}" title="${label}">${ic(icon, 22)}</button>`;
  const zoom = f.includes('zoom') ? `<div class="pz-z">${b('ZOOM_IN', 'plus', 'Przybliż')}${b('ZOOM_OUT', 'minus', 'Oddal')}</div>` : '';
  const presets = (p.presets || []).length ? `<div class="pz-pre">${p.presets.slice(0, 6).map((n) => `<button class="tag-btn" data-act="ptzpre:${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '';
  return `<div class="pz-pad">${ptzRing()}${zoom}</div><p class="pz-tip">Dotknij - mały krok · przytrzymaj - obrót</p>${presets}`;
}

function viewPet(wide) {
  const cam = petCam(); const name = petName();
  if (!cam) return `<div class="view pet">${viewHead(name)}${empty('Nie widzę kamery „' + petCamName() + '” z Frigate w Home Assistant.', 'cam')}</div>`;
  petLoad(); petPtzLoad();
  const d = PET.data; const [a, b] = petWindow(PET.range);
  const stateTxt = !d ? '' : d.state === 'rusza się' ? 'teraz się rusza' : d.state === 'odpoczywa' ? 'teraz odpoczywa' : (d.last ? 'ostatni ruch ' + tHM(d.last) : 'nie widać jej w kadrze');
  const wakes = d ? d.wakes || [] : [];
  const nightish = PET.range === 'noc';
  const stat = (v, l, cls) => `<div class="ps ${cls || ''}"><b>${v}</b><span>${l}</span></div>`;
  const stats = d ? `<div class="pet-stats">
      ${stat(wakes.length, nightish ? plural(wakes.length, 'raz wstała', 'razy wstawała', 'razy wstawała') : plural(wakes.length, 'pobudka', 'pobudki', 'pobudek'), wakes.length > 3 ? 'warn' : '')}
      ${stat(esc(durTxt(d.active_s)), 'w ruchu')}
      ${stat(esc(durTxt(d.longest_rest_s)), 'najdłuższy spokój')}
      ${stat(d.people && d.people.length ? d.people.length : '0', plural((d.people || []).length, 'wizyta człowieka', 'wizyty ludzi', 'wizyt ludzi'))}
    </div>` : '';
  const list = wakes.length ? `<div class="pet-wakes">${wakes.slice().reverse().map((w) => `<button class="pw" ${w.ev ? `data-act="event:${esc(w.ev)}"` : 'disabled'}>
      ${w.ev ? `<img loading="lazy" alt="" src="${esc(API.eventThumb({ id: w.ev, camera: d.cam }))}">` : `<span class="pw-ni">${ic('paw', 22)}</span>`}
      <span><b>${tHM(w.start)}${w.end - w.start >= 60 ? '–' + tHM(w.end) : ''}</b><span class="sub">${esc(durTxt(w.end - w.start))} w ruchu</span></span></button>`).join('')}</div>`
    : d ? `<p class="muted">${d.seen ? 'Bez przebudzeń - spała spokojnie' + (d.evening ? ' (wieczorem ruszała się do ' + tHM(d.evening[1]) + ')' : '') + '.' : 'Frigate nie wykrył jeszcze psa w tym okresie. Wykres pokazuje sam ruch w kadrze.'}</p>` : '';
  const head = PET.range === 'noc' ? `Noc ${hhmm(a)}–${hhmm(b)}` : PET.range === 'dzis' ? 'Dziś od północy' : 'Ostatnia doba';
  return `<div class="view pet">${viewHead(esc(name), stateTxt ? esc(name) + ' ' + esc(stateTxt) : 'kamera w salonie')}
    <div class="pet-grid">
      <section class="card pet-cam">${camTile(cam, true)}${petPad()}</section>
      <section class="card pet-night"><div class="w-h">${ic('moon', 18)}<span>${esc(head)}</span>${seg([['noc', 'Noc'], ['dzis', 'Dziś'], ['24h', 'Doba']], PET.range, 'petr:', 'Okres')}</div>
        ${PET.err && !d ? `<p class="badc">${esc(PET.err)}</p>` : !d ? '<p class="muted">Liczę…</p>' : `${stats}${petChart(d, a, b)}`}
      </section>
      <section class="card pet-list"><div class="w-h">${ic('paw', 18)}<span>${nightish ? 'Przebudzenia' : 'Ruch'}</span>${d && d.first ? `<span class="sub">pierwszy ruch ${tHM(d.first)}</span>` : ''}</div>${list}</section>
    </div></div>`;
}

// dotknięcie krótsze niż 220 ms = krok (ruch + STOP po stronie serwera), dłuższe = ruch do puszczenia palca
const PTZP = { b: null, cmd: '', t: 0, hold: false, timer: 0 };
function ptzEnd(cancel) {
  if (!PTZP.b) return;
  clearTimeout(PTZP.timer); PTZP.b.classList.remove('on');
  if (PTZP.hold) petPtz('STOP');
  else if (!cancel) { API.send({ type: 'ptz', cmd: PTZP.cmd, ms: 350 }); buzz(6); }
  PTZP.b = null; PTZP.hold = false;
}
document.addEventListener('pointerdown', (e) => {
  const b = e.target && e.target.closest && e.target.closest('[data-ptz]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* bez przechwycenia */ }
  if (PTZP.b) ptzEnd(true);
  PTZP.b = b; PTZP.cmd = b.dataset.ptz; PTZP.t = Date.now(); PTZP.hold = false; b.classList.add('on');
  PTZP.timer = setTimeout(() => { if (PTZP.b === b) { PTZP.hold = true; petPtz(PTZP.cmd); } }, 220);
}, true);
document.addEventListener('pointerup', () => ptzEnd(false), true);
document.addEventListener('pointercancel', () => ptzEnd(true), true);
document.addEventListener('contextmenu', (e) => { if (e.target && e.target.closest && e.target.closest('[data-ptz]')) e.preventDefault(); });
setInterval(() => { if (S.view === 'fika' && !document.hidden) petLoad(); }, 60000);
