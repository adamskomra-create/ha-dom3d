// ------------------------------------------------------------------ Ogrzewanie: strategia pompy (pakiety pompa_*), ciepła woda, taryfa G12w, statystyki
const HE = {
  coMode: 'input_select.pompa_co_tryb', coCel: 'input_number.pompa_co_cel', coObn: 'input_number.pompa_co_obnizenie', coPrz: 'input_number.pompa_co_przerwa',
  coHist: 'input_number.pompa_co_histereza', coOn: 'input_boolean.pompa_co_grzeje',
  cwuMode: 'input_select.pompa_cwu_tryb', cwuTania: 'input_boolean.pompa_cwu_tylko_tania', cwuMin: 'input_number.pompa_cwu_min_awaryjne', cwuWait: 'input_boolean.pompa_cwu_czeka',
  zone: 'binary_sensor.pompa_strefa_tania', weekend: 'input_boolean.pompa_tania_weekend',
  nOd: 'input_datetime.pompa_noc_od', nDo: 'input_datetime.pompa_noc_do', dOd: 'input_datetime.pompa_dzien_od', dDo: 'input_datetime.pompa_dzien_do',
  pC: 'input_number.pompa_cena_tania', pP: 'input_number.pompa_cena_droga', thermo: 'climate.thermostat_hc1',
  stats: [['sensor.pompa_praca_sprezarki_dzis', 'Sprężarka dziś', 'h'], ['sensor.pompa_starty_sprezarki_dzis', 'Starty sprężarki dziś', 'n'],
    ['sensor.pompa_grzanie_cwu_dzis', 'Grzanie wody dziś', 'h'], ['sensor.pompa_praca_grzalki_dzis', 'Grzałka dziś', 'h'], ['sensor.pompa_praca_sprezarki_7_dni', 'Sprężarka 7 dni', 'h']],
};
const CO_HELP = { 'HA nie steruje': 'Pompa grzeje na własnym termostacie, HA niczego nie zmienia.', 'Do temperatury': 'Grzeje do celu o każdej porze, potem przerwa z obniżeniem.',
  'Do temperatury w taniej strefie': 'Dogrzewa dom tylko w taniej strefie. W drogiej trzyma niższą temperaturę.' };
const CWU_HELP = { Teraz: '„Podgrzej wodę” grzeje od razu.', 'W taniej strefie': '„Podgrzej wodę” czeka na tanią strefę.' };
const has = (e) => !!S.states[e];
function fmtH(h) { if (!Number.isFinite(h)) return '–'; const m = Math.round(h * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); }
function hRow(label, sub, ctl) { return `<div class="set"><div><b>${esc(label)}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</div>${ctl}</div>`; }
function hStep(e, label, sub, dec) {
  if (!has(e)) return '';
  const v = num(e); const step = +(attr(e, 'step') ?? 0.5); const u = String(attr(e, 'unit_of_measurement') || '').replace('°C', '°');
  const d = dec ?? (step < 0.1 ? 2 : step < 1 ? 1 : 0);
  return hRow(label, sub, `<div class="stepper sm" data-stop><button data-act="num:${esc(e)}:-1" aria-label="${esc(label)}: mniej">${ic('minus', 18)}</button><div><b>${Number.isFinite(v) ? f1(v, d) : '–'}${esc(/^[a-zł]/i.test(u) ? ' ' + u : u)}</b></div><button data-act="num:${esc(e)}:1" aria-label="${esc(label)}: więcej">${ic('plus', 18)}</button></div>`);
}
function hSeg(e, label, help, names) {
  if (!has(e)) return '';
  const opts = attr(e, 'options') || [];
  return hRow(label, help ? help[sv(e)] || '' : '', seg(opts.map((o) => [o, (names && names[o]) || o]), sv(e), 'opt:' + e + ':', label));
}
function hSw(e, label, sub) { return has(e) ? hRow(label, sub, sw(sv(e) === 'on', 'tgl:' + e, label)) : ''; }
function tm(e) { return has(e) && ok(e) ? String(sv(e)).slice(0, 5) : '–'; }
function viewHeat() {
  if (!S.me.admin) return viewHome(false);
  const X = index(); const R = X.roles; const h = houseTemp();
  const cheap = has(HE.zone) ? sv(HE.zone) === 'on' : g12w();
  const th = has(HE.thermo) ? { cur: num2(attr(HE.thermo, 'current_temperature')), set: num2(attr(HE.thermo, 'temperature')), act: attr(HE.thermo, 'hvac_action') } : null;
  const comp = R.hp_compressor ? sv(R.hp_compressor) === 'on' : null;
  const coOn = has(HE.coOn) && sv(HE.coOn) === 'on';
  const dhw = R.hp_dhw ? num(R.hp_dhw) : NaN;
  const pw = R.hp_power ? num(R.hp_power) : NaN;
  const kw = Number.isFinite(pw) ? (unit(R.hp_power) === 'W' ? pw / 1000 : pw) : NaN;
  const wk = has(HE.weekend) ? sv(HE.weekend) === 'on' : null;
  const stats = HE.stats.filter(([e]) => has(e)).map(([e, l, u]) => `<div><span>${l}</span><b>${u === 'h' ? fmtH(num(e)) : f1(num(e), 0)}</b></div>`).join('');
  const tag = (t, cls) => `<span class="tag ${cls || ''}">${t}</span>`;
  return `<div class="view heat">${viewHead('Sterowanie|ogrzewaniem', `${Number.isFinite(h.t) ? f1(h.t) + '° w domu' : 'brak odczytu'} · ${cheap ? 'tania strefa' : 'droga strefa'}`)}
    <div class="he-grid">
      <section class="card set-card"><div class="w-h">${ic('flame', 18)}<span>Ogrzewanie domu</span>${has(HE.coOn) ? tag(coOn ? 'dom się dogrzewa' : 'przerwa', coOn ? 'heat' : '') : ''}${tag(cheap ? 'tania strefa' : 'droga strefa', cheap ? 'acc' : 'warn')}</div>
        <div class="kv he-kv"><div><span>W domu</span><b>${Number.isFinite(h.t) ? f1(h.t) + '°' : '–'}</b></div>${has(HE.coCel) ? `<div><span>Cel</span><b>${f1(num(HE.coCel))}°</b></div>` : ''}${th && Number.isFinite(th.set) ? `<div><span>Termostat pompy</span><b>${f1(th.set)}°</b></div>` : ''}${comp !== null ? `<div><span>Sprężarka</span><b>${comp ? 'pracuje' : 'stoi'}${comp && Number.isFinite(kw) ? ' · ' + f1(kw, 1) + ' kW' : ''}</b></div>` : ''}</div>
        ${hSeg(HE.coMode, 'Tryb', CO_HELP, { 'HA nie steruje': 'Bez HA', 'Do temperatury': 'Do temperatury', 'Do temperatury w taniej strefie': 'W taniej strefie' })}
        ${hStep(HE.coCel, 'Temperatura w domu - cel', 'Do tej temperatury pompa dogrzewa dom', 1)}
        ${hStep(HE.coObn, 'Obniżenie w przerwie', 'O ile niżej trzyma dom, gdy nie grzeje', 1)}
        ${hStep(HE.coPrz, 'Termostat w przerwie', 'Nastawa pompy, gdy dom jest ciepły', 1)}
        ${hStep(HE.coHist, 'Włącz ponownie po spadku o', 'Ile musi się ochłodzić, zanim znowu ruszy', 1)}
      </section>
      <section class="card set-card"><div class="w-h">${ic('drop', 18)}<span>Ciepła woda</span>${has(HE.cwuWait) && sv(HE.cwuWait) === 'on' ? tag('czeka na tanią strefę', 'warn') : ''}</div>
        <div class="kv he-kv"><div><span>Woda teraz</span><b>${Number.isFinite(dhw) ? f1(dhw, 0) + '°' : '–'}</b></div>${has('sensor.pompa_grzanie_cwu_dzis') ? `<div><span>Grzanie dziś</span><b>${fmtH(num('sensor.pompa_grzanie_cwu_dzis'))}</b></div>` : ''}</div>
        ${hSeg(HE.cwuMode, 'Dogrzewanie na żądanie', CWU_HELP)}
        ${hSw(HE.cwuTania, 'Woda tylko w taniej strefie', 'W drogiej strefie pompa nie grzeje wody, chyba że spadnie poniżej minimum')}
        ${hStep(HE.cwuMin, 'Minimum awaryjne', 'Poniżej tej temperatury grzeje zawsze', 0)}
        ${X.cwu ? `<div class="set-a"><button class="btn ghost" data-act="cwu:${esc(X.cwu)}">${ic('drop', 18)}Podgrzej wodę</button></div>` : ''}
      </section>
      <section class="card set-card"><div class="w-h">${ic('clock', 18)}<span>Taryfa G12w</span>${tag(cheap ? 'teraz tania' : 'teraz droga', cheap ? 'acc' : 'warn')}</div>
        <div class="kv he-kv"><div><span>Noc</span><b>${tm(HE.nOd)}-${tm(HE.nDo)}</b></div><div><span>Dzień</span><b>${tm(HE.dOd)}-${tm(HE.dDo)}</b></div><div><span>Weekend</span><b class="${wk === false ? 'warnc' : ''}">${wk === null ? '–' : wk ? 'cały tani' : 'jak w tygodniu'}</b></div></div>
        ${hSw(HE.weekend, 'Tania strefa w weekendy', wk === false ? 'Wyłączone, a w G12w cały weekend jest tani - pompa nie korzysta z tańszego prądu w sobotę i niedzielę' : 'Sobota i niedziela w całości w taniej strefie')}
        ${hStep(HE.pC, 'Cena kWh - tania', '', 2)}
        ${hStep(HE.pP, 'Cena kWh - droga', '', 2)}
      </section>
      <section class="card set-card"><div class="w-h">${ic('fan', 18, comp ? 'spin' : '')}<span>Pompa ciepła</span>${comp !== null ? tag(comp ? 'sprężarka pracuje' : 'sprężarka stoi', comp ? 'heat' : '') : ''}</div>
        <div class="kv he-kv">${R.hp_flow ? `<div><span>Zasilanie</span><b>${f1(num(R.hp_flow))}°</b></div>` : ''}${R.hp_return ? `<div><span>Powrót</span><b>${f1(num(R.hp_return))}°</b></div>` : ''}<div><span>Na zewnątrz</span><b>${f1(outside())}°</b></div>${Number.isFinite(kw) ? `<div><span>Moc</span><b>${f1(kw, 2)} kW</b></div>` : ''}${th && Number.isFinite(th.cur) ? `<div><span>Termostat widzi</span><b>${f1(th.cur)}°</b></div>` : ''}</div>
        ${stats ? `<h3 class="sub-h">Praca</h3><div class="kv he-kv">${stats}</div>` : ''}
      </section>
    </div></div>`;
}
function num2(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; }

// ------------------------------------------------------------------ odkurzacz (Roborock; zapasowo dowolny vacuum.*)
const VAC_ST = { starting: 'startuje', charger_disconnected: 'poza ładowarką', idle: 'czeka', remote_control_active: 'sterowanie ręczne', cleaning: 'sprząta', returning_home: 'wraca do bazy',
  manual_mode: 'tryb ręczny', charging: 'ładuje się', charging_problem: 'problem z ładowaniem', paused: 'pauza', spot_cleaning: 'sprząta punktowo', error: 'błąd', shutting_down: 'wyłącza się',
  updating: 'aktualizacja', docking: 'dokuje', going_to_target: 'jedzie do celu', zoned_cleaning: 'sprząta strefę', segment_cleaning: 'sprząta pokoje', emptying_the_bin: 'opróżnia pojemnik',
  washing_the_mop: 'myje mop', going_to_wash_the_mop: 'jedzie umyć mop', charging_complete: 'naładowany', device_offline: 'offline', air_drying_stopping: 'suszy mop',
  docked: 'w bazie', returning: 'wraca do bazy', unavailable: 'brak połączenia', unknown: 'brak danych' };
const VAC_MODE = { vacuum: 'Odkurzanie', vac_and_mop: 'Odkurzanie i mop', mop: 'Tylko mop' };
const VAC_MOP = { off: 'Wył.', slight: 'Lekko', low: 'Nisko', gentle: 'Delikatnie', medium: 'Średnio', moderate: 'Umiark.', high: 'Mocno', extreme: 'Maks.' };
const VAC_FAN = { off: 'Wył.', quiet: 'Cicho', balanced: 'Normalnie', standard: 'Normalnie', turbo: 'Turbo', max: 'Max', max_plus: 'Max+', gentle: 'Delikatnie', strong: 'Mocno', smart_mode: 'Auto', custom: 'Własne' };
function vacuumMain() {
  const X = index(); const vs = Object.keys(S.states).filter((e) => e.startsWith('vacuum.') && !X.skip(e) && !/_3d$/.test(e));
  const score = (e) => (ok(e) ? 4 : 0) + (X.plat(e) === 'roborock' ? 2 : 0) + ((attr(e, 'fan_speed_list') || []).length ? 1 : 0);
  return vs.sort((a, b) => score(b) - score(a))[0] || null;
}
function vacuum() {
  const e = vacuumMain(); if (!e) return null;
  const base = e.slice(7); const ids = Object.keys(S.states);
  const f = (dom, re) => ids.find((x) => x.startsWith(dom + '.' + base + '_') && re.test(x.slice(dom.length + base.length + 2))) || null;
  const v = {
    e, name: fname(e).replace(/^saros\s*10r$/i, 'Odkurzacz'), st: sv(e),
    status: f('sensor', /^status$/), batt: f('sensor', /^(bateria|battery)$/), lastEnd: f('sensor', /(koniec_ostatniego|last_clean_end)/), area: f('sensor', /^(obszar_sprzatania|cleaning_area)$/),
    prog: f('sensor', /cleaning_progress/), err: f('sensor', /^(blad_odkurzacza|vacuum_error)$/),
    mode: f('select', /cleaning_mode$/), mop: f('select', /(intensywnosc_mopa|mop_intensity)/), map: f('image', /map/),
    noWater: f('binary_sensor', /^(brak_wody|water_shortage)$/), dirty: f('binary_sensor', /dirty_water/), clean: f('binary_sensor', /clean_water/),
    maint: [[/szczotki_glownej|main_brush/, 'Szczotka główna'], [/szczotki_bocznej|side_brush/, 'Szczotka boczna'], [/filtrowania|filter/, 'Filtr'], [/sensora|sensor_time/, 'Czujniki'], [/strainer/, 'Sitko stacji']]
      .map(([re, l]) => { const x = f('sensor', re); return x ? { e: x, l, h: num(x) } : null; }).filter(Boolean),
  };
  const raw = v.status && ok(v.status) ? sv(v.status) : v.st;
  v.label = VAC_ST[raw] || raw; v.raw = raw;
  v.cleaning = ['cleaning', 'segment_cleaning', 'zoned_cleaning', 'spot_cleaning', 'going_to_target', 'starting'].includes(raw) || v.st === 'cleaning';
  v.paused = raw === 'paused' || v.st === 'paused';
  v.home = ['docked', 'charging', 'charging_complete', 'emptying_the_bin', 'washing_the_mop', 'air_drying_stopping'].includes(raw) || v.st === 'docked';
  v.battery = v.batt ? num(v.batt) : num2(attr(e, 'battery_level'));
  v.errText = v.err && ok(v.err) && !/^(none|no_error|brak)$/i.test(sv(v.err)) ? sv(v.err).replace(/_/g, ' ') : (v.st === 'error' ? 'błąd' : '');
  v.dock = [[v.noWater, 'brak czystej wody'], [v.dirty, 'pełny zbiornik brudnej wody'], [v.clean, 'pusty zbiornik czystej wody']].filter(([x]) => x && sv(x) === 'on').map(([, t]) => t);
  v.last = v.lastEnd && ok(v.lastEnd) ? new Date(sv(v.lastEnd)) : null;
  return v;
}
function vacBtns(v, big) {
  const b = (cmd, icon, t, cls) => `<button class="btn ${cls || 'ghost'} ${big ? '' : 'sm'}" data-act="vac:${cmd}">${ic(icon, 18)}${t}</button>`;
  return `<div class="row-btns vac-btns" data-stop>${v.cleaning ? b('pause', 'pause', 'Pauza') : b('start', 'play', v.paused ? 'Wznów' : 'Sprzątaj', 'acc')}${!v.home ? b('return_to_base', 'home', 'Do bazy') : ''}${big ? b('locate', 'bell', 'Znajdź') : ''}</div>`;
}
function wVacuum() {
  const v = vacuum(); if (!v) return '';
  const p = v.prog && v.cleaning ? num(v.prog) : NaN;
  const warn = v.errText || v.dock[0] || '';
  return `<section class="card w-vac ${v.cleaning ? 'run' : ''}" data-act="sheet:vac">
    <div class="w-h">${ic('robot', 18)}<span>Odkurzacz</span><span class="tag ${v.cleaning ? 'acc' : warn ? 'warn' : ''}">${esc(v.label)}</span></div>
    <div class="w-wash-b">${ring(Number.isFinite(p) ? p : (Number.isFinite(v.battery) ? v.battery : 0), 58, 6)}<div><b>${Number.isFinite(p) ? f1(p, 0) + '% sprzątania' : Number.isFinite(v.battery) ? f1(v.battery, 0) + '% baterii' : esc(v.label)}</b>
      <span class="sub">${warn ? esc(warn) : v.last ? 'ostatnio ' + esc(rel(v.last)) + (v.area && ok(v.area) ? ' · ' + f1(num(v.area), 0) + ' m²' : '') : ''}</span></div></div>
    ${vacBtns(v, false)}
  </section>`;
}
function shVac() {
  const v = vacuum(); if (!v) return null;
  const fl = attr(v.e, 'fan_speed_list') || []; const fan = attr(v.e, 'fan_speed');
  const p = v.prog && v.cleaning ? num(v.prog) : NaN;
  const mapUrl = v.map ? attr(v.map, 'entity_picture') : null;
  const body = `${v.errText || v.dock.length ? `<div class="banner warn">${ic('alert', 16)}<span>${esc([v.errText, ...v.dock].filter(Boolean).join(' · '))}</span></div>` : ''}
    <div class="kv"><div><span>Stan</span><b>${esc(v.label)}</b></div><div><span>Bateria</span><b>${Number.isFinite(v.battery) ? f1(v.battery, 0) + '%' : '–'}</b></div>${Number.isFinite(p) ? `<div><span>Postęp</span><b>${f1(p, 0)}%</b></div>` : ''}${v.last ? `<div><span>Ostatnio</span><b>${esc(rel(v.last))}</b></div>` : ''}${v.area && ok(v.area) ? `<div><span>Ostatni obszar</span><b>${f1(num(v.area), 0)} m²</b></div>` : ''}</div>
    ${vacBtns(v, true)}
    ${v.mode && ok(v.mode) ? hRow('Tryb', '', seg((attr(v.mode, 'options') || []).map((o) => [o, VAC_MODE[o] || o]), sv(v.mode), 'opt:' + v.mode + ':', 'Tryb sprzątania')) : ''}
    ${fl.length ? hRow('Ssanie', '', seg(fl.map((o) => [o, VAC_FAN[o] || o]), fan, 'fan:', 'Siła ssania')) : ''}
    ${v.mop && ok(v.mop) ? hRow('Mop', 'Ile wody na mopie', seg((attr(v.mop, 'options') || []).filter((o) => o !== 'off').map((o) => [o, VAC_MOP[o] || o]), sv(v.mop), 'opt:' + v.mop + ':', 'Intensywność mopa')) : ''}
    ${mapUrl ? `<img class="vac-map" alt="Mapa sprzątania" src="${esc(mapUrl)}">` : ''}
    ${v.maint.length ? `<h3 class="sub-h">Konserwacja</h3><div class="list">${v.maint.map((m) => `<div class="li"><span>${esc(m.l)}</span><b class="${m.h <= 0 ? 'warnc' : ''}">${!Number.isFinite(m.h) ? '–' : m.h <= 0 ? 'do wymiany lub czyszczenia' : 'jeszcze ' + fmtH(m.h)}</b></div>`).join('')}</div>` : ''}`;
  return { title: v.name || 'Odkurzacz', sub: esc(v.label), icon: 'robot', iconOn: v.cleaning, body, cls: 'sh-wide sh-vac' };
}

// ------------------------------------------------------------------ pralka (Home Connect): program, przyciski, drzwi, blokada
function washerHC() {
  const ids = Object.keys(S.states);
  const f = (re) => ids.find((e) => re.test(e) && ok(e)) || ids.find((e) => re.test(e)) || null;
  return { prog: f(/^select\.pralka_program_pl$/) || f(/^select\..*pralka.*selected_program$/), start: f(/^script\.pralka_start/),
    pause: f(/^button\..*pralka.*pause/), resume: f(/^button\..*pralka.*resume/), stop: f(/^button\..*pralka.*stop/),
    door: f(/^sensor\..*pralka.*_door$/), lock: f(/^switch\..*pralka.*(blokada|child)/), remote: f(/^binary_sensor\..*pralka.*remote_start$/), stPl: f(/^sensor\.pralka_stan_pl$/) };
}
const DOOR_PL = { locked: 'zablokowane', open: 'otwarte', closed: 'zamknięte' };
function washBtns(w, hc, big) {
  const b = (act, icon, t, cls) => `<button class="btn ${cls || 'ghost'} ${big ? '' : 'sm'}" data-act="${act}">${ic(icon, 18)}${t}</button>`;
  const av = (x) => x && S.states[x] && sv(x) !== 'unavailable';
  const lab = norm(w.label); const paused = /pauz/.test(lab); const delayed = /opozn|delayed/.test(lab);
  const canStart = av(hc.start) && !w.running && !paused && !delayed && (!hc.remote || sv(hc.remote) === 'on');
  const out = [];
  if (canStart) out.push(b('run:' + hc.start, 'play', 'Start', 'acc'));
  if (w.running && av(hc.pause)) out.push(b('press:' + hc.pause, 'pause', 'Pauza'));
  if (paused && av(hc.resume)) out.push(b('press:' + hc.resume, 'play', 'Wznów', 'acc'));
  if ((w.running || paused || delayed) && av(hc.stop)) out.push(b('press:' + hc.stop, 'x', delayed ? 'Anuluj start' : 'Stop'));
  return out.length ? `<div class="row-btns wash-btns" data-stop>${out.join('')}</div>` : '';
}

// ------------------------------------------------------------------ Xbox: konsola (media_player) + profil gracza (sensory integracji Xbox)
function xbox() {
  const X = index(); const ids = Object.keys(S.states);
  const mp = ids.find((e) => e.startsWith('media_player.') && (X.plat(e) === 'xbox' || /xbox/.test(e)) && !X.skip(e)); if (!mp) return null;
  const xb = (e) => X.plat(e) === 'xbox';
  const gamer = ids.find((e) => e.startsWith('binary_sensor.') && xb(e) && S.states['sensor.' + e.slice(14) + '_gamerscore']) || null;
  const base = gamer ? gamer.slice(14) : null;
  const g = (k) => (base && S.states['sensor.' + base + '_' + k] ? 'sensor.' + base + '_' + k : null);
  const pickImg = (keys) => (base ? keys.map((k) => 'image.' + base + '_' + k).find((e) => S.states[e] && attr(e, 'entity_picture')) : null);
  const img = pickImg(['box_art', 'poster', 'now_playing', 'titled_hero_art']); const hero = pickImg(['titled_hero_art', 'superhero_art', 'branded_key_art', 'box_art', 'poster']);
  const sF = ids.find((e) => e.startsWith('sensor.') && xb(e) && /free_space/.test(e)); const sT = ids.find((e) => e.startsWith('sensor.') && xb(e) && /total_space/.test(e));
  const game = g('now_playing') && ok(g('now_playing')) ? sv(g('now_playing')) : '';
  let detail = g('status') && ok(g('status')) ? sv(g('status')) : '';
  if (game && detail.startsWith(game)) detail = detail.slice(game.length).replace(/^\s*[-–:]\s*/, '');
  if (/^(online|offline|home|ekran główny)$/i.test(detail)) detail = '';
  const inG = base && S.states['binary_sensor.' + base + '_in_game'] ? sv('binary_sensor.' + base + '_in_game') === 'on' : false;
  return { mp, on: !['off', 'unavailable', 'standby', 'unknown'].includes(sv(mp)), st: sv(mp), game, detail, inGame: inG,
    online: gamer ? sv(gamer) === 'on' : null, gamer: gamer ? fname(gamer) : '', score: g('gamerscore') ? num(g('gamerscore')) : NaN,
    pic: img ? attr(img, 'entity_picture') : null, hero: hero ? attr(hero, 'entity_picture') : null, free: sF ? num(sF) : NaN, total: sT ? num(sT) : NaN, muted: !!attr(mp, 'is_volume_muted') };
}
function xbBtns(x, big) {
  const b = (act, icon, t, cls, lab) => `<button class="btn ${cls || 'ghost'} ${big ? '' : 'sm'} ${t ? '' : 'ico'}" data-act="${act}" aria-label="${esc(lab || t)}">${ic(icon, 18)}${t}</button>`;
  if (!x.on) return `<div class="row-btns" data-stop>${b('mp:turn_on', 'power', 'Włącz', 'acc')}</div>`;
  return `<div class="row-btns" data-stop>${b('mp:media_play_pause', 'pause', big ? 'Pauza / graj' : '', '', 'Pauza lub graj')}${b('mp:volume_down', 'minus', '', '', 'Ciszej')}${b('mp:volume_up', 'plus', '', '', 'Głośniej')}${b('mp:mute', 'mute', big ? (x.muted ? 'Włącz dźwięk' : 'Wycisz') : '', '', 'Wycisz')}${b('mp:turn_off', 'power', big ? 'Wyłącz' : '', '', 'Wyłącz konsolę')}</div>`;
}
function wXbox() {
  const x = xbox(); if (!x) return '';
  const tag = x.inGame ? 'w grze' : x.on ? 'włączona' : 'wyłączona';
  return `<section class="card w-xbox ${x.on ? 'on' : ''}" data-act="sheet:xbox">
    <div class="w-h">${ic('game', 18)}<span>Xbox</span><span class="tag ${x.inGame ? 'acc' : ''}">${tag}</span></div>
    <div class="xb-b">${x.pic && (x.on || x.inGame) ? `<img class="xb-art" alt="" src="${esc(x.pic)}">` : `<span class="xb-ph">${ic('game', 28)}</span>`}
      <div><b>${esc(x.game || (x.on ? 'Ekran główny' : 'Konsola wyłączona'))}</b>${x.detail ? `<span class="sub">${esc(x.detail)}</span>` : ''}${x.gamer && x.online ? `<span class="sub">${esc(x.gamer)} gra</span>` : ''}</div></div>
    ${xbBtns(x, false)}
  </section>`;
}
function shXbox() {
  const x = xbox(); if (!x) return null;
  const used = Number.isFinite(x.total) && Number.isFinite(x.free) ? x.total - x.free : NaN;
  const body = `${x.hero || x.pic ? `<img class="xb-hero" alt="${esc(x.game || 'Xbox')}" src="${esc(x.hero || x.pic)}">` : ''}
    <div class="kv"><div><span>Konsola</span><b>${x.on ? 'włączona' : 'wyłączona'}</b></div>${x.game ? `<div><span>Gra</span><b>${esc(x.game)}</b></div>` : ''}${x.detail ? `<div><span>W grze</span><b>${esc(x.detail)}</b></div>` : ''}
    ${x.gamer ? `<div><span>Gracz</span><b>${esc(x.gamer)}${x.online === false ? ' · offline' : ''}</b></div>` : ''}${Number.isFinite(x.score) ? `<div><span>Gamerscore</span><b>${f1(x.score, 0)}</b></div>` : ''}
    ${Number.isFinite(x.free) ? `<div><span>Wolne miejsce</span><b class="${x.free < 50 ? 'warnc' : ''}">${f1(x.free, 0)} GB${Number.isFinite(x.total) ? ' z ' + f1(x.total, 0) : ''}</b></div>` : ''}</div>
    ${Number.isFinite(used) && x.total > 0 ? `<div class="xb-disk" role="img" aria-label="Zajęte ${f1(used / x.total * 100, 0)}% dysku"><i style="width:${(used / x.total * 100).toFixed(1)}%"></i></div>` : ''}
    ${xbBtns(x, true)}`;
  return { title: 'Xbox', sub: esc(x.game || (x.on ? 'włączona' : 'wyłączona')), icon: 'game', iconOn: x.on, body, cls: 'sh-wide sh-xbox' };
}

// ------------------------------------------------------------------ gniazdko z harmonogramem (choinka)
// choinka jako ikona-przycisk: zapalona = migające lampki, zgaszona = lampki bez światła
const TREE_BULBS = [[15, 10.6, '#FFD54A'], [18.3, 12.2, '#FF5A5A'], [12.6, 16.6, '#4FC3F7'], [16.6, 15.4, '#FFD54A'], [20, 17.6, '#B388FF'], [11, 22.6, '#FF5A5A'], [15, 21, '#4FC3F7'], [19, 23, '#FFD54A'], [21.6, 22.4, '#FF8A3D']];
function treeArt(on, s = 30) {
  return `<svg class="tree-art ${on ? 'lit' : ''}" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 32 32">
    <rect class="ta-trunk" x="14" y="25" width="4" height="4.6" rx="1"/>
    <path class="ta-green" d="M16 5L9.6 13.2H12.7L7.6 19.4H10.9L5.6 25.6H26.4L21.1 19.4H24.4L19.3 13.2H22.4Z"/>
    ${TREE_BULBS.map(([x, y, c], i) => `<circle class="tb" cx="${x}" cy="${y}" r="1.6" style="--c:${c};--d:-${((i * 0.53) % 1.7).toFixed(2)}s;--t:${(1.1 + (i % 3) * 0.4).toFixed(2)}s"/>`).join('')}
    <path class="ta-star" d="M16.00 1.30L16.79 3.31L18.95 3.44L17.28 4.82L17.82 6.91L16.00 5.75L14.18 6.91L14.72 4.82L13.05 3.44L15.21 3.31Z"/>
  </svg>`;
}
function siTree() {
  const t = timedPlugs()[0]; if (!t) return '';
  return `<button class="si-tree ${t.on ? 'lit' : ''}" data-act="tgl:${esc(t.e)}" aria-pressed="${t.on}" aria-label="${t.on ? 'Zgaś' : 'Zapal'}: ${esc(t.name)}" title="${esc(t.name)}: ${t.on ? 'świeci' : 'zgaszona'}" ${t.okk ? '' : 'disabled'}>${treeArt(t.on, 64)}</button>`;
}
function plugNext(t) {
  const sched = t.sched && sv(t.sched) === 'on';
  if (!sched || !t.tOn || !t.tOff) return 'harmonogram wyłączony';
  return t.on ? 'zgaśnie o ' + tm(t.tOff) : 'zaświeci o ' + tm(t.tOn);
}
function wPlugs() {
  return timedPlugs().map((t) => {
    const p = t.pw && ok(t.pw) ? num(t.pw) : NaN; const pe = plugEnergy(t);
    return `<section class="card w-plug ${t.on ? 'on' : ''}" data-act="sheet:plug:${esc(t.e)}">
      <div class="w-h">${ic('tree', 18)}<span>${esc(t.name)}</span><span class="tag ${t.on ? 'acc' : ''}">${!t.okk ? 'brak połączenia' : t.on ? 'świeci' : 'zgaszona'}</span></div>
      <div class="plug-b"><button class="plug-pw ${t.on ? 'on' : ''}" data-act="tgl:${esc(t.e)}" aria-pressed="${t.on}" aria-label="${t.on ? 'Zgaś' : 'Zapal'}: ${esc(t.name)}" ${t.okk ? '' : 'disabled'}>${ic('power', 26)}</button>
        <div><b>${t.on ? (Number.isFinite(p) ? f1(p, 1) + ' W' : 'Świeci') : 'Zgaszona'}</b><span class="sub">${esc(plugNext(t))}</span>${pe ? `<span class="sub plug-use">${ic('bolt', 13)}<span class="nw">Dziś ${whTxt(pe.today.kwh)}</span>${pe.priced ? ` <span class="nw">· ${zlTxt(pe.today.cost)}</span>` : ''}</span>` : ''}</div></div>
    </section>`;
  }).join('');
}
function tmStep(e, label) {
  return hRow(label, '', `<div class="stepper sm" data-stop><button data-act="tm:${esc(e)}:-30" aria-label="${esc(label)}: 30 minut wcześniej">${ic('minus', 18)}</button><div><b>${tm(e)}</b></div><button data-act="tm:${esc(e)}:30" aria-label="${esc(label)}: 30 minut później">${ic('plus', 18)}</button></div>`);
}
function plugUse(t, p) {
  if (!t.pw && !t.en) return '';
  const pe = plugEnergy(t);
  const kv = `<div class="kv"><div><span>Teraz</span><b>${t.on && Number.isFinite(p) ? f1(p, 1) + ' W' : t.on ? '–' : '0 W'}</b></div>
    ${t.en ? `<div><span>Dziś</span><b>${pe ? whTxt(pe.today.kwh) : '…'}</b>${pe && pe.priced ? `<small class="muted">${zlTxt(pe.today.cost)}</small>` : ''}</div>
    <div><span>Ostatnie 7 dni</span><b>${pe ? whTxt(pe.week) : '…'}</b>${pe && pe.priced ? `<small class="muted">${zlTxt(pe.weekCost)}</small>` : ''}</div>
    <div><span>Od podłączenia</span><b>${pe ? whTxt(pe.total) : '…'}</b></div>` : ''}</div>`;
  const used = pe ? pe.days.filter((d) => d.kwh > 0).length : 0;
  const maxD = pe ? Math.max(...pe.days.map((d) => d.kwh), 0.001) : 1;
  const bars = pe && used >= 2 ? `<div class="ebars sm" role="img" aria-label="Zużycie w ostatnich 8 dniach">${pe.days.map((d, k) => { const dt = new Date(d.t); const today = k === pe.days.length - 1; return `<div class="eb ${today ? 'today' : ''}" title="${whTxt(d.kwh)}${Number.isFinite(d.cost) ? ' · ' + zlTxt(d.cost) : ''}"><span class="eb-v">${d.kwh > 0 ? f1(d.kwh * 1000, 0) : ''}</span><div class="eb-col"><i class="p" style="height:${(d.peak / maxD * 100).toFixed(1)}%"></i><i class="c" style="height:${(d.cheap / maxD * 100).toFixed(1)}%"></i></div><span class="eb-d">${today ? 'dziś' : DAYS3[dt.getDay()]}</span></div>`; }).join('')}</div><div class="legend plug-leg"><span>Wh dziennie</span><span><i class="zc"></i>tania strefa</span><span><i class="zp"></i>droga strefa</span></div>` : '';
  return `<div class="sub-h">Zużycie prądu</div>${kv}${bars}${pe && pe.priced ? '<p class="muted">Koszt liczony z cen G12w w HA, wg strefy, w której przybywało prądu.</p>' : ''}`;
}
function shPlug(e) {
  const t = timedPlugs().find((x) => x.e === e) || timedPlugs()[0]; if (!t) return null;
  const p = t.pw && ok(t.pw) ? num(t.pw) : NaN; const sched = t.sched && sv(t.sched) === 'on';
  const body = `<div class="plug-big"><button class="plug-pw big ${t.on ? 'on' : ''}" data-act="tgl:${esc(t.e)}" aria-pressed="${t.on}" aria-label="${t.on ? 'Zgaś' : 'Zapal'}: ${esc(t.name)}" ${t.okk ? '' : 'disabled'}>${ic('power', 40)}</button>
      <div><b>${!t.okk ? 'Brak połączenia' : t.on ? 'Świeci' : 'Zgaszona'}</b><span class="sub">${Number.isFinite(p) && t.on ? f1(p, 1) + ' W · ' : ''}${esc(plugNext(t))}</span></div></div>
    ${t.sched ? hSw(t.sched, 'Włączaj i wyłączaj automatycznie', 'Codziennie o tych samych godzinach') : ''}
    ${sched && t.tOn ? tmStep(t.tOn, 'Zaświeć o') : ''}${sched && t.tOff ? tmStep(t.tOff, 'Zgaś o') : ''}
    ${plugUse(t, p)}`;
  return { title: t.name, sub: !t.okk ? 'brak połączenia' : t.on ? 'świeci' : 'zgaszona', icon: 'tree', iconOn: t.on, body, cls: 'sh-plug' };
}

// ------------------------------------------------------------------ muzyka (Music Assistant: Apple Music i inne źródła)
const MUS_PL = { playing: 'gra', paused: 'pauza', idle: 'gotowy', on: 'włączony', off: 'wyłączony', unavailable: 'niedostępny', buffering: 'ładuje' };
S.mus = { tab: ['pl', 'search', 'recent', 'radio'].includes(LS.get('musTab', 'pl')) ? LS.get('musTab', 'pl') : 'pl', q: '', lists: {}, busy: {}, items: {} };
const MUS_AUTO = [[/^500 random/i, '500 losowych utworów'], [/^all favorited/i, 'Wszystkie ulubione'], [/^infinite mix \(fav/i, 'Mix bez końca: ulubione'], [/^infinite mix \(lib/i, 'Mix bez końca: biblioteka'],
  [/^random album/i, 'Losowy album'], [/^random artist/i, 'Losowy wykonawca'], [/^recently added/i, 'Ostatnio dodane'], [/^recently played/i, 'Ostatnio grane']];
function musItem(i) {
  if (!i || !i.uri) return null;
  const who = Array.isArray(i.artists) ? i.artists.map((a) => a && a.name).filter(Boolean).join(', ') : (i.owner || '');
  return { uri: i.uri, type: i.media_type || 'track', name: i.name || '', sub: [who, i.album && i.album.name].filter(Boolean).join(' · '), img: typeof i.image === 'string' ? i.image : (i.image && i.image.path) || '' };
}
async function musLoad(kind) {
  if (S.mus.busy[kind]) return; S.mus.busy[kind] = true; schedule();
  const lib = (t, order, limit) => callR('music_assistant', 'get_library', { media_type: t, order_by: order, limit });
  let out = [];
  try {
    if (kind === 'pl') {
      const r = await lib('playlist', 'name', 80); out = ((r && r.items) || []).map(musItem).filter(Boolean);
      // automatyczne playlisty Music Assistant: po polsku i na końcu, Twoje playlisty na górze
      out.forEach((it) => { const pl = MUS_AUTO.find(([re]) => re.test(it.name)); if (pl) { it.name = pl[1]; it.auto = true; } });
      out.sort((a, b) => (a.auto ? 1 : 0) - (b.auto ? 1 : 0));
    }
    else if (kind === 'recent') {
      const [t, p] = await Promise.all([lib('track', 'last_played_desc', 15), lib('playlist', 'last_played_desc', 6)]);
      out = ((p && p.items) || []).concat((t && t.items) || []).map(musItem);
    } else if (kind === 'radio') { const r = await lib('radio', 'name', 60); out = ((r && r.items) || []).map(musItem); }
    else if (kind === 'search' && S.mus.q.trim()) {
      const r = await callR('music_assistant', 'search', { name: S.mus.q.trim(), media_type: ['track', 'artist', 'album', 'playlist', 'radio'], limit: 6 });
      out = r ? ['tracks', 'artists', 'albums', 'playlists', 'radio'].flatMap((k) => (r[k] || []).map(musItem)) : [];
    }
  } catch (e) { out = []; }
  S.mus.lists[kind] = out.filter(Boolean); S.mus.busy[kind] = false; schedule();
}
function musSearch() { const el = document.getElementById('mus-q'); if (el) S.mus.q = el.value; S.mus.lists.search = null; musLoad('search'); }
function musPlay(a) {
  const m = music(); if (!m) return;
  const [kind, idx] = a.split('|'); const it = (S.mus.lists[kind] || [])[+idx]; if (!it) return;
  const radio = it.type === 'artist';
  call('music_assistant', 'play_media', { entity_id: m.e, media_id: it.uri, media_type: it.type, enqueue: 'replace', ...(radio ? { radio_mode: true } : {}) })
    .then((r) => { if (r.success) toast((radio ? 'Radio: ' : 'Gra: ') + it.name, { icon: 'music' }); });
  buzz(8);
}
function musOut(e) {
  const m = music(); LS.set('musOut', e); buzz(6);
  // jeśli coś gra, przenieś kolejkę na nowe wyjście
  if (m && m.e !== e && m.playing) call('music_assistant', 'transfer_queue', { entity_id: e, source_player: m.e, auto_play: true }, true);
  schedule();
}
async function musLastLoad() {
  if (S.mus.lastBusy || (S.mus.lastAt && Date.now() - S.mus.lastAt < 5 * 60e3)) return;
  S.mus.lastBusy = true; S.mus.lastAt = Date.now();
  const r = await callR('music_assistant', 'get_library', { media_type: 'track', order_by: 'last_played_desc', limit: 1 });
  S.mus.last = r && r.items && r.items[0] ? musItem(r.items[0]) : null; S.mus.lastBusy = false; schedule();
}
function musLastPlay() {
  const m = music(); const it = S.mus.last; if (!m || !it) return;
  call('music_assistant', 'play_media', { entity_id: m.e, media_id: it.uri, media_type: it.type, enqueue: 'replace' }).then((r) => { if (r.success) toast('Gra: ' + it.name, { icon: 'music' }); });
}
function musOutSeg(m, wide) {
  const outs = musOuts(); if (outs.length < 2) return '';
  return `<div class="mu-out" data-stop><span class="sub">Gra na</span>${seg(outs.map((e) => [e, musOutName(e) + (sv(e) === 'unavailable' ? ' (wył.)' : '')]), m.e, 'musout:', 'Gdzie gra muzyka')}</div>`;
}
function musLastRow(m) {
  if (m.title) return ''; if (!S.mus.lastAt) setTimeout(musLastLoad, 0); const it = S.mus.last; if (!it) return '';
  return `<button class="mu-last" data-act="muslast" ${m.okk ? '' : 'disabled'} aria-label="Zagraj ponownie: ${esc(it.name)}">${musArt(it.img, 40)}<span class="mu-t"><span class="sub">Ostatnio grane</span><b>${esc(it.name)}</b><span class="sub">${esc(it.sub)}</span></span>${ic('play', 18)}</button>`;
}
function musRadio() {
  const m = music(); if (!m) return; const id = attr(m.e, 'media_content_id');
  if (!id) { toast('Najpierw puść jakiś utwór', { icon: 'music' }); return; }
  call('music_assistant', 'play_media', { entity_id: m.e, media_id: id, radio_mode: true, enqueue: 'replace' }).then((r) => { if (r.success) toast('Radio na podstawie: ' + (m.title || 'utworu'), { icon: 'radio' }); });
}
function musVol(d) {
  const m = music(); if (!m) return; const v = clamp((Number.isFinite(m.vol) ? m.vol : 0.3) + d / 100, 0, 1);
  optimistic(m.e, m.s, { volume_level: v }); schedule(); call('media_player', 'volume_set', { entity_id: m.e, volume_level: Math.round(v * 100) / 100 });
}
function musCmd(cmd) {
  const m = music(); if (!m) return; buzz(6);
  if (cmd === 'play') {
    // pusta kolejka: zamiast „wznów” (nic by nie zagrało) puść ostatnio grany utwór
    if (!m.playing && !m.paused && !m.title) { if (S.mus.last) musLastPlay(); else { openSheet('music'); toast('Wybierz playlistę albo utwór', { icon: 'music' }); } return; }
    optimistic(m.e, m.playing ? 'paused' : 'playing'); schedule(); call('media_player', 'media_play_pause', { entity_id: m.e });
  }
  else if (cmd === 'next') call('media_player', 'media_next_track', { entity_id: m.e });
  else if (cmd === 'prev') call('media_player', 'media_previous_track', { entity_id: m.e });
  else if (cmd === 'shuffle') { optimistic(m.e, m.s, { shuffle: !m.shuffle }); schedule(); call('media_player', 'shuffle_set', { entity_id: m.e, shuffle: !m.shuffle }); }
}
function musCtl(m, big) {
  const dis = !m.okk ? 'disabled' : ''; const s = big ? 22 : 20;
  return `<div class="mu-c" data-stop>${big ? `<button class="mp-b ${m.shuffle ? 'on' : ''}" data-act="mus:shuffle" aria-pressed="${m.shuffle}" aria-label="Losowo" ${dis}>${ic('shuffle', s)}</button>` : ''}
    <button class="mp-b" data-act="mus:prev" aria-label="Poprzedni utwór" ${dis}>${ic('prev', s)}</button>
    <button class="mp-b mu-play ${m.playing ? 'on' : ''}" data-act="mus:play" aria-label="${m.playing ? 'Pauza' : 'Odtwarzaj'}" ${dis}>${ic(m.playing ? 'pause' : 'play', s + 4)}</button>
    <button class="mp-b" data-act="mus:next" aria-label="Następny utwór" ${dis}>${ic('next', s)}</button>
    ${big ? `<button class="mp-b" data-act="musradio" aria-label="Radio na podstawie tego utworu" ${dis}>${ic('radio', s)}</button>` : ''}</div>`;
}
function musVolRow(m) {
  const v = Number.isFinite(m.vol) ? Math.round(m.vol * 100) : null;
  return `<div class="mu-vol" data-stop><button class="mp-b" data-act="musvol:-5" aria-label="Ciszej" ${m.okk ? '' : 'disabled'}>${ic('minus', 18)}</button>
    <div class="mu-bar" role="img" aria-label="Głośność ${v === null ? 'nieznana' : v + '%'}"><i style="width:${v || 0}%"></i></div><span class="mp-v">${v === null ? '–' : v + '%'}</span>
    <button class="mp-b" data-act="musvol:5" aria-label="Głośniej" ${m.okk ? '' : 'disabled'}>${ic('plus', 18)}</button></div>`;
}
function musArt(u, s) { return `<div class="mu-art" style="--s:${s}px">${u ? `<img src="${esc(maImg(u))}" alt="" loading="lazy">` : ic('music', Math.round(s / 2.4))}</div>`; }
function wMusic() {
  const m = music(); if (!m) return '';
  const what = m.title || (m.okk ? 'Nic nie gra' : 'Odtwarzacz niedostępny');
  return `<section class="card w-music ${m.playing ? 'on' : ''}" data-act="sheet:music">
    <div class="w-h">${ic('music', 18)}<span>Muzyka</span><span class="tag ${m.playing ? 'acc' : ''}">${esc(MUS_PL[m.s] || m.s)}</span></div>
    <div class="mu-b">${musArt(m.pic, 64)}<div class="mu-t"><b>${esc(what)}</b><span class="sub">${esc(m.title ? m.artist : 'na: ' + musOutName(m.e))}</span></div></div>
    ${spkUnlockRow(m)}${musLastRow(m)}${musCtl(m, false)}${musOutSeg(m)}${btSeg(m)}
  </section>`;
}
function shMusic() {
  const m = music(); if (!m) return null;
  const tab = S.mus.tab; const list = S.mus.lists[tab];
  if (tab !== 'search' && list === undefined && !S.mus.busy[tab]) setTimeout(() => musLoad(tab), 0);
  const empty0 = {
    pl: 'Brak playlist. Po połączeniu Apple Music w Music Assistant pojawią się tu Twoje playlisty.',
    recent: 'Nic jeszcze nie grało z biblioteki.',
    radio: 'Brak zapisanych stacji. Puść utwór i dotknij ikony radia, albo wyszukaj wykonawcę - zagra jego radio.',
    search: S.mus.q ? 'Nic nie znaleziono. Jeśli Apple Music nie jest połączone, wyszukiwanie nic nie zwróci.' : 'Wpisz utwór, wykonawcę albo album.',
  }[tab];
  const rows = (list || []).map((it, i) => `${it.auto && !(list[i - 1] || {}).auto ? '<div class="sub-h">Automatyczne</div>' : ''}<button class="mu-row" data-act="musplay:${tab}|${i}" ${m.okk ? '' : 'disabled'}>${musArt(it.img, 44)}<span class="mu-t"><b>${esc(it.name)}</b><span class="sub">${esc(it.type === 'artist' ? 'wykonawca · zagra radio' : it.sub || ({ playlist: 'playlista', album: 'album', radio: 'stacja', track: 'utwór' }[it.type] || ''))}</span></span>${ic(it.type === 'artist' || it.type === 'radio' ? 'radio' : 'play', 18)}</button>`).join('');
  const body = `<div class="mu-now">${musArt(m.pic, 132)}<div class="mu-t"><b>${esc(m.title || (m.okk ? 'Nic nie gra' : 'Odtwarzacz niedostępny'))}</b><span class="sub">${esc([m.artist, m.album].filter(Boolean).join(' · ') || m.name)}</span>
      ${musCtl(m, true)}${musVolRow(m)}</div></div>
    ${spkUnlockRow(m)}${musOutSeg(m, true)}${btSeg(m)}${musLastRow(m)}
    ${m.okk ? '' : `<p class="note warnc">${esc(musOutName(m.e))} jest teraz niedostępny - ${/^Panel - /.test(m.name) ? 'na tym ekranie włącz w Ustawieniach „Ten ekran gra muzykę”' : 'włącz urządzenie, wtedy muzyka na nim zagra'}.</p>`}
    <div class="mu-tabs">${seg([['pl', 'Playlisty'], ['search', 'Szukaj'], ['recent', 'Ostatnio'], ['radio', 'Radio']], tab, 'mustab:', 'Muzyka')}</div>
    ${tab === 'search' ? `<div class="mu-q"><input id="mus-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Utwór, wykonawca, album" aria-label="Szukaj muzyki" value="${esc(S.mus.q)}"><button class="btn" data-act="musq">${ic('search', 18)}Szukaj</button></div>` : ''}
    ${S.mus.busy[tab] ? '<p class="empty">Ładuję…</p>' : list && list.length ? `<div class="mu-list">${rows}</div>` : (tab !== 'search' && list === undefined ? '<p class="empty">Ładuję…</p>' : `<p class="muted">${esc(empty0)}</p>`)}
    <p class="muted mu-src">Gra na: ${esc(musOutName(m.e))} · źródło: Music Assistant</p>`;
  return { title: 'Muzyka', sub: esc(m.title ? m.title + (m.artist ? ' · ' + m.artist : '') : MUS_PL[m.s] || m.s), icon: 'music', iconOn: m.playing, body, cls: 'sh-wide sh-music' };
}
document.addEventListener('input', (e) => { if (e.target && e.target.id === 'mus-q') S.mus.q = e.target.value; });
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'mus-q' && e.key === 'Enter') { e.preventDefault(); musSearch(); } });
