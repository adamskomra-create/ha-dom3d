// ------------------------------------------------------------------ wygaszacz tabletu, nocne przyciemnianie, alert z bramy
const Saver = {
  on: false, el: null, t: 0, shiftT: 0,
  show() {
    if (this.on || Viewer.el) return;
    if (S.sheet) { S.sheet = null; schedule(); }
    this.on = true;
    const el = document.createElement('div'); el.className = 'saver'; el.setAttribute('aria-label', 'Wygaszacz - dotknij, żeby wrócić');
    el.innerHTML = '<div class="sv-in"></div><div class="sv-ctl"></div><span class="sv-hint">dotknij, żeby wrócić</span>';
    document.body.appendChild(el); this.el = el; this.ctlKey = '';
    // suwak garażu działa na wygaszaczu (przesunięcie, nie dotknięcie - żeby nie otworzyć przypadkiem); reszta ekranu budzi panel
    const stop = (e) => { if (e.target.closest('.sv-ctl .slide')) return; e.preventDefault(); e.stopPropagation(); this.hide(); };
    el.addEventListener('pointerdown', stop); el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    this.render(); this.t = setInterval(() => this.render(), 10000);
    this.shift(); this.shiftT = setInterval(() => this.shift(), 60000);
    requestAnimationFrame(() => el.classList.add('show'));
  },
  hide(instant) {
    if (!this.on) return;
    this.on = false; clearInterval(this.t); clearInterval(this.shiftT);
    const el = this.el; this.el = null; S.lastInput = Date.now();
    document.documentElement.classList.remove('saver-inv');
    S.held = Date.now() - 300;
    if (instant) el.remove(); else { el.classList.remove('show'); setTimeout(() => el.remove(), 400); SFX.play('power'); }
    schedule();
  },
  shift() { const i = this.el && this.el.querySelector('.sv-in'); if (i) i.style.transform = `translate(${Math.round(Math.random() * 40 - 20)}px, ${Math.round(Math.random() * 30 - 15)}px)`; },
  items() {
    const out = []; const g = garage(); const w = washer(); const sc = S.loaded ? school() : { kids: [] };
    if (w && w.running) out.push(['', 'wash', 'Pralka' + (w.fin ? ' skończy o ' + hhmm(w.fin) : ' pierze')]);
    if (w && w.done) out.push(['ok', 'wash', 'Pranie gotowe']);
    sc.kids.forEach((k) => {
      if (k.cur) out.push(['', 'school', k.name + ': ' + k.cur.subject + ' do ' + k.cur.end]);
      else if (k.day && k.day.count) out.push(['', 'school', k.name + ' ' + (k.isToday ? 'dziś' : (k.day.label || 'jutro')) + ' ' + (k.day.start || '') + '-' + (k.day.end || '')]);
      const x = k.exams.find((y) => y.days_left <= 1); if (x) out.push(['warn', 'alert', k.name + ': ' + (x.title || x.kind) + (x.days_left === 0 ? ' dziś' : ' jutro')]);
    });
    const ev = calDay(0).filter((e) => e.allDay || new Date(e.start) > new Date()).concat(calDay(1)).slice(0, 2);
    ev.forEach((e) => out.push(['', 'cal', (new Date(e.start).toDateString() === new Date().toDateString() ? (e.allDay ? 'Dziś' : hhmm(new Date(e.start))) : 'Jutro ' + (e.allDay ? '' : hhmm(new Date(e.start)))) + ' · ' + e.summary]));
    return out.slice(0, 5);
  },
  render() {
    if (!this.el) return;
    const d = new Date(); const w = S.loaded ? weather() : null; const out = S.loaded ? outside() : NaN; const h = S.loaded ? houseTemp() : { t: NaN };
    this.el.classList.toggle('night', S.dev.dim && isNight());
    // ciemny wygaszacz: czarny ekran (także bez jasnej obudowy telewizora w Kineskopie) i białe cyfry - zawsze albo tylko nocą
    const inv = S.dev.savDark || (S.dev.savInv && isNight());
    this.el.classList.toggle('inv', inv); document.documentElement.classList.toggle('saver-inv', inv);
    // garaż zawsze na wygaszaczu: zamknięty spokojnie, otwarty miga na czerwono (razem z czerwoną poświatą przy krawędziach ekranu)
    const g = S.loaded ? garage() : null; const gOpen = !!(g && g.okk && g.s !== 'closed');
    this.el.classList.toggle('gar-open', gOpen);
    // suwak otwierania/zamykania garażu - przebudowany tylko przy zmianie stanu i nie w trakcie przesuwania
    const ctl = this.el.querySelector('.sv-ctl');
    const ck = g && g.okk ? (!g.open || g.s === 'closing' ? 'open' : 'close') : '';
    this.el.classList.toggle('has-ctl', !!ck);
    if (ctl && ck !== this.ctlKey && !S.drag) { this.ctlKey = ck; ctl.innerHTML = ck ? slideCtl(g).replace(/Przesuń, aby (otworzyć|zamknąć)/, (m, v) => 'Przesuń, aby ' + v + ' garaż') : ''; }
    const gar = g ? `<div class="sv-gar ${gOpen ? 'open' : g.okk ? 'shut' : 'unk'}" role="status">${ic('garage', 26)}<span>${!g.okk ? 'Garaż: brak danych' : gOpen ? ({ opening: 'Garaż się otwiera', closing: 'Garaż się zamyka' }[g.s] || 'Garaż otwarty' + (g.last ? ' · ' + esc(rel(g.last)) : '') + (g.present === true ? ' · ktoś w środku' : g.present === false ? ' · nikogo w środku' : '')) : 'Garaż zamknięty' + (g.present ? ' · ktoś w środku' : '')}</span></div>` : '';
    this.el.querySelector('.sv-in').innerHTML = `<div class="sv-time">${hhmm(d)}</div><div class="sv-date">${esc(dateLine(d))}</div>
      <div class="sv-w">${Number.isFinite(out) ? `<span>${ic(w && /sun|clear/.test(w.key || '') ? (isNight() ? 'moon' : 'sun') : 'cloud', 26)}${f1(out, 0)}°${w ? ' ' + esc(w.cond) : ''}</span>` : ''}${Number.isFinite(h.t) ? `<span>${ic('home', 24)}${f1(h.t)}° w domu</span>` : ''}</div>
      ${gar}
      ${(() => { const op = S.loaded ? openings() : []; return op.length ? `<div class="sv-opens">${op.slice(0, 4).map((o) => `<div class="sv-open" role="status">${ic('door', 24)}<span>${esc(o.name)} - otwarte${o.since ? ' · ' + esc(rel(o.since)) : ''}</span></div>`).join('')}</div>` : ''; })()}
      <div class="sv-items">${this.items().map(([tone, icon, t]) => `<div class="sv-it ${tone}">${ic(icon, 20)}<span>${esc(t)}</span></div>`).join('')}</div>`;
  },
};
function idleLoop() {
  if (S.dev.saver && !(S.settings && S.settings.saver_off_until > Date.now()) && !Saver.on && !Viewer.el && S.loaded && Date.now() - S.lastInput > S.dev.saverMin * 60000) Saver.show();
  const night = S.dev.dim && isNight() && !Saver.on;
  document.documentElement.classList.toggle('dimmed', night);
  setTimeout(idleLoop, 5000);
}
const lastAlert = {};
function onStateChange(eid, prev, next) {
  if (!next) return;
  const was = prev ? prev.state : null; const now = next.state;
  // alert z bramy: Frigate wykrył osobę lub auto na kamerze przy bramie
  if (S.dev.gate && now === 'on' && was !== 'on' && /_(person|car)_occupancy$/.test(eid)) {
    const X = index(); const cam = gateCam();
    if (cam && (X.camObj[cam] || []).includes(eid) && Date.now() - (lastAlert[cam] || 0) > 90000) {
      lastAlert[cam] = Date.now();
      Viewer.open(cam, { alert: /_person_/.test(eid) ? 'osoba' : 'samochód' });
    }
  }
  // ktoś dzwoni: skrypt dzwonka ruszył albo przycisk przy bramie wysłał naciśnięcie
  const B = IDX ? IDX.bell : null;
  if (B && was && was !== now && now !== 'unavailable' && now !== 'unknown' && ((eid === B.script && now === 'on') || (eid === B.active && now === 'on') || (!B.script && B.evs.includes(eid)))) bellRing();
  if (B && eid === B.lastS && Viewer.el) Viewer.renderBell();
  if (B && (eid === B.lastS || eid === B.active || eid === B.script) && S.sheet && S.sheet.type === 'bell') schedule();
  // drzwi albo okno otwarte / zamknięte
  if (IDX && IDX.contacts && IDX.contacts.includes(eid) && was && was !== now) {
    if (Saver.on) Saver.render(); else schedule();
    if (now === 'on' && was === 'off' && !S.sheet) toast(contactName(eid) + ' - otwarte', { icon: 'door', ms: 5000 });
  }
  // pralka skończyła
  const R = IDX ? IDX.roles : null;
  if (R && eid === R.washer_state && was && was !== now && /skoncz|finish|koniec|gotow/.test(norm(now)) && !/skoncz|finish|koniec|gotow/.test(norm(was))) toast('Pranie skończone', { icon: 'wash', ms: 8000 });
  if (R && eid === R.garage && Saver.on) Saver.render();
  if (R && eid === R.garage && now === 'open' && was && was !== 'open' && was !== 'opening') SFX.play('alarm');
  if (R && eid === R.garage && now === 'opening' && was && was !== 'opening') SFX.play('alarm');
  if (R && eid === R.garage && was && was !== now && (now === 'open' || now === 'closed') && !S.sheet && !Saver.on) toast(now === 'open' ? 'Brama otwarta' : 'Brama zamknięta', { icon: 'garage' });
}
function bellRing() {
  if (Date.now() - (lastAlert.bell || 0) < 25000) return;
  lastAlert.bell = Date.now(); schedule();
  // okno z HA (browser_mod) już pokazuje kamerę na tym ekranie - wtedy tylko krótki komunikat, bez drugiego okna
  let bm = false; try { bm = !!(window.parent !== window && window.parent.browser_mod && window.parent.browser_mod.registered && sv('input_boolean.dzwonek_okno') === 'on'); } catch (e) { bm = false; }
  const cam = gateCam();
  if (S.dev.bellPop && cam && !bm) Viewer.open(cam, { alert: hhmm(new Date()), title: 'Ktoś dzwoni do bramy', bell: Date.now() });
  else { SFX.play('alarm'); buzz([60, 80, 60]); toast('Ktoś dzwoni do bramy', { icon: 'bell', ms: 12000, action: ['Pokaż', () => openSheet('bell')] }); }
}
function onStatesLoaded() { loadEvents(); setTimeout(camRefresh, 300); }
