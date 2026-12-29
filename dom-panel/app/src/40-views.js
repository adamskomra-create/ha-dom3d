// ------------------------------------------------------------------ układ: tablet (Tesla) i telefon (Apple)
function greet() { const h = new Date().getHours(); return h < 5 ? 'Dobranoc' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór'; }
function dateLine(d = new Date()) { return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
function topBar() {
  const X = index(); const w = weather(); const out = outside(); const iss = issues();
  const people = X.persons.map((p) => { const home = sv(p) === 'home'; const n = fname(p); return `<span class="av ${home ? '' : 'away'}" title="${esc(n)}: ${home ? 'w domu' : 'poza domem'}" aria-label="${esc(n)}: ${home ? 'w domu' : 'poza domem'}">${esc(n.slice(0, 1).toUpperCase())}</span>`; }).join('');
  const d = new Date();
  return `<header class="top">
    <div class="tb-l">${HAK.inHA() ? `<button class="tb-side tb-full ${HAK.want() ? 'on' : ''}" data-act="haFull" aria-pressed="${HAK.want()}" aria-label="${HAK.want() ? 'Zakończ pełny ekran' : 'Pełny ekran'}" title="${HAK.want() ? 'Zakończ pełny ekran' : 'Pełny ekran'}">${ic(HAK.want() ? 'shrink' : 'expand', 18)}</button>` : ''}${HAK.active() ? `<button class="tb-side tb-ha" data-act="haMenu" aria-label="Menu Home Assistant" title="Menu Home Assistant">${ic('menu', 18)}</button>` : ''}<button class="tb-side ${S.dev.sideOff ? '' : 'on'}" data-act="sidebar" aria-pressed="${!S.dev.sideOff}" aria-label="${S.dev.sideOff ? 'Pokaż' : 'Ukryj'} lewą kolumnę" title="${S.dev.sideOff ? 'Pokaż' : 'Ukryj'} lewą kolumnę">${ic('sidebar', 18)}</button><b class="tb-time">${hhmm(d)}</b><span>${esc(dateLine(d))}</span><span class="crumb">Dom / ${esc(S.view === 'home' ? 'Przegląd' : (VIEWS.find((v) => v[0] === S.view) || VIEWS[0])[1])}</span></div>
    <div class="tb-c">${iss.slice(0, 2).map((x) => `<button class="pill ${x.lv}" ${x.act ? `data-act="${esc(x.act)}"` : ''}>${ic(x.icon, 16)}<span>${esc(x.t)}</span></button>`).join('')}</div>
    <div class="tb-r">${Number.isFinite(out) ? `<span class="tb-w">${ic(w && /sun|clear/.test(w.key || '') ? (isNight() ? 'moon' : 'sun') : 'cloud', 18)}${f1(out, 0)}°${w ? ' · ' + esc(w.cond) : ''}</span>` : ''}<span class="avs">${people}</span>
      ${darkNow() ? `<button class="tb-btn tb-mode" data-act="theme:light" aria-label="Tryb jasny" title="Tryb jasny">${ic('sun', 20)}</button>` : `<button class="tb-btn tb-mode" data-act="theme:dark" aria-label="Tryb ciemny" title="Tryb ciemny">${ic('moon', 20)}</button>`}<button class="tb-btn" data-act="go:settings" aria-label="Ustawienia">${ic('gear', 20)}</button></div>
  </header>`;
}
// lewa kolumna: pogoda teraz i na kilka dni, kto jest w domu, najbliższe wydarzenia z kalendarzy
function sideInfo() {
  const X = index(); const w = weather(); const out = outside(); const now = new Date();
  const dayLbl = (d) => { const t = new Date(); t.setHours(0, 0, 0, 0); const k = Math.round((new Date(d).setHours(0, 0, 0, 0) - t) / 864e5); return k === 0 ? 'Dziś' : k === 1 ? 'Jutro' : DAYS3[d.getDay()]; };
  const fc = (S.fc || []).filter((f) => f.datetime && new Date(f.datetime).setHours(23, 59) >= now).slice(0, 5);
  const wx = w ? `<section class="si si-wx" aria-label="Pogoda">
      <div class="si-now">${ic(WX_IC[w.key] || 'cloud', 34)}<div><b>${Number.isFinite(out) ? f1(out, 0) : '–'}°</b><span>${esc(w.cond)}</span></div></div>
      ${fc.length ? `<div class="si-days">${fc.map((f) => { const d = new Date(f.datetime); const p = Number.isFinite(f.precipitation_probability) ? f.precipitation_probability : null;
        return `<div class="si-d" title="${esc(dateLine(d))}: ${esc(WEATHER[f.condition] || f.condition || '')}"><span>${esc(dayLbl(d))}</span>${ic(WX_IC[f.condition] || 'cloud', 22)}<b>${Number.isFinite(f.temperature) ? Math.round(f.temperature) + '°' : '–'}</b><i>${Number.isFinite(f.templow) ? Math.round(f.templow) + '°' : ''}</i>${p !== null && p >= 30 ? `<small>${p}%</small>` : ''}</div>`; }).join('')}</div>` : ''}
    </section>` : '';
  const ppl = X.persons.map((p) => {
    const s = sv(p); const home = s === 'home'; const n = fname(p); const pic = attr(p, 'entity_picture');
    const where = home ? 'w domu' : s === 'not_home' ? 'poza domem' : (fname('zone.' + s) !== 'zone.' + s ? fname('zone.' + s) : s.replace(/_/g, ' '));
    return `<div class="pp ${home ? 'home' : 'away'}"><span class="pp-av">${pic && !API.demo ? `<img alt="" src="${esc(pic)}">` : esc(n.slice(0, 1).toUpperCase())}</span><span class="pp-t"><b>${esc(n)}</b><i>${esc(where)}</i></span></div>`;
  });
  const who = ppl.length ? `<section class="si si-who" aria-label="Domownicy"><h3>Domownicy <span>${X.persons.filter((p) => sv(p) === 'home').length} z ${X.persons.length} w domu</span></h3><div class="si-who-b"><div class="si-ppl">${ppl.join('')}</div>${siTree()}</div></section>` : '';
  const evs = (S.cal || []).filter((e) => e.start && new Date(e.end || e.start) > now).slice(0, 4);
  const cal = `<section class="si si-cal" aria-label="Kalendarz"><h3>Najbliżej</h3>${evs.length ? `<div class="si-evs">${evs.map((e) => {
      const d = new Date(e.start); const lbl = dayLbl(d);
      return `<div class="si-ev"><span class="si-when"><b>${esc(lbl === 'Dziś' || lbl === 'Jutro' ? lbl : lbl + ' ' + d.getDate() + '.' + pad(d.getMonth() + 1))}</b><i>${e.allDay ? 'cały dzień' : esc(hhmm(d))}</i></span><span class="si-what"><b>${esc(e.summary || 'Wydarzenie')}</b><i>${esc(e.name || '')}</i></span></div>`;
    }).join('')}</div>` : '<p class="muted">Nic w najbliższych dniach.</p>'}</section>`;
  return `<div class="side-info">${wx}${who}${cal}</div>`;
}
function sideHero() {
  const h = houseTemp(); const out = outside(); const iss = issues(); const on = lightsOn().length; const g = garage();
  const status = iss.length ? `<button class="status ${iss[0].lv}" ${iss[0].act ? `data-act="${esc(iss[0].act)}"` : ''}>${ic(iss[0].icon, 16)}<span>${esc(iss[0].t)}</span></button>` : `<span class="status ok">${ic('check', 16)}<span>Wszystko w porządku</span></span>`;
  const sc = scenes();
  return `<aside class="side">
    <div class="side-head">
      <div class="tbig" aria-label="W domu ${f1(h.t)} stopni">${Number.isFinite(h.t) ? f1(h.t) : '–'}<sup>°</sup></div>
      <div class="tsub">w domu${Number.isFinite(out) ? ` · ${f1(out, 0)}° na zewnątrz` : ''}</div>
      ${status}
    </div>
    ${S.dev.side === 'house' ? hero(false) : sideInfo()}
    ${quickRow(`      <button class="qb ${on ? 'on' : ''}" data-act="allOff" ${on ? '' : 'disabled'}><span class="qi">${ic('bulb', 24)}</span><span>${on ? 'Wyłącz ' + on : 'Światła wył.'}</span></button>
      ${g ? `<button class="qb ${g.open ? 'warn' : ''}" data-act="gate"><span class="qi">${ic('garage', 24)}</span><span>Brama</span></button>` : ''}
      ${index().bell ? `<button class="qb ${doorbellFresh() ? 'warn' : ''}" data-act="sheet:bell"><span class="qi">${ic('bell', 24)}</span><span>Dzwonek</span></button>` : ''}
      ${sc.slice(0, 2).map(([k, label, icon]) => `<button class="qb" data-act="sheet:${k}"><span class="qi">${ic(icon, 24)}</span><span>${esc(label)}</span></button>`).join('')}`)}
  </aside>`;
}
function dock() {
  const t = heatTarget();
  const apps = VIEWS.filter((v) => v[0] !== 'settings' && (!v[3] || S.me.admin));
  return `<nav class="dock" aria-label="Widoki">
    <div class="dock-cl">${t ? `<button class="dk-arr" data-act="tgt:-1" aria-label="Obniż cel ogrzewania">${ic('left', 26)}</button>
      <button class="dk-t" data-act="go:climate"><b>${f1(t.val)}°</b><span>ogrzewanie</span></button>
      <button class="dk-arr" data-act="tgt:1" aria-label="Podnieś cel ogrzewania">${ic('right', 26)}</button>` : ''}</div>
    <div class="dock-apps">${apps.map(([v, label, icon]) => `<button class="dk ${S.view === v ? 'on' : ''}" data-act="go:${v}" aria-current="${S.view === v ? 'page' : 'false'}">${ic(icon, 26)}<span>${esc(label)}</span>${v === 'cams' && anyDetect() ? '<i class="badge"></i>' : ''}${v === 'school' && school().unread > 0 ? '<i class="badge"></i>' : ''}</button>`).join('')}</div>
    <div class="dock-r"><button class="dk ${S.view === 'settings' ? 'on' : ''}" data-act="go:settings" aria-label="Ustawienia">${ic('gear', 24)}</button></div>
  </nav>`;
}
function tabBar() {
  const main = ['home', 'cams', 'lights', 'climate'];
  const more = !main.includes(S.view);
  return `<nav class="tabbar" aria-label="Widoki">${main.map((v) => { const x = VIEWS.find((z) => z[0] === v); return `<button class="tab ${S.view === v ? 'on' : ''}" data-act="go:${v}" aria-current="${S.view === v ? 'page' : 'false'}">${ic(x[2], 24)}<span>${x[1]}</span>${v === 'cams' && anyDetect() ? '<i class="badge"></i>' : ''}</button>`; }).join('')}
    <button class="tab ${more ? 'on' : ''}" data-act="sheet:more">${ic('grid', 24)}<span>${more ? esc((VIEWS.find((z) => z[0] === S.view) || [, 'Więcej'])[1]) : 'Więcej'}</span>${school().unread > 0 ? '<i class="badge"></i>' : ''}</button></nav>`;
}
function anyDetect() { const X = index(); return Object.values(X.camObj).some((l) => l.some((e) => sv(e) === 'on')); }
function layout() {
  const V = vp(); const wide = V.w >= 900 && V.h >= 560;
  document.documentElement.classList.toggle('wide', wide);
  if (!S.loaded) return `<div class="boot"><div class="boot-in">${ic('home', 34)}<b>Dom</b><span>${S.connected ? 'Wczytuję dom…' : 'Łączę z domem…'}</span></div></div>`;
  const v = viewHtml(wide);
  if (wide) return `${topBar()}${S.dev.sideOff ? '' : sideHero()}<main id="main" class="main" data-view="${S.view}">${v}</main>${dock()}`;
  return `<main id="main" class="main phone" data-view="${S.view}">${v}</main>${tabBar()}`;
}
function viewHtml(wide) {
  switch (S.view) {
    case 'cams': return viewCams(wide);
    case 'lights': return viewLights(wide);
    case 'climate': return viewClimate(wide);
    case 'heat': return viewHeat(wide);
    case 'energy': return viewEnergy(wide);
    case 'school': return viewSchool(wide);
    case 'fika': return viewPet(wide);
    case 'media': return viewMedia(wide);
    case 'system': return S.me.admin ? viewSystem(wide) : viewHome(wide);
    case 'settings': return viewSettings(wide);
    default: return viewHome(wide);
  }
}

// ------------------------------------------------------------------ Dom
function viewHome(wide) {
  const X = index(); const cams = X.cameras;
  const iss = issues();
  const head = wide ? `<header class="vh"><div><h1>${greet()}</h1></div></header>${statusChips()}`
    : `<header class="lt"><div><span class="eyebrow">${esc(dateLine())} · ${hhmm(new Date())}</span><h1>Dom</h1></div><div class="lt-bs">${darkNow() ? `<button class="lt-btn tb-mode" data-act="theme:light" aria-label="Tryb jasny" title="Tryb jasny">${ic('sun', 22)}</button>` : `<button class="lt-btn tb-mode" data-act="theme:dark" aria-label="Tryb ciemny" title="Tryb ciemny">${ic('moon', 22)}</button>`}<button class="lt-btn" data-act="go:settings" aria-label="Ustawienia">${ic('gear', 22)}</button></div></header>
       ${iss.length ? `<button class="banner ${iss[0].lv}" ${iss[0].act ? `data-act="${esc(iss[0].act)}"` : ''}>${ic(iss[0].icon, 18)}<span>${esc(iss[0].t)}</span>${ic('right', 16)}</button>` : ''}
       ${statusChips()}
       <section class="card hero-card"><div class="hc-t"><div><b class="hc-big">${f1(houseTemp().t)}°</b><span>w domu · ${f1(outside(), 0)}° na zewnątrz</span></div></div>${hero(true)}
       ${quickRow(quickBtns())}</section>`;
  const slots = camSlots(); const nTiles = Math.min(cams.length + slots.length, wide ? 3 : 4);
  const tiles = [...cams.map((c, i) => camTile(c, !wide && i === 0)), ...slots.map(slotTile)].slice(0, nTiles);
  const camsHtml = tiles.length ? `<section class="w-cams ${tiles.length === 1 ? 'one' : ''} ${wide && tiles.length === 3 ? 'three' : ''}">${tiles.join('')}</section>` : '';
  return `<div class="view home">${head}
    ${camsHtml}
    <div class="widgets">
      ${wClimate()}${wWasher()}${wVacuum()}${wXbox()}${wPlugs()}
      ${wLightsOn()}
      ${wMusic()}
      ${wMedia()}
      ${wSchool()}
      ${wEnergy()}${wCalendar()}
    </div></div>`;
}
// więcej niż 5 przycisków: na wąskim ekranie dwa rzędy po 3
function quickRow(html) { const n = (html.match(/class="qb[ "]/g) || []).length; return `<div class="quick${n > 5 ? ' many' : ''}">${html}</div>`; }
function quickBtns() {
  const on = lightsOn().length; const g = garage();
  return `<button class="qb ${on ? 'on' : ''}" data-act="allOff" ${on ? '' : 'disabled'}><span class="qi">${ic('bulb', 22)}</span><span>${on ? 'Wyłącz ' + on : 'Wyłączone'}</span></button>
    ${g ? `<button class="qb ${g.open ? 'warn' : ''}" data-act="gate"><span class="qi">${ic('garage', 22)}</span><span>Brama</span></button>` : ''}
    ${index().bell ? `<button class="qb ${doorbellFresh() ? 'warn' : ''}" data-act="sheet:bell"><span class="qi">${ic('bell', 22)}</span><span>Dzwonek</span></button>` : ''}
    ${scenes().slice(0, 2).map(([k, label, icon]) => `<button class="qb" data-act="sheet:${k}"><span class="qi">${ic(icon, 22)}</span><span>${esc(label)}</span></button>`).join('')}`;
}
function wClimate() {
  const t = heatTarget(); const h = houseTemp(); const R = index().roles;
  const comp = R.hp_compressor ? sv(R.hp_compressor) === 'on' : null;
  const pw = R.hp_power ? num(R.hp_power) : NaN;
  const mode = R.heat_mode ? sv(R.heat_mode) : null;
  return `<section class="card w-climate" data-act="go:climate">
    <div class="w-h">${ic('therm', 18)}<span>Klimat</span>${comp !== null ? `<span class="tag ${comp ? 'heat' : ''}">${comp ? ic('fan', 14, 'spin') + 'pompa pracuje' : 'pompa stoi'}</span>` : ''}</div>
    <div class="w-climate-b"><div><b class="big">${f1(h.t)}°</b><span class="sub">${mode ? esc(mode) : 'w domu'}${Number.isFinite(pw) && comp ? ' · ' + f1(unit(R.hp_power) === 'W' ? pw / 1000 : pw) + ' kW' : ''}</span></div>
    ${t ? `<div class="stepper" data-stop><button data-act="tgt:-1" aria-label="Obniż cel">${ic('minus', 20)}</button><div><span>cel</span><b>${f1(t.val)}°</b></div><button data-act="tgt:1" aria-label="Podnieś cel">${ic('plus', 20)}</button></div>` : ''}</div>
  </section>`;
}
function wWasher() {
  const w = washer(); if (!w) return ''; const hc = washerHC();
  const p = w.running ? (Number.isFinite(w.prog) ? w.prog : 50) : (w.done ? 100 : 0);
  return `<section class="card w-wash ${w.running ? 'run' : ''} ${w.done ? 'done' : ''}" data-act="washer">
    <div class="w-h">${ic('wash', 18)}<span>Pralka</span></div>
    <div class="w-wash-b">${ring(p, 58, 6)}<div><b>${w.running ? (w.left !== null ? dur(w.left) : 'pierze') : esc(w.label.charAt(0).toUpperCase() + w.label.slice(1))}</b>
      <span class="sub">${w.running ? (w.fin ? 'koniec o ' + hhmm(w.fin) : esc(w.label)) : w.done ? 'skończyła ' + esc(rel(w.since)) : /opozn|delayed/.test(norm(w.label)) ? 'czeka na opóźniony start' : /pauz/.test(norm(w.label)) ? 'wstrzymana' : 'nic się nie pierze'}</span>
      ${hc.prog && ok(hc.prog) ? `<span class="sub">${esc(sv(hc.prog))}${hc.door && ok(hc.door) ? ' · drzwi ' + esc(DOOR_PL[sv(hc.door)] || sv(hc.door)) : ''}</span>` : ''}</div></div>
    ${washBtns(w, hc, false)}
  </section>`;
}
// pulpit: wszystkie światła ze wszystkich pięter (zapalone i zgaszone), stała kolejność: piętro, pokój, nazwa.
// Przy dużej liczbie świateł pierwszeństwo mają zapalone i zgaszone w ostatnich 2 h.
const LIGHT_KEEP = 2 * 3600e3; const HOME_LIGHTS_MAX = 12;
function homeLights() {
  const X = index(); const now = Date.now();
  const roomOf = {}; X.rooms.forEach((r) => r.lights.forEach((e) => { roomOf[e] = r; }));
  const fIdx = (r) => { const i = r ? X.floors.findIndex((f) => f.id === r.floor) : -1; return i < 0 ? 99 : i; };
  const offAt = (e) => { const s = st(e); return s && s.last_changed ? new Date(s.last_changed).getTime() : 0; };
  const all = X.lights.filter((e) => roomOf[e] || ok(e));
  const rank = (e) => (sv(e) === 'on' ? 0 : now - offAt(e) < LIGHT_KEEP ? 1 : ok(e) ? 2 : 3);
  let pick = all;
  if (all.length > HOME_LIGHTS_MAX) pick = all.slice().sort((a, b) => rank(a) - rank(b) || offAt(b) - offAt(a)).slice(0, HOME_LIGHTS_MAX);
  const key = (e) => { const r = roomOf[e]; return [fIdx(r), r ? r.name : '', fname(e)]; };
  pick = pick.slice().sort((a, b) => { const A = key(a); const B = key(b); return A[0] - B[0] || A[1].localeCompare(B[1], 'pl') || A[2].localeCompare(B[2], 'pl'); });
  return { on: lightsOn(), pick, more: all.length - pick.length, areaName: (e) => (roomOf[e] ? roomOf[e].name : '') };
}
function wLightsOn() {
  const { on, pick, more, areaName } = homeLights();
  return `<section class="card w-lights span2">
    <div class="w-h">${ic('bulb', 18)}<span>Światła · ${on.length ? on.length + ' ' + plural(on.length, 'włączone', 'włączone', 'włączonych') : 'wszystkie zgaszone'}</span><button class="link" data-act="go:lights">${more > 0 ? 'Jeszcze ' + more : 'Wszystkie'} ${ic('right', 14)}</button></div>
    ${pick.length ? `<div class="tiles mini">${pick.map((e) => lightTile(e, areaName(e), true)).join('')}</div>` : '<p class="muted">Brak świateł w panelu.</p>'}
  </section>`;
}
function wMedia() {
  const X = index(); if (!X.media.length) return '';
  const PL = { playing: 'odtwarza', paused: 'pauza', idle: 'bezczynny', on: 'włączony', off: 'wyłączony', standby: 'czuwanie', buffering: 'ładuje' };
  return X.media.map((e) => {
    const s = sv(e); const off = s === 'off' || s === 'standby';
    const what = [attr(e, 'app_name'), attr(e, 'media_title')].filter(Boolean).join(' · ') || attr(e, 'source') || '';
    const vol = attr(e, 'volume_level');
    return `<section class="card w-media ${off ? 'off' : ''}"><div class="w-h">${ic('film', 18)}<span>${esc(fname(e))}</span><span class="tag">${esc(PL[s] || s)}</span></div>
      ${!off && what ? `<b class="mp-t">${esc(what)}</b>` : ''}
      <div class="mp-c">${mpHas(e, MP.ON) || mpHas(e, MP.OFF) ? `<button class="mp-b ${off ? '' : 'on'}" data-act="mp:power:${esc(e)}" aria-label="Włącz lub wyłącz">${ic('power', 20)}</button>` : ''}
      ${!off && (mpHas(e, MP.PAUSE) || mpHas(e, MP.PLAY)) ? `<button class="mp-b" data-act="mp:play:${esc(e)}" aria-label="Odtwarzaj lub pauza">${ic(s === 'playing' ? 'pause' : 'play', 20)}</button>` : ''}
      ${!off && (mpHas(e, MP.VOL_STEP) || mpHas(e, MP.VOL_SET)) ? `<button class="mp-b" data-act="mp:down:${esc(e)}" aria-label="Ciszej">${ic('minus', 20)}</button><span class="mp-v">${Number.isFinite(vol) ? Math.round(vol * 100) + '%' : 'głośność'}</span><button class="mp-b" data-act="mp:up:${esc(e)}" aria-label="Głośniej">${ic('plus', 20)}</button>` : ''}</div>
    </section>`;
  }).join('');
}
function wSchool() {
  const sc = school(); if (!sc.kids.length) return '';
  const rows = sc.kids.map((k) => {
    const d = k.day;
    let line = '';
    if (k.cur) line = `teraz: <b>${esc(k.cur.subject)}</b> do ${esc(k.cur.end)}`;
    else if (d && d.count) line = `${k.isToday ? 'dziś' : esc(d.label || 'jutro')}: ${d.count} ${plural(d.count, 'lekcja', 'lekcje', 'lekcji')}${d.start ? ', ' + esc(d.start) + '-' + esc(d.end) : ''}`;
    else line = 'brak lekcji';
    const ex = k.exams[0];
    const ch = k.changes[0];
    return `<div class="kid"><span class="av lg">${esc(k.name.slice(0, 1))}</span><div class="kid-b"><b>${esc(k.name)}</b><span class="sub">${line}</span>
      ${ex ? `<span class="tag ${ex.days_left <= 1 ? 'warn' : ''}">${ic('alert', 13)}${esc(ex.title || ex.kind)} · ${ex.days_left === 0 ? 'dziś' : ex.days_left === 1 ? 'jutro' : 'za ' + ex.days_left + ' dni'}</span>` : ''}
      ${ch ? `<span class="tag">${esc(ch.subject)}: ${esc(ch.kind)}</span>` : ''}</div></div>`;
  }).join('');
  return `<section class="card w-school span2" data-act="go:school"><div class="w-h">${ic('school', 18)}<span>Szkoła</span>${sc.unread > 0 ? `<span class="tag info">${sc.unread} ${plural(sc.unread, 'nowa wiadomość', 'nowe wiadomości', 'nowych wiadomości')}</span>` : ''}</div><div class="kids">${rows}</div></section>`;
}
function wEnergy() {
  const R = index().roles; const c = g12w(); const n = nextZone();
  const pe = R.power || R.hp_power; const pw = pe ? num(pe) : NaN; const kw = pe && unit(pe) === 'W' ? pw / 1000 : pw;
  const price = num(c ? R.price_cheap : R.price_peak); const en = energyToday();
  return `<section class="card w-energy ${c ? 'z-cheap' : 'z-peak'}" data-act="go:energy"><div class="w-h">${ic('bolt', 18)}<span>Energia</span></div>
    <b class="zone ${c ? 'cheap' : 'peak'}">${c ? 'Tania strefa' : 'Droga strefa'}</b>
    <span class="sub">${n ? (c ? 'do ' : 'tania od ') + whenText(n.at) : ''}${Number.isFinite(price) ? ' · ' + f1(price, 2) + ' zł/kWh' : ''}</span>
    ${en ? `<span class="sub">pompa dziś: ${f1(en.today.kwh, 0)} kWh${Number.isFinite(en.today.cost) ? ' · ' + f1(en.today.cost, 2) + ' zł' : ''}</span>` : Number.isFinite(kw) ? `<span class="sub">${R.power ? 'dom' : 'pompa'}: ${f1(kw, 2)} kW</span>` : ''}
    ${zoneStrip(true)}</section>`;
}
function zoneStrip(mini) {
  const d = new Date(); const cells = [];
  for (let q = 0; q < 96; q++) { const t = new Date(d); t.setHours(0, q * 15, 0, 0); cells.push(g12w(t)); }
  const nowP = (d.getHours() * 60 + d.getMinutes()) / 1440 * 100;
  let segs = ''; let s = 0;
  for (let q = 1; q <= 96; q++) { if (q === 96 || cells[q] !== cells[s]) { segs += `<i class="${cells[s] ? 'c' : 'p'}" style="left:${(s / 96 * 100).toFixed(2)}%;width:${((q - s) / 96 * 100).toFixed(2)}%"></i>`; s = q; } }
  return `<div class="zstrip ${mini ? 'mini' : ''}" aria-hidden="${mini}">${segs}<b class="znow" style="left:${nowP.toFixed(2)}%"></b>${mini ? '' : '<div class="zlab"><span>0</span><span>6</span><span>13</span><span>15</span><span>22</span><span>24</span></div>'}</div>`;
}
function wCalendar() {
  const today = calDay(0); const tom = calDay(1);
  if (!today.length && !tom.length) return '';
  const row = (e) => `<div class="ev"><span class="ev-t">${e.allDay ? 'cały dzień' : hhmm(new Date(e.start))}</span><span>${esc(e.summary)}</span><span class="sub">${esc(e.name || '')}</span></div>`;
  return `<section class="card w-cal"><div class="w-h">${ic('cal', 18)}<span>Kalendarz</span></div>
    ${today.length ? '<span class="eyebrow">dziś</span>' + today.slice(0, 3).map(row).join('') : ''}${tom.length ? '<span class="eyebrow">jutro</span>' + tom.slice(0, 3).map(row).join('') : ''}</section>`;
}

// ------------------------------------------------------------------ Kamery
function viewCams(wide) {
  const X = index(); loadEvents(); loadShots();
  const evs = (S.events || []).slice(0, wide ? 12 : 9);
  const shots = (S.shots || []).slice(0, wide ? 12 : 9);
  return `<div class="view cams">${viewHead('Kamery|na żywo', `${X.cameras.length} ${plural(X.cameras.length, 'kamera', 'kamery', 'kamer')} · dotknij, żeby otworzyć na pełnym ekranie`)}
    <section class="cam-grid ${X.cameras.length + camSlots().length === 1 ? 'one' : ''}">${X.cameras.map((c) => camTile(c, false)).join('') + camSlots().map(slotTile).join('') || empty('Brak kamer w Home Assistant.', 'cam')}</section>
    ${sectionHead('Zdarzenia', evs.length ? '<span class="sub">wykryte przez Frigate</span>' : '')}
    ${evs.length ? `<div class="ev-grid">${evs.map((e) => `<button class="evt" data-act="event:${esc(e.id)}"><img loading="lazy" alt="" src="${esc(API.eventThumb(e))}"><span><b>${esc(OBJ[e.label] || e.label)}</b> · ${esc(camName(camOfEvent(e)))}</span><span class="sub">${esc(rel(e.start * 1000))}</span></button>`).join('')}</div>` : empty('Brak zdarzeń z ostatnich godzin.', 'walk')}
    ${sectionHead('Zrzuty', shots.length ? `<span class="sub">zapisane w HA › Media › dom-panel</span>` : '')}
    ${shots.length ? `<div class="shot-grid">${shots.map((s) => `<button class="shot" data-act="shot:${esc(s.file)}"><img loading="lazy" alt="" src="${esc(s.thumb || API.shotUrl(s.file))}"><span>${esc(s.title || camName(S.states['camera.' + s.camera] ? 'camera.' + s.camera : 'camera.' + s.camera))} · ${esc(rel(s.ts * 1000))}</span></button>`).join('')}</div>` : empty('Zrób zrzut przyciskiem migawki w podglądzie kamery.', 'images')}
  </div>`;
}

// ------------------------------------------------------------------ Światła
function viewLights(wide) {
  const X = index(); const on = lightsOn();
  const floors = X.floors.filter((f) => f.id && X.rooms.some((r) => r.floor === f.id && r.lights.length));
  const fsel = S.lightFloor;
  const rooms = X.rooms.filter((r) => r.lights.length && (fsel === 'all' || r.floor === fsel));
  const assigned = new Set(X.rooms.flatMap((r) => r.lights));
  const rest = fsel === 'all' ? X.lights.filter((e) => !assigned.has(e) && ok(e)) : [];
  const byAvail = (list) => list.slice().sort((a, b) => (ok(b) ? 1 : 0) - (ok(a) ? 1 : 0));
  const fl = (id) => (X.floorOf(id) || {}).name || '';
  const roomHtml = (r) => {
    const t = roomTemp(r); const m = roomMotion(r); const ron = lightsOn(r.lights).length;
    return `<section class="room" data-key="room-${esc(r.id)}">
      <div class="room-h"><div><h3>${esc(r.name)}</h3><span class="sub">${Number.isFinite(t) ? f1(t) + '°' : ''}${r.motion.length ? ` · ${m.now ? '<b class="okc">ruch teraz</b>' : 'ruch ' + esc(rel(m.last))}` : ''}</span></div>
        <div class="room-a">${r.auto && S.me.admin ? `<button class="tag-btn ${sv(r.auto) === 'on' ? 'on' : ''}" data-act="autoToggle:${esc(r.auto)}" aria-pressed="${sv(r.auto) === 'on'}" title="${esc(fname(r.auto))}">${ic('walk', 14)}Na ruch ${sv(r.auto) === 'on' ? 'wł.' : 'wył.'}</button>` : ''}
        ${r.lights.length > 1 ? `<button class="tag-btn ${ron ? 'on' : ''}" data-act="room:${esc(r.id)}">${ron ? 'Wyłącz ' + ron : 'Włącz wszystkie'}</button>` : ''}</div></div>
      <div class="tiles">${byAvail(r.lights).map((e) => lightTile(e, r.name)).join('')}</div></section>`;
  };
  let sections = '';
  if (fsel === 'all' && floors.length > 1) {
    floors.forEach((f) => { const rs = rooms.filter((r) => r.floor === f.id); if (rs.length) sections += `<h2 class="fl-h">${esc(f.name)}</h2>` + rs.map(roomHtml).join(''); });
    const nf = rooms.filter((r) => !floors.some((f) => f.id === r.floor)); if (nf.length) sections += `<h2 class="fl-h">Inne</h2>` + nf.map(roomHtml).join('');
  } else sections = rooms.map(roomHtml).join('');

  return `<div class="view lights">${viewHead('Światła|w domu', on.length ? `${on.length} z ${X.lights.length} włączone` : `wszystkie wyłączone · ${X.lights.length} w domu`, on.length ? `<button class="btn" data-act="allOff">${ic('power', 18)}Wyłącz wszystkie</button>` : '')}
    ${floors.length > 1 ? seg([['all', 'Wszystkie'], ...floors.map((f) => [f.id, f.name])], fsel, 'lfloor:', 'Piętro') : ''}
    ${sections}
    ${rest.length ? `<section class="room"><div class="room-h"><div><h3>Bez pokoju</h3><span class="sub">przypisz obszar w HA, a trafią do pokoju</span></div></div><div class="tiles">${rest.map((e) => lightTile(e, '')).join('')}</div></section>` : ''}
    <p class="hint">${ic('info', 16)}Dotknij, żeby włączyć lub wyłączyć. Przytrzymaj, żeby ustawić jasność i barwę.</p>
  </div>`;
}

// ------------------------------------------------------------------ Klimat
function viewClimate(wide) {
  const X = index(); const R = X.roles; const t = heatTarget(); const h = houseTemp();
  const modeE = R.heat_mode; const opts = modeE ? (attr(modeE, 'options') || []) : [];
  const t1 = Date.now(); const t0 = t1 - 24 * 3600e3;
  const tempEnts = [...new Set(X.rooms.filter((r) => r.comfort).flatMap((r) => r.temps))];
  const histEnts = tempEnts.length ? tempEnts : (R.temp_avg ? [R.temp_avg] : []);
  const hist = S.hist.heat; if (!hist && histEnts.length) loadHistory('heat', histEnts.concat(R.temp_out ? [R.temp_out] : []), 24);
  let series = [];
  if (hist) {
    const grid = []; for (let t = t0; t <= t1; t += 20 * 60000) grid.push(t);
    const per = histEnts.map((e) => { const s = seriesFrom(hist, e).filter((p) => ok2(p[1])); let i = 0; let v = NaN; return grid.map((t) => { while (i < s.length && s[i][0] <= t) { v = s[i][1]; i++; } return v; }); });
    const pts = grid.map((t, k) => { const vs = per.map((s) => s[k]).filter(Number.isFinite); return vs.length ? [t, vs.reduce((a, b) => a + b, 0) / vs.length] : null; }).filter(Boolean);
    if (pts.length) series.push({ name: 'w domu', pts, color: 'var(--heat)' });
  }
  const comp = R.hp_compressor ? sv(R.hp_compressor) === 'on' : null;
  const press = num(R.hp_pressure);
  const kv = [['Na zewnątrz', f1(outside()) + '°', 'cloud'], ['Zasilanie', R.hp_flow ? f1(num(R.hp_flow)) + '°' : '–'], ['Powrót', R.hp_return ? f1(num(R.hp_return)) + '°' : '–'],
    ['Ciepła woda', R.hp_dhw ? f1(num(R.hp_dhw), 0) + '°' : '–'], R.hp_power ? ['Moc', f1(unit(R.hp_power) === 'W' ? num(R.hp_power) / 1000 : num(R.hp_power), 2) + ' kW'] : ['Prąd dziś', energyToday() ? f1(energyToday().today.kwh, 0) + ' kWh' : '–'], ['Ciśnienie', Number.isFinite(press) ? f1(press) + ' bar' : 'brak czujnika']];
  const err = R.hp_error ? sv(R.hp_error) : null; const errAge = R.hp_error && st(R.hp_error) ? Date.now() - new Date(st(R.hp_error).last_changed) : Infinity;
  const showErr = err && !/^(0|ok|brak|none|-+)?$/i.test(String(err).trim()) && errAge < 24 * 3600e3;
  const rooms = X.rooms.filter((r) => r.temps.length).map((r) => ({ r, t: roomTemp(r), h: roomHum(r) })).sort((a, b) => (Number.isFinite(a.t) ? a.t : 99) - (Number.isFinite(b.t) ? b.t : 99));
  const lo = 15; const hi = 26;
  return `<div class="view climate">${viewHead('Klimat|i ogrzewanie', `${Number.isFinite(h.t) ? f1(h.t) + '° w domu' : 'brak odczytu'} · ${f1(outside(), 0)}° na zewnątrz`)}
    <div class="cl-grid">
      <section class="card cl-dial">
        ${t ? dial(t, h.t, wide ? 300 : 270) : empty('Brak encji celu ogrzewania.', 'therm')}
        ${t ? `<div class="stepper big"><button data-act="tgt:-1" aria-label="Obniż cel o pół stopnia">${ic('minus', 24)}</button><button data-act="tgt:1" aria-label="Podnieś cel o pół stopnia">${ic('plus', 24)}</button></div>` : ''}
        ${opts.length ? (S.me.admin ? `<div class="modes">${opts.map((o) => `<button class="mode ${o === sv(modeE) ? 'on' : ''}" data-act="mode:${esc(o)}" aria-pressed="${o === sv(modeE)}">${esc(o)}</button>`).join('')}</div>` : `<span class="tag">tryb: ${esc(sv(modeE))}</span>`) : ''}
      </section>
      <section class="card cl-rooms"><div class="w-h">${ic('home', 18)}<span>Pokoje</span></div>
        <div class="rlist">${rooms.map(({ r, t: tt, h: hh }) => `<div class="rrow ${r.comfort ? '' : 'out'}"><span class="rn">${esc(r.name)}</span>
          <div class="rbar"><i style="width:${Number.isFinite(tt) ? clamp((tt - lo) / (hi - lo) * 100, 3, 100).toFixed(0) : 0}%" class="${t && Number.isFinite(tt) && r.comfort && tt < t.val - 0.5 ? 'cold' : ''}"></i>${t ? `<b style="left:${clamp((t.val - lo) / (hi - lo) * 100, 0, 100).toFixed(1)}%"></b>` : ''}</div>
          <span class="rv">${Number.isFinite(tt) ? f1(tt) + '°' : '<span class="muted">brak</span>'}</span><span class="rh">${Number.isFinite(hh) ? ic('drop', 13) + f1(hh, 0) + '%' : ''}</span></div>`).join('') || empty('Brak czujników w pokojach.')}</div>
        ${t ? '<span class="sub legend-i"><b class="lg-mark"></b>pionowa kreska = cel</span>' : ''}</section>
      <section class="card cl-hp"><div class="w-h">${ic('fan', 18, comp ? 'spin' : '')}<span>Pompa ciepła</span>${comp !== null ? `<span class="tag ${comp ? 'heat' : ''}">${comp ? 'sprężarka pracuje' : 'sprężarka stoi'}</span>` : ''}</div>
        <div class="kv">${kv.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
        ${X.cwu || S.me.admin ? `<div class="hp-a">${X.cwu ? `<button class="btn ghost" data-act="cwu:${esc(X.cwu)}">${ic('drop', 18)}Podgrzej wodę</button>` : ''}${S.me.admin ? `<button class="btn ghost" data-act="go:heat">${ic('flame', 18)}Sterowanie ogrzewaniem</button>` : ''}</div>` : ''}
        ${S.me.admin && X.pumpFlags.length ? `<div class="list flags">${X.pumpFlags.map((e) => `<div class="li"><span>${esc(fname(e))}</span>${sw(sv(e) === 'on', 'flag:' + e, fname(e))}</div>`).join('')}</div>` : ''}
        ${showErr ? `<div class="banner warn">${ic('alert', 16)}<span>Kod błędu pompy: ${esc(err)} · ${esc(rel(st(R.hp_error).last_changed))}</span></div>` : ''}</section>
      <section class="card cl-chart span2"><div class="w-h">${ic('clock', 18)}<span>Ostatnie 24 godziny</span><span class="legend"><span><i style="background:var(--heat)"></i>w domu</span>${t ? '<span><i class="dash"></i>cel</span>' : ''}<span><i class="bandk"></i>tania strefa</span></span></div>
        ${hist ? lineChart(series, { t0, t1, ref: t ? t.val : NaN, refLabel: t ? 'cel ' + f1(t.val) + '°' : '', bands: cheapBands(t0, t1), unit: '°', label: 'Temperatura w domu przez 24 godziny', extraY: t ? [t.val] : [], area: true }) : '<p class="empty">Ładuję historię…</p>'}</section>
    </div></div>`;
}

// ------------------------------------------------------------------ Energia
function viewEnergy(wide) {
  const X = index(); const R = X.roles;
  const t1 = Date.now(); const t0 = t1 - 24 * 3600e3;
  const pe = R.power || R.hp_power;
  const hist = pe ? S.hist['p_' + pe] : null; if (pe && !hist) loadHistory('p_' + pe, [pe], 24);
  const kw = (e, v) => (unit(e) === 'W' ? v / 1000 : v);
  const pts = hist ? seriesFrom(hist, pe).map((p) => [p[0], kw(pe, p[1])]) : [];
  const en = energyToday();
  const pc = num(R.price_cheap); const pp = num(R.price_peak);
  const consumers = Object.keys(S.states).filter((e) => e.startsWith('sensor.') && dc(e) === 'power' && ok(e) && !X.skip(e) && /^k?W$/.test(unit(e) || '') && e !== R.hp_power && !/output|nominal|rated|znamion|max/.test(norm(e + ' ' + fname(e))))
    .map((e) => [e, kw(e, num(e))]).filter((x) => Number.isFinite(x[1]) && x[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxC = consumers.length ? consumers[0][1] : 1;
  const c = g12w(); const n = nextZone(); const price = c ? pc : pp;
  const maxD = en ? Math.max(1, ...en.days.map((d) => d.kwh)) : 1;
  const bars = en ? `<div class="ebars">${en.days.map((d, k) => { const dt = new Date(d.t); const today = k === en.days.length - 1; return `<div class="eb ${today ? 'today' : ''}" title="${f1(d.kwh, 0)} kWh"><span class="eb-v">${f1(d.kwh, 0)}</span><div class="eb-col"><i class="p" style="height:${(d.peak / maxD * 100).toFixed(1)}%"></i><i class="c" style="height:${(d.cheap / maxD * 100).toFixed(1)}%"></i></div><span class="eb-d">${today ? 'dziś' : DAYS3[dt.getDay()]}</span></div>`; }).join('')}</div>` : '';
  const week = en ? en.days.slice(1).reduce((s, d) => s + d.kwh, 0) : 0; const weekCost = en ? en.days.slice(1).reduce((s, d) => s + (Number.isFinite(d.cost) ? d.cost : 0), 0) : NaN;
  return `<div class="view energy">${viewHead('Energia|dziś', 'taryfa G12w · weekendy w całości tanie')}
    <div class="stats">
      <div class="stat"><span>Teraz</span><b class="${c ? 'cheapc' : 'peakc'}">${c ? 'tania' : 'droga'}</b><span class="sub">${n ? (c ? 'do ' : 'tania od ') + whenText(n.at) : ''}</span></div>
      <div class="stat"><span>Cena kWh</span><b>${Number.isFinite(price) ? f1(price, 2) : '–'}<small> zł</small></b><span class="sub">ceny z HA</span></div>
      <div class="stat"><span>Pompa dziś</span><b>${en ? f1(en.today.kwh, 0) : '–'}<small> kWh</small></b><span class="sub">${en ? f1(en.today.cheap, 0) + ' w taniej strefie' : 'brak licznika kWh'}</span></div>
      <div class="stat"><span>Koszt dziś</span><b>${en && Number.isFinite(en.today.cost) ? f1(en.today.cost, 2) : '–'}<small> zł</small></b><span class="sub">${en ? 'tydzień: ' + f1(week, 0) + ' kWh' + (Number.isFinite(weekCost) ? ' · ' + f1(weekCost, 0) + ' zł' : '') : ''}</span></div>
    </div>
    ${en ? `<section class="card"><div class="w-h">${ic('bolt', 18)}<span>Pompa ciepła · ostatnie dni</span><span class="legend"><span><i class="zc"></i>tania</span><span><i class="zp"></i>droga</span></span></div>${bars}<p class="muted">Z licznika ${esc(fname(R.hp_energy))}. Koszt liczony wg strefy, w której przybywało kWh.</p></section>` : ''}
    <section class="card"><div class="w-h">${ic('clock', 18)}<span>Strefy dziś</span><span class="legend"><span><i class="zc"></i>tania</span><span><i class="zp"></i>droga</span></span></div>${zoneStrip(false)}</section>
    ${pe ? `<section class="card"><div class="w-h">${ic('bolt', 18)}<span>${esc(R.power ? 'Pobór domu' : 'Pobór pompy ciepła')} · 24 h</span></div>
      ${hist ? lineChart([{ name: 'moc', pts, color: 'var(--acc)' }], { t0, t1, bands: cheapBands(t0, t1), unit: ' kW', dec: 1, tipDec: 2, label: 'Moc w ostatnich 24 godzinach', zero: true, pad: 0.2, minSpan: 1, area: true }) : '<p class="empty">Ładuję historię…</p>'}</section>` : ''}
    <section class="card"><div class="w-h">${ic('socket', 18)}<span>Kto teraz bierze prąd</span><span class="sub">gniazdka z pomiarem</span></div>
      <div class="bars">${consumers.map(([e, v]) => `<div class="brow"><span>${esc(fname(e))}</span><div class="bbar"><i style="width:${(v / maxC * 100).toFixed(0)}%"></i></div><b>${v < 1 ? f1(v * 1000, 0) + ' W' : f1(v, 2) + ' kW'}</b></div>`).join('') || empty('Żadne gniazdko z pomiarem nie pokazuje teraz poboru.')}</div></section>
  </div>`;
}

// ------------------------------------------------------------------ Szkoła
function lessonRows(k, d, lessons, isToday) {
  const now = new Date();
  if (!lessons.length) return d && d.count ? `<p class="muted">${d.count} ${plural(d.count, 'lekcja', 'lekcje', 'lekcji')}, ${esc(d.start)}-${esc(d.end)}</p>` : '<p class="muted">Brak lekcji.</p>';
  return lessons.map((l) => {
    const isCur = isToday && k.cur && !l.cancelled && k.cur.end === l.end && (k.cur.subject === l.subject || k.cur.subject === 'zastępstwo' || l.sub);
    const past = isToday && l.end && d && new Date(d.date + 'T' + l.end) < now;
    const tag = l.cancelled ? '<span class="tag">odwołana</span>' : isCur ? '<span class="tag acc">teraz</span>' : l.sub ? '<span class="tag warn">zastępstwo</span>' : '';
    return `<div class="lesson ${isCur ? 'cur' : ''} ${past ? 'past' : ''} ${l.cancelled ? 'cancel' : ''}"><span class="lt-t">${esc(l.start || '')}<small>${esc(l.end || '')}</small></span><span class="lt-s"><b>${esc(l.subject)}</b>${l.room ? `<small>${/^\d/.test(l.room) ? 'sala ' : ''}${esc(l.room)}</small>` : ''}</span>${tag}</div>`;
  }).join('');
}
const hwDue = (x) => { const w = String(x.when || x.label || ''); return x.days_left === 0 ? 'na dziś' : x.days_left === 1 ? 'na jutro' : /^za /.test(w) ? esc(w) : w ? 'na ' + esc(w) : ''; };
const dueText = (x) => esc(x.when || (x.days_left === 0 ? 'dziś' : x.days_left === 1 ? 'jutro' : Number.isFinite(x.days_left) ? 'za ' + x.days_left + ' dni' : (x.label || '')));
function kidHead(k) {
  return `<div class="kid-hd"><span class="av lg">${esc(k.name.slice(0, 1))}</span><div><h3>${esc(k.name)}</h3><span class="sub">${esc(k.where || '')}</span></div>
    <div class="kid-tags">${k.state && !/^\d+$/.test(k.state) ? `<span class="tag ${/zast|odwo/.test(norm(k.state)) ? 'warn' : ''}">${esc(k.state)}</span>` : ''}${Number.isFinite(k.pts) ? `<span class="tag ${k.pts < 0 ? 'warn' : 'acc'}">${k.pts > 0 ? '+' : ''}${f1(k.pts, 0)} pkt</span>` : ''}</div></div>`;
}
function viewSchool(wide) {
  const sc = school();
  if (!sc.kids.length) return `<div class="view">${viewHead('Szkoła')}${empty('Brak danych z dziennika (mobiDziennik).', 'school')}</div>`;
  const tab = ['plan', 'hw', 'exams', 'msg'].includes(S.schoolTab) ? S.schoolTab : 'plan';
  const hwN = sc.kids.reduce((n, k) => n + k.homework.filter((x) => !x.done).length, 0);
  const exN = sc.kids.reduce((n, k) => n + k.examsAll.length, 0);
  const msgU = sc.messages.filter((m) => m.unread).length;
  const tabs = seg([['plan', 'Lekcje'], ['hw', 'Zadania' + (hwN ? ' · ' + hwN : '')], ['exams', 'Sprawdziany' + (exN ? ' · ' + exN : '')], ['msg', 'Wiadomości' + (msgU ? ' · ' + msgU + ' now' + (msgU === 1 ? 'a' : 'e') : '')]], tab, 'stab:', 'Szkoła');
  let body = '';
  if (tab === 'plan') {
    const today = new Date(); const tIso = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
    const days = (sc.kids.find((k) => k.week.length) || { week: [] }).week.map((d) => d.date).filter(Boolean);
    const sel = days.includes(S.schoolDay) ? S.schoolDay : 'auto';
    const dayLbl = (iso) => { const d = new Date(iso + 'T12:00'); return (iso === tIso ? 'dziś' : DAYS3[d.getDay()]) + ' ' + d.getDate(); };
    const dayBar = days.length ? seg([['auto', 'Najbliższe'], ...days.map((x) => [x, dayLbl(x)])], sel, 'sday:', 'Dzień') : '';
    body = dayBar + `<div class="kid-grid">${sc.kids.map((k) => {
      let d = k.day; let ls = k.lessons; let isToday = k.isToday; let title = k.isToday ? 'Dziś' : (d && d.label) || 'Następny dzień';
      if (sel !== 'auto') { d = k.week.find((w) => w.date === sel) || null; ls = cleanLessons((d && d.lessons) || []); isToday = sel === tIso; title = isToday ? 'Dziś' : (d && d.label) || dayLbl(sel); }
      const ch = k.changes.filter((c) => sel === 'auto' || c.date === sel);
      return `<section class="card kidc">${kidHead(k)}
        <div class="sub-h">${esc(title)}${d && d.count ? ` · ${esc(d.start)}-${esc(d.end)}` : ''}</div>
        <div class="lessons">${lessonRows(k, d, ls, isToday)}</div>
        ${ch.length ? `<div class="sub-h">Zmiany w planie</div>${ch.slice(0, 6).map((c) => `<div class="exam"><b>${esc(c.subject || 'lekcja')}</b><span class="sub">${esc(c.label || c.date || '')}${c.start ? ' · ' + esc(c.start) : ''}${c.kind ? ' · ' + esc(c.kind) : ''}</span></div>`).join('')}` : ''}
        ${sel === 'auto' && k.pack.length ? `<div class="sub-h">Do plecaka ${k.isToday ? 'na jutro' : ''}</div><div class="pack">${k.pack.map((x) => `<span class="pk">${ic('check', 14)}${esc(x)}</span>`).join('')}</div>` : ''}
        ${k.toFix.length ? `<div class="sub-h">Do poprawy</div><div class="grades">${k.toFix.map((g) => `<span class="grade fix"><b>${esc(g.grade || '')}</b>${esc(g.subject || '')}${g.description ? ' · ' + esc(g.description) : ''}</span>`).join('')}</div>` : ''}
        ${k.grades.length ? `<div class="sub-h">Ostatnie oceny${k.gradesNew ? ` · ${k.gradesNew} ${plural(k.gradesNew, 'nowa', 'nowe', 'nowych')}` : ''}</div><div class="grades">${k.grades.map((g) => `<span class="grade" title="${esc(g.description || '')}"><b>${esc(g.grade || g.value || '')}</b>${esc(g.subject || '')}</span>`).join('')}</div>` : ''}
      </section>`;
    }).join('')}</div>`;
  } else if (tab === 'hw') {
    body = `<div class="kid-grid">${sc.kids.map((k) => {
      const list = k.homework.slice().sort((x, y) => (x.done ? 1 : 0) - (y.done ? 1 : 0) || (x.days_left ?? 99) - (y.days_left ?? 99));
      return `<section class="card kidc">${kidHead(k)}<div class="sub-h">Zadania domowe</div>
        ${list.length ? list.map((x) => `<div class="exam ${x.done ? 'done' : x.days_left <= 1 ? 'soon' : ''}"><b>${x.done ? ic('check', 14) : ''}${esc(x.subject || x.kind || 'zadanie')}</b><span class="sub">${x.done ? 'zrobione' : hwDue(x)}${x.title ? ' · ' + esc(String(x.title).slice(0, 200)) : ''}</span>${x.details ? `<span class="ex-d">${esc(String(x.details).slice(0, 400))}</span>` : ''}</div>`).join('') : '<p class="muted">Brak zadań domowych.</p>'}
      </section>`;
    }).join('')}</div>`;
  } else if (tab === 'exams') {
    body = `<div class="kid-grid">${sc.kids.map((k) => `<section class="card kidc">${kidHead(k)}<div class="sub-h">Sprawdziany i kartkówki</div>
        ${k.examsAll.length ? k.examsAll.map((x) => `<div class="exam ${x.days_left <= 1 ? 'soon' : ''}"><b>${esc(x.title || x.kind || 'sprawdzian')}</b><span class="sub">${dueText(x)}${x.kind && x.title ? ' · ' + esc(x.kind) : ''}${x.learned ? ' · nauczone' : ''}</span>${x.details ? `<span class="ex-d">${esc(String(x.details).slice(0, 300))}</span>` : ''}</div>`).join('') : '<p class="muted">Brak zapowiedzianych sprawdzianów.</p>'}
      </section>`).join('')}</div>`;
  } else {
    const open = S.msgOpen || {};
    body = sc.messages.length ? `<section class="card msgs">${sc.messages.slice(0, 30).map((m) => {
      const id = String(m.id || m.subject || ''); const o = !!open[id];
      const kids = (Array.isArray(m.kids) ? m.kids : m.kids ? [m.kids] : []).join(', ');
      return `<div class="msg ${m.unread ? 'unread' : ''} ${o ? 'open' : ''}">
        <button class="msg-h" data-act="msgt:${esc(id)}" aria-expanded="${o}">${m.unread ? '<i class="msg-dot" aria-label="nowa"></i>' : ''}<span class="msg-s"><b>${esc(m.subject || '(bez tematu)')}</b><span class="sub">${esc(m.sender || '')}${m.when ? ' · ' + esc(m.when) : ''}${kids ? ' · ' + esc(kids) : ''}</span></span>${m.urgent ? '<span class="tag warn">pilne</span>' : ''}${m.attachments ? ic('clip', 16) : ''}${ic(o ? 'up' : 'down', 16)}</button>
        ${o ? `<div class="msg-b">${m.summary ? `<p class="msg-sum">${esc(m.summary)}</p>` : ''}${m.deadline ? `<p class="warnc">Termin: ${esc(m.deadline)}</p>` : ''}<div class="msg-t">${esc(String(m.body || '').slice(0, 4000))}</div>${m.url ? `<a class="link" href="${esc(m.url)}" target="_blank" rel="noopener">Otwórz w mobiDzienniku ${ic('right', 14)}</a>` : ''}</div>` : ''}
      </div>`;
    }).join('')}</section>` : empty('Brak wiadomości z dziennika.', 'school');
  }
  return `<div class="view school">${viewHead('Szkoła|dziś', 'mobiDziennik', sc.unread > 0 ? `<span class="tag info">${ic('bell', 14)}${sc.unread} ${plural(sc.unread, 'nowa wiadomość', 'nowe wiadomości', 'nowych wiadomości')}</span>` : '')}
    <div class="sch-tabs">${tabs}</div>${body}</div>`;
}

// ------------------------------------------------------------------ System (admin)
function viewSystem(wide) {
  const X = index(); const ids = Object.keys(S.states);
  // piloty i przyciski (urządzenia z encjami zdarzeń) śpią do naciśnięcia - ich „niedostępny” to nie rozładowanie ani awaria
  const devOf = (e) => X.er[e] && X.er[e].di;
  const remoteDev = new Set(ids.filter((e) => e.startsWith('event.')).map(devOf).filter(Boolean));
  const unav = ids.filter((e) => sv(e) === 'unavailable' && !X.skip(e) && !remoteDev.has(devOf(e)) && !/^(update|button|scene|event|image|notify|tts|stt|conversation|ai_task)\./.test(e));
  // baterie: słabe (<25%) i takie, które nie odpowiadają (najczęściej rozładowane); bez telefonów, powtórzone nazwy raz
  const phone = (e) => /_battery_level$/.test(e);
  // baterie to zwykle encje diagnostyczne, więc pomijamy tylko ukryte
  const hidden = (e) => !!(X.er[e] && X.er[e].hb);
  const dup = (e) => X.bell && X.bell.rawBatt === e && X.bell.batt !== e;
  const lowBat = ids.filter((e) => !hidden(e) && !phone(e) && !dup(e) && ((e.startsWith('sensor.') && dc(e) === 'battery' && num(e) < 25) || (e.startsWith('binary_sensor.') && dc(e) === 'battery' && sv(e) === 'on')));
  const deadBat = ids.filter((e) => !hidden(e) && !phone(e) && !remoteDev.has(devOf(e)) && e.startsWith('sensor.') && dc(e) === 'battery' && sv(e) === 'unavailable');
  const upd = ids.filter((e) => e.startsWith('update.') && sv(e) === 'on');
  const autos = ids.filter((e) => e.startsWith('automation.')).sort((a, b) => String(attr(b, 'last_triggered') || '').localeCompare(String(attr(a, 'last_triggered') || '')));
  const deadTemps = X.rooms.flatMap((r) => r.temps.filter((e) => !ok(e)).map((e) => [e, r.name]));
  const stat = (n, label, tone, icon) => `<div class="stat ${n && tone ? tone : ''}">${ic(icon, 20)}<b>${n}</b><span>${label}</span></div>`;
  return `<div class="view system">${viewHead('System|domu', `Home Assistant · ${ids.length} encji · Dom ${esc(S.version || '')}`)}
    <div class="stats">${stat(unav.length, 'niedostępnych', 'warn', 'wifi')}${stat(lowBat.length + new Set(deadBat.map((e) => fname(e))).size, 'baterii do sprawdzenia', 'warn', 'battery')}${stat(upd.length, plural(upd.length, 'aktualizacja', 'aktualizacje', 'aktualizacji'), 'info', 'update')}${stat(autos.filter((e) => sv(e) === 'on').length, 'automatyzacji wł.', '', 'robot')}</div>
    <div class="sys-grid">
      <section class="card"><div class="w-h">${ic('battery', 18)}<span>Baterie do wymiany</span></div>
        <div class="list">${[...new Map(deadBat.sort((a, b) => (X.bell && a === X.bell.batt ? -1 : X.bell && b === X.bell.batt ? 1 : 0)).map((e) => [fname(e).replace(/ (bateria|battery)$/i, ''), e])).keys()].slice(0, 8).map((n) => `<div class="li"><span>${esc(n)}</span><b class="badc">nie odpowiada</b></div>`).join('')}${lowBat.slice(0, 10).map((e) => `<div class="li"><span>${esc(fname(e))}</span><b class="warnc">${e.startsWith('sensor.') ? f1(num(e), 0) + '%' : 'słaba'}</b></div>`).join('') || (deadBat.length ? '' : '<p class="muted">Wszystkie baterie w porządku.</p>')}</div></section>
      <section class="card"><div class="w-h">${ic('therm', 18)}<span>Czujniki temperatury</span></div>
        <div class="list">${deadTemps.slice(0, 10).map(([e, r]) => `<div class="li"><span>${esc(r)} <small class="muted">${esc(e)}</small></span><b class="warnc">nie odpowiada</b></div>`).join('') || '<p class="muted">Wszystkie odpowiadają.</p>'}</div></section>
      <section class="card"><div class="w-h">${ic('update', 18)}<span>Aktualizacje</span></div>
        <div class="list">${upd.slice(0, 10).map((e) => `<div class="li"><span>${esc(fname(e).replace(/ (update|aktualizacja)$/i, ''))}</span><b>${esc(attr(e, 'latest_version') || '')}</b></div>`).join('') || '<p class="muted">Wszystko aktualne.</p>'}</div></section>
      <section class="card"><div class="w-h">${ic('wifi', 18)}<span>Niedostępne encje</span></div>
        <div class="list">${unav.slice(0, 10).map((e) => `<div class="li"><span>${esc(fname(e))} <small class="muted">${esc(e)}</small></span></div>`).join('') || '<p class="muted">Wszystko odpowiada.</p>'}${unav.length > 10 ? `<p class="muted">i ${unav.length - 10} więcej</p>` : ''}</div></section>
      ${frigateCard()}
      <section class="card span2"><div class="w-h">${ic('robot', 18)}<span>Automatyzacje</span><span class="sub">ostatnio uruchomione na górze</span></div>
        <div class="list">${autos.slice(0, 14).map((e) => `<div class="li"><span>${esc(fname(e))}<small class="muted">${attr(e, 'last_triggered') ? ' · ' + esc(rel(attr(e, 'last_triggered'))) : ' · nigdy'}</small></span>${sw(sv(e) === 'on', 'autoToggle:' + e, fname(e))}</div>`).join('') || '<p class="muted">Brak automatyzacji.</p>'}</div></section>
    </div></div>`;
}

function frigateCard() {
  const X = index(); const fc = X.cameras.filter((c) => attr(c, 'camera_name'));
  if (!fc.length) return '';
  const occ = Object.keys(S.states).filter((e) => X.plat(e) === 'frigate' && e.startsWith('binary_sensor.'));
  const dead = occ.filter((e) => sv(e) === 'unavailable').length;
  const last = (S.events || [])[0];
  return `<section class="card"><div class="w-h">${ic('cam', 18)}<span>Frigate</span>${dead && dead === occ.length ? '<span class="tag warn">czujniki offline</span>' : '<span class="tag">działa</span>'}</div>
    <div class="list"><div class="li"><span>Kamery</span><b>${fc.map((c) => esc(camName(c)) + ' · ' + esc(sv(c) === 'recording' ? 'nagrywa' : sv(c))).join(', ')}</b></div>
    <div class="li"><span>Czujniki obecności (MQTT)</span><b class="${dead ? 'warnc' : ''}">${occ.length - dead} z ${occ.length} działa</b></div>
    <div class="li"><span>Ostatnie zdarzenie</span><b>${last ? esc((OBJ[last.label] || last.label) + ' · ' + rel(last.start * 1000)) : 'brak'}</b></div></div>
    ${dead && dead === occ.length ? '<p class="muted">Alert z bramy działa mimo to - panel czyta zdarzenia prosto z Frigate.</p>' : ''}</section>`;
}
// ------------------------------------------------------------------ Ustawienia
const ROLE_LABELS = [
  ['temp_avg', 'Średnia temperatura domu', 'sensor'], ['temp_out', 'Temperatura na zewnątrz', 'sensor'], ['heat_target', 'Cel ogrzewania', 'input_number'],
  ['climate', 'Termostat', 'climate'], ['heat_mode', 'Tryb ogrzewania', 'input_select'], ['washer_state', 'Pralka: stan', 'sensor'],
  ['washer_finish', 'Pralka: koniec programu', 'sensor'], ['washer_progress', 'Pralka: postęp %', 'sensor'], ['garage', 'Brama garażowa', 'cover'],
  ['camera', 'Kamera przy bramie (alert)', 'camera'], ['weather', 'Pogoda', 'weather'], ['power', 'Moc całego domu', 'sensor'], ['hp_power', 'Moc pompy (W/kW na żywo)', 'sensor'], ['hp_energy', 'Pompa: licznik energii (kWh)', 'sensor'],
  ['hp_flow', 'Pompa: zasilanie', 'sensor'], ['hp_return', 'Pompa: powrót', 'sensor'], ['hp_dhw', 'Pompa: ciepła woda', 'sensor'], ['hp_pressure', 'Pompa: ciśnienie', 'sensor'],
  ['hp_error', 'Pompa: kod błędu', 'sensor'], ['hp_compressor', 'Pompa: sprężarka', 'binary_sensor'], ['price_cheap', 'Cena kWh tania', 'input_number'],
  ['music_player', 'Muzyka: odtwarzacz (Music Assistant)', 'media_player'], ['price_peak', 'Cena kWh droga', 'input_number'], ['scene_away', 'Scena: Wychodzę', 'scene|script'], ['scene_night', 'Scena: Dobranoc', 'scene|script'], ['scene_film', 'Scena: Film', 'scene|script'],
];
function viewSettings(wide) {
  const X = index(); const map = S.settings.map || {}; const D = S.dev;
  const lists = {};
  ROLE_LABELS.forEach(([, , d]) => { if (!lists[d]) { const re = new RegExp('^(' + d + ')\\.'); lists[d] = Object.keys(S.states).filter((e) => re.test(e)).sort(); } });
  const row = (label, sub, ctl) => `<div class="set"><div><b>${label}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</div>${ctl}</div>`;
  return `<div class="view settings">${viewHead('Ustawienia|panelu', 'Ten ekran zapamiętuje swoje ustawienia osobno.')}
    <section class="card set-card"><div class="w-h">${ic('sun', 18)}<span>Wygląd</span></div>
      ${row('Styl', PIN.style ? 'Ten pulpit ma swój styl na stałe. Zmiana tutaj działa do odświeżenia strony.' : 'Klasyczny jak Tesla i Apple, Studio z grafitem i gradientami, Miękki (soft UI, wypukłe i wciśnięte kształty, jasny i ciemny) albo Kineskop: telewizor, zielony fosfor, rybie oko', seg([['classic', 'Klasyczny'], ['studio', 'Studio'], ['soft', 'Miękki'], ['crt', 'Kineskop']], D.style, 'style:', 'Styl'))}
      ${D.style === 'crt' ? row('Telewizor', PIN.tv ? 'Ten pulpit ma swój telewizor na stałe. Zmiana tutaj działa do odświeżenia strony.' : 'Na szerokim ekranie panel siedzi w szybie telewizora', seg([['wall', 'W ścianie'], ['esper', 'Esper']], D.tv, 'tv:', 'Telewizor')) : ''}
      ${D.style === 'crt' ? row('Dźwięki', 'Własne dźwięki terminala: klawisze, przybliżanie, zdjęcie, włączenie lampy, alarm garażu i bramy. 22:00-6:30 tylko ciche alarmy.', sw(D.sfx, 'sfx', 'Dźwięki')) : ''}
      ${D.style === 'crt' ? row('Rybie oko', 'Wypukła szyba kineskopu. Wyłącz, jeśli tablet zwalnia.', seg([['0', 'Wyłączone'], ['1', 'Lekkie'], ['2', 'Mocne']], String(D.fish), 'fish:', 'Rybie oko')) : ''}
      ${row('Pokaż lewą kolumnę', 'Ukryta daje więcej miejsca na kamery i kafle. Ten sam przycisk jest w lewym górnym rogu. Każdy pulpit pamięta to osobno.', sw(!D.sideOff, 'sidebar', 'Lewa kolumna'))}
      ${row('Lewa kolumna', 'Pogoda, domownicy i kalendarz albo schemat domu ze światłami na piętrach', seg([['info', 'Pogoda i domownicy'], ['house', 'Schemat domu']], D.side, 'side:', 'Lewa kolumna'))}
      ${row('Kolory', 'Auto: jasny w dzień, ciemny 22:00-6:30', seg([['auto', 'Auto'], ['light', 'Jasny'], ['dark', 'Ciemny']], D.theme, 'theme:', 'Kolory'))}
    </section>
    <section class="card set-card"><div class="w-h">${ic('grid', 18)}<span>Tablet na ścianie</span></div>
      ${row('Pełny ekran w Home Assistant', 'Bez menu HA po lewej i górnego paska. Ten sam przełącznik jest w lewym górnym rogu panelu, a ☰ obok niego otwiera menu HA. Domyślnie włączony na kontach bez uprawnień administratora, np. na tablecie.', sw(HAK.want(), 'haFull', 'Pełny ekran'))}
      ${row('Menu Home Assistant', 'Wysuwa menu HA: inne pulpity, ustawienia, profil', '<button class="btn ghost" data-act="haMenu">Otwórz menu</button>')}
      ${row('To jest tablet na ścianie', 'Włącza wygaszacz, alert z bramy i nocne przyciemnianie', sw(D.kiosk, 'dev:kiosk', 'Tablet na ścianie'))}
      ${row('Wygaszacz', 'Zegar, pogoda i plan dnia po chwili bez dotyku', sw(D.saver, 'dev:saver', 'Wygaszacz'))}
      ${D.saver ? row('Po jakim czasie', '', seg([[1, '1 min'], [2, '2 min'], [5, '5 min'], [10, '10 min']], D.saverMin, 'saverMin:', 'Czas')) : ''}
      ${row('Ktoś przy bramie', 'Kamera na pełny ekran, gdy Frigate wykryje osobę lub auto', sw(D.gate, 'dev:gate', 'Alert z bramy'))}
      ${index().bell ? row('Ktoś dzwoni', 'Kamera z bramy na pełny ekran, zdjęcie i opis, gdy ktoś naciśnie dzwonek', sw(D.bellPop, 'dev:bellPop', 'Okno dzwonka')) : ''}
      ${row('Nocą przyciemniony ekran', '22:00-6:30', sw(D.dim, 'dev:dim', 'Nocne przyciemnianie'))}
      ${row('Ten ekran gra muzykę', spkInfo(), sw(spkOn(), 'dev:spk', 'Ten ekran gra muzykę'))}
      ${row('Ciemny wygaszacz', 'Czarne tło i białe cyfry przez całą dobę, w Kineskopie bez jasnej obudowy telewizora', sw(D.savDark, 'dev:savDark', 'Ciemny wygaszacz'))}
      ${D.savDark ? '' : row('Wygaszacz nocą: odwrócone kolory', '22:00-6:30 czarny ekran i białe cyfry', sw(D.savInv, 'dev:savInv', 'Odwrócone kolory nocą'))}
      <div class="set-a"><button class="btn ghost" data-act="saverNow">${ic('moon', 18)}Pokaż wygaszacz teraz</button><button class="btn ghost" data-act="gateTest">${ic('cam', 18)}Sprawdź alert z bramy</button></div>
    </section>
    ${S.states['input_number.glosnosc_glosnika'] ? (() => { const v = num('input_number.glosnosc_glosnika'); const opts = [20, 35, 50, 65, 80, 100]; const near = Number.isFinite(v) ? opts.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) : 50;
      return `<section class="card set-card"><div class="w-h">${ic('speaker', 18)}<span>Głośnik w salonie</span><span class="sub">${Number.isFinite(v) ? f1(v, 0) + '%' : ''}</span></div>
      ${row('Głośność komunikatów', 'Nest Mini: brama otwiera się i zamyka, auto-zamknięcie garażu, brama otwarta za długo, dzwonek i opis osoby przy bramie', seg(opts.map((o) => [o, o + '%']), near, 'vol:', 'Głośność'))}
      <div class="set-a"><button class="btn ghost" data-act="volTest">${ic('speaker', 18)}Sprawdź głośność</button></div></section>`; })() : ''}
    ${S.me.admin ? `<section class="card set-card"><div class="w-h">${ic('pulse', 18)}<span>Encje dla panelu</span><span class="sub">puste = wykrywanie automatyczne</span></div>
      <div class="roles">${ROLE_LABELS.map(([k, label, d]) => `<label class="role"><span>${esc(label)}</span><select data-role="${k}"><option value="">auto: ${esc(X.roles[k] && !map[k] ? X.roles[k] : (map[k] ? '-' : 'nie znaleziono'))}</option>${lists[d].map((e) => `<option value="${esc(e)}" ${map[k] === e ? 'selected' : ''}>${esc(fname(e))} · ${esc(e)}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="set-a"><button class="btn" data-act="saveRoles">${ic('check', 18)}Zapisz dla wszystkich</button></div></section>` : ''}
    ${S.me.admin ? '<div class="hid-btns"><button data-act="show:elfy" aria-label="E">E</button><button data-act="show:santa" aria-label="M">M</button></div>' : ''}
    <p class="hint">${ic('info', 16)}${esc(S.me.name || 'Użytkownik')} · ${S.me.admin ? 'administrator' : 'rodzina'} · Dom ${esc(S.version || '')} · ${S.connected ? 'połączono' : 'brak połączenia'}</p>
  </div>`;
}
