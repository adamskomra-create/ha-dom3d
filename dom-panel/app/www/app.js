/* Dom - panel rodziny i admina dla Home Assistant. Motywy: a = Jasny, b = Kineskop. */
(() => {
'use strict';

const $app = document.getElementById('app');
const body = document.body;
const LS = {
  get(k, d) { try { const v = localStorage.getItem('dom.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('dom.' + k, v); } catch (e) { /* tryb prywatny */ } },
};
const qs = new URLSearchParams(location.search);
const S = {
  states: {}, reg: { areas: [], floors: [], entities: [], devices: [] }, settings: { map: {} },
  me: { admin: false, name: '' }, hello: false, ha: false, connected: false, loaded: false,
  view: qs.get('view') || LS.get('view', 'start'), theme: qs.get('theme') || LS.get('theme', 'a'),
  floor: LS.get('floor', null), cal: [], calAt: 0, hist: {}, histAt: {}, armed: null, nightOff: 0,
  camTick: Date.now(), pending: {}, msgId: 1, fx: LS.get('fx', '1') === '1',
};
const FAMILY_VIEWS = ['start', 'rooms', 'cams'];
const ADMIN_VIEWS = ['a_heat', 'a_energy', 'a_lights', 'a_system', 'a_settings'];
const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const WEATHER = { 'clear-night': 'pogodnie', cloudy: 'pochmurno', fog: 'mgła', hail: 'grad', lightning: 'burza', 'lightning-rainy': 'burza z deszczem',
  partlycloudy: 'częściowe zachmurzenie', pouring: 'ulewa', rainy: 'deszcz', snowy: 'śnieg', 'snowy-rainy': 'deszcz ze śniegiem', sunny: 'słonecznie',
  windy: 'wietrznie', 'windy-variant': 'wietrznie', exceptional: 'nietypowo' };

// ------------------------------------------------------------------ pomocnicze
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'l').toLowerCase();
const st = (e) => (e && S.states[e]) || null;
const sv = (e) => { const s = st(e); return s ? s.state : null; };
const ok = (e) => { const v = sv(e); return v !== null && v !== 'unavailable' && v !== 'unknown'; };
const num = (e) => { const s = st(e); if (!s) return NaN; const n = parseFloat(s.state); return Number.isFinite(n) ? n : NaN; };
const attr = (e, k) => { const s = st(e); return s && s.attributes ? s.attributes[k] : undefined; };
const dc = (e) => attr(e, 'device_class');
const unit = (e) => attr(e, 'unit_of_measurement');
const fname = (e) => (attr(e, 'friendly_name') || (e || '').split('.').pop() || '').trim();
const f1 = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d).replace('.', ',') : '–');
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const dom = (e) => (e || '').split('.')[0];
function rel(ts) {
  if (!ts) return '';
  const d = new Date(ts); const s = (Date.now() - d) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 60) return 'teraz';
  if (s < 3600) return Math.round(s / 60) + ' min temu';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (d >= today) return Math.round(s / 3600) + ' h temu';
  const y = new Date(today); y.setDate(y.getDate() - 1);
  if (d >= y) return 'wczoraj ' + hhmm(d);
  return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + hhmm(d);
}
function shortName(e, area) {
  let n = fname(e);
  if (area) { const a = norm(area); const nn = norm(n); if (nn.startsWith(a)) n = n.slice(area.length).replace(/^[\s\-–:]+/, ''); }
  return n || fname(e);
}

const I = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  therm: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20"/>',
  wash: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6.5h2"/>',
  garage: '<path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8"/><path d="M7 16h10"/>',
  bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/>',
  cam: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="m16 11 5-3v8l-5-3"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.6-8A5.5 5.5 0 0 1 17 9.5a3.5 3.5 0 0 1 .5 8.5H7Z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  out: '<path d="M14 3H6v18h8"/><path d="M10 12h11"/><path d="m18 9 3 3-3 3"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5v-5Z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  palette: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18" fill="currentColor"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
};
const CAM = {};
const camSrc = (e) => CAM[e] || ('api/camera/' + encodeURIComponent(e) + '?t=' + S.camTick);
const ic = (n, s = 20) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${I[n] || ''}</svg>`;

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800);
}

// ------------------------------------------------------------------ połączenie
let ws; let wsTimer;
function connect() {
  const u = new URL('api/ws', location.href);
  u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  try { ws = new WebSocket(u.href); } catch (e) { wsTimer = setTimeout(connect, 3000); return; }
  ws.onopen = () => { S.connected = true; schedule(); };
  ws.onclose = () => { S.connected = false; schedule(); clearTimeout(wsTimer); wsTimer = setTimeout(connect, 3000); };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    switch (m.type) {
      case 'hello': S.me = m.me || S.me; S.hello = true; S.ha = !!m.ha; if (!S.me.admin && S.view.startsWith('a_')) S.view = 'start'; schedule(); break;
      case 'settings': S.settings = m.settings || { map: {} }; if (!S.settings.map) S.settings.map = {}; invalidate(); break;
      case 'states': S.states = {}; (m.states || []).forEach((s) => { S.states[s.entity_id] = s; }); S.ha = true; S.loaded = true; invalidate(); loadCalendar(); break;
      case 'state': if (m.state) S.states[m.entity_id] = m.state; else delete S.states[m.entity_id]; IDX = null; dirty = true; break;
      case 'registry': S.reg = { areas: m.areas || [], floors: m.floors || [], entities: m.entities || [], devices: m.devices || [] }; invalidate(); break;
      case 'result': { const p = S.pending[m.id]; delete S.pending[m.id]; if (p) p(m); if (!m.success) toast((m.error && m.error.message) || 'Nie udało się'); break; }
      default: break;
    }
  };
}
function call(domain, service, data) {
  return new Promise((res) => {
    if (!ws || ws.readyState !== 1) { toast('Brak połączenia z domem'); res({ success: false }); return; }
    const id = S.msgId++; S.pending[id] = res;
    ws.send(JSON.stringify({ type: 'call', id, domain, service, data }));
  });
}
async function loadCalendar(force) {
  if (!force && Date.now() - S.calAt < 10 * 60 * 1000) return;
  S.calAt = Date.now();
  const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(a); b.setDate(b.getDate() + 2);
  try {
    const r = await fetch('api/calendar?start=' + encodeURIComponent(a.toISOString()) + '&end=' + encodeURIComponent(b.toISOString()));
    if (r.ok) { S.cal = await r.json(); schedule(); }
  } catch (e) { /* bez kalendarza */ }
}
async function loadHistory(key, ents, hours) {
  if (!ents.length) return null;
  if (S.hist[key] && Date.now() - (S.histAt[key] || 0) < 10 * 60 * 1000) return S.hist[key];
  S.histAt[key] = Date.now();
  try {
    const r = await fetch('api/history?hours=' + hours + '&entities=' + encodeURIComponent(ents.join(',')));
    if (r.ok) { S.hist[key] = await r.json(); schedule(); }
  } catch (e) { /* bez historii */ }
  return S.hist[key] || null;
}

// ------------------------------------------------------------------ indeks domu
let IDX = null;
const LIGHTY = /swiat|lamp|oswietl|wlacznik|kinkiet|zyrandol|zarowk|led|lustro|light/;
const NOT_LIGHT = /a1mini|bambu|printer|drukark|wskaznik|indicator|turbo|detach|network_led|dock|grill/;
const NOT_COMFORT = /garaz|taras|ogrod|strych|kotlown|zewn/;
function index() {
  if (IDX) return IDX;
  const states = S.states; const R = S.reg; const map = S.settings.map || {};
  const ids = Object.keys(states);
  const er = {}; (R.entities || []).forEach((e) => { er[e.ei] = e; });
  const devArea = {}; (R.devices || []).forEach((d) => { if (d.area_id) devArea[d.id] = d.area_id; });
  const areaOf = (eid) => { const e = er[eid]; if (!e) return null; return e.ai || (e.di && devArea[e.di]) || null; };
  const skip = (eid) => { const e = er[eid]; return !!(e && (e.hb || (e.ec !== undefined && e.ec !== null))); };
  const plat = (eid) => (er[eid] && er[eid].pl) || '';
  const areas = {};
  (R.areas || []).forEach((a) => { areas[a.area_id] = { id: a.area_id, name: a.name, floor: a.floor_id || null, ents: [] }; });
  ids.forEach((eid) => { const a = areaOf(eid); if (a && areas[a]) areas[a].ents.push(eid); });
  let floors = (R.floors || []).slice().sort((a, b) => (b.level ?? 0) - (a.level ?? 0)).map((f) => ({ id: f.floor_id, name: f.name, level: f.level }));
  if (!floors.length) floors = [{ id: null, name: 'Dom', level: 0 }];

  const pick = (role, test, prefer) => {
    if (map[role] && states[map[role]]) return map[role];
    const c = ids.filter((e) => { try { return test(e); } catch (x) { return false; } });
    if (prefer) c.sort((a, b) => prefer(b) - prefer(a));
    return c.find((e) => ok(e)) || c[0] || null;
  };
  const has = (e, re) => re.test(norm(e) + ' ' + norm(fname(e)));
  const roles = {
    temp_avg: pick('temp_avg', (e) => e === 'sensor.dom_temperatura_srednia' || (e.startsWith('sensor.') && has(e, /temperatura_srednia|srednia_temp|average_temp/))),
    temp_out: pick('temp_out', (e) => e === 'sensor.boiler_outside_temperature' || (e.startsWith('sensor.') && dc(e) === 'temperature' && has(e, /outside|zewn|na_dworze|outdoor/))),
    heat_target: pick('heat_target', (e) => e.startsWith('input_number.') && has(e, /co_cel|temperatura_cel|cel_temp|target_temp/)),
    climate: pick('climate', (e) => e.startsWith('climate.')),
    heat_mode: pick('heat_mode', (e) => e === 'input_select.pompa_co_tryb' || (e.startsWith('input_select.') && has(e, /pompa_co_tryb|tryb_ogrzew|heating_mode/))),
    washer_state: pick('washer_state', (e) => e === 'sensor.pralka_stan_pl' || (e.startsWith('sensor.') && has(e, /pralka|washer|washing/) && has(e, /stan|status|operation/)), (e) => (/_pl$|stan/.test(e) ? 1 : 0)),
    washer_finish: pick('washer_finish', (e) => e.startsWith('sensor.') && has(e, /pralka|washer|washing/) && dc(e) === 'timestamp'),
    washer_progress: pick('washer_progress', (e) => e.startsWith('sensor.') && has(e, /pralka|washer|washing/) && unit(e) === '%'),
    garage: pick('garage', (e) => e.startsWith('cover.') && (dc(e) === 'garage' || has(e, /brama|garaz|garage/))),
    camera: pick('camera', (e) => e.startsWith('camera.') && !has(e, /a1mini|bambu|printer|drukark/), (e) => (has(e, /brama|front|przod|wejsc|drzwi/) ? 1 : 0)),
    weather: pick('weather', (e) => e.startsWith('weather.')),
    power: pick('power', (e) => e.startsWith('sensor.') && dc(e) === 'power' && has(e, /dom|total|licznik|sieci|grid|house|calkowit/)),
    hp_power: pick('hp_power', (e) => e.startsWith('sensor.') && dc(e) === 'power' && has(e, /boiler|compressor|sprezar|pompa/)),
    hp_flow: pick('hp_flow', (e) => e.startsWith('sensor.boiler') && has(e, /flow_temp|curflowtemp|zasilan/) && !has(e, /selected|target|set/)),
    hp_return: pick('hp_return', (e) => e.startsWith('sensor.boiler') && has(e, /return_temp|rettemp|powrot/)),
    hp_dhw: pick('hp_dhw', (e) => e.startsWith('sensor.boiler') && has(e, /dhw|ww_|cwu/) && dc(e) === 'temperature' && !has(e, /_set_|setpoint|selected|target/), (e) => (has(e, /current|curr/) ? 2 : 0) + (has(e, /intern/) ? 1 : 0)),
    hp_pressure: pick('hp_pressure', (e) => e.startsWith('sensor.') && (unit(e) === 'bar' || dc(e) === 'pressure') && has(e, /boiler|system|instalac|cisnien|pressure/) && !has(e, /atmos|baro|weather|pogod/)),
    hp_error: pick('hp_error', (e) => e === 'sensor.boiler_last_error_code' || (e.startsWith('sensor.boiler') && has(e, /last_error|service_code/))),
    hp_compressor: pick('hp_compressor', (e) => e === 'binary_sensor.boiler_hp_compressor' || (e.startsWith('binary_sensor.boiler') && has(e, /compressor|sprezar/))),
    price_cheap: pick('price_cheap', (e) => e.startsWith('input_number.') && has(e, /cena_tania|price_cheap|tania_cena/)),
    price_peak: pick('price_peak', (e) => e.startsWith('input_number.') && has(e, /cena_droga|price_peak|droga_cena/)),
    scene_away: pick('scene_away', (e) => /^(scene|script)\./.test(e) && has(e, /wychodz|away|leave/)),
    scene_film: pick('scene_film', (e) => /^(scene|script)\./.test(e) && has(e, /film|movie|kino/)),
    scene_night: pick('scene_night', (e) => /^(scene|script)\./.test(e) && has(e, /dobranoc|good_?night|bedtime/)),
  };
  const lights = ids.filter((e) => !skip(e) && !has(e, NOT_LIGHT) && (dom(e) === 'light' || (dom(e) === 'switch' && has(e, LIGHTY))))
    .sort((a, b) => fname(a).localeCompare(fname(b), 'pl'));
  const lightSet = new Set(lights);
  const kids = ids.filter((e) => e.startsWith('sensor.') && attr(e, 'student') && attr(e, 'today') !== undefined)
    .map((e) => ({ eid: e, name: attr(e, 'student') || fname(e), slug: e.replace('sensor.mobi_', '') }));
  const schoolMsg = ids.find((e) => /^sensor\.mobi_nieprzeczytane$/.test(e)) || null;
  const persons = ids.filter((e) => e.startsWith('person.') && ok(e) && (attr(e, 'device_trackers') || []).length);
  const cameras = ids.filter((e) => e.startsWith('camera.'));
  const motionOK = (e) => e.startsWith('binary_sensor.') && ['motion', 'occupancy', 'presence'].includes(dc(e)) && !skip(e) && plat(e) !== 'frigate';

  // pokoje
  const rooms = Object.values(areas).map((a) => {
    const ents = a.ents.filter((e) => !skip(e));
    const temps = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'temperature' && ok(e));
    const hums = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'humidity' && ok(e));
    const motion = ents.filter(motionOK);
    const ls = ents.filter((e) => lightSet.has(e));
    const bats = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'battery' && ok(e));
    const t = temps.length ? temps.reduce((s, e) => s + num(e), 0) / temps.length : NaN;
    const h = hums.length ? hums.reduce((s, e) => s + num(e), 0) / hums.length : NaN;
    let last = null; let now = false;
    motion.forEach((e) => { if (sv(e) === 'on') now = true; const lc = st(e).last_changed; if (!last || lc > last) last = lc; });
    return { ...a, temps, temp: t, hum: h, motion, motionNow: now, motionLast: last, lights: ls, bats, comfort: !NOT_COMFORT.test(norm(a.name)) };
  }).filter((r) => r.temps.length || r.lights.length || r.motion.length)
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const floorRooms = (fid) => rooms.filter((r) => (fid ? r.floor === fid : true));
  const floorTemp = floors.map((f) => {
    const rs = (f.id ? rooms.filter((r) => r.floor === f.id) : rooms).filter((r) => r.comfort && Number.isFinite(r.temp));
    return { ...f, temp: rs.length ? rs.reduce((s, r) => s + r.temp, 0) / rs.length : NaN, n: rs.length };
  });
  const roomTempAll = Object.values(areas).flatMap((a) => a.ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'temperature' && !skip(e)));
  const roomTempOk = roomTempAll.filter((e) => ok(e));
  const comfortOk = floorTemp.some((f) => Number.isFinite(f.temp));
  let avg = num(roles.temp_avg); let avgSrc = 'sensor';
  if (!(avg > 5 && avg < 40) || !comfortOk && avg === 0) avg = NaN;
  if (!Number.isFinite(avg) && comfortOk) { const v = floorTemp.filter((f) => Number.isFinite(f.temp)); avg = v.reduce((s, f) => s + f.temp, 0) / v.length; avgSrc = 'rooms'; }
  if (!Number.isFinite(avg) && roles.climate) { const c = parseFloat(attr(roles.climate, 'current_temperature')); if (Number.isFinite(c)) { avg = c; avgSrc = 'climate'; } }
  const coldest = rooms.filter((r) => r.comfort && Number.isFinite(r.temp)).sort((a, b) => a.temp - b.temp)[0] || null;
  IDX = { er, areaOf, skip, areas, floors, roles, roomTempAll, roomTempOk, comfortOk, avgSrc, lights, kids, schoolMsg, persons, cameras, rooms, floorRooms, floorTemp, avg, coldest };
  return IDX;
}

// ------------------------------------------------------------------ dane widoków
function heatTarget() {
  const X = index();
  if (X.roles.heat_target) return { val: num(X.roles.heat_target), eid: X.roles.heat_target, kind: 'input', min: attr(X.roles.heat_target, 'min') ?? 15, max: attr(X.roles.heat_target, 'max') ?? 26, step: attr(X.roles.heat_target, 'step') ?? 0.5 };
  if (X.roles.climate) return { val: parseFloat(attr(X.roles.climate, 'temperature')), eid: X.roles.climate, kind: 'climate', min: attr(X.roles.climate, 'min_temp') ?? 15, max: attr(X.roles.climate, 'max_temp') ?? 26, step: 0.5 };
  return null;
}
function setTarget(delta) {
  const t = heatTarget(); if (!t || !Number.isFinite(t.val)) return;
  const v = Math.min(t.max, Math.max(t.min, Math.round((t.val + delta) * 10) / 10));
  if (t.kind === 'input') call('input_number', 'set_value', { entity_id: t.eid, value: v });
  else call('climate', 'set_temperature', { entity_id: t.eid, temperature: v });
  toast('Cel: ' + f1(v) + '°');
}
function washer() {
  const R = index().roles;
  if (!R.washer_state && !R.washer_finish) return null;
  const state = R.washer_state ? sv(R.washer_state) : null;
  const fin = R.washer_finish && ok(R.washer_finish) ? new Date(sv(R.washer_finish)) : null;
  const left = fin && fin > new Date() ? Math.round((fin - new Date()) / 60000) : null;
  const prog = num(R.washer_progress);
  const running = left !== null || !!(state && /pierz|^run|wiruj|plucz|suszen|w toku|dziala/i.test(norm(state)));
  const PL = { inactive: 'wyłączona', ready: 'gotowa', run: 'pierze', running: 'pierze', finished: 'skończone', delayedstart: 'start opóźniony', pause: 'pauza', actionrequired: 'wymaga uwagi', aborting: 'przerywa', error: 'błąd' };
  const sKey = state ? norm(state).replace(/[^a-z]/g, '') : '';
  const label = state && state !== 'unknown' && state !== 'unavailable' ? (PL[sKey] || state) : (running ? 'pierze' : 'wyłączona');
  return { state: label, left, fin, prog, running };
}
function garage() {
  const e = index().roles.garage; if (!e) return null;
  const s = sv(e);
  const open = s === 'open' || s === 'opening';
  const label = { open: 'Otwarta', opening: 'Otwiera się', closing: 'Zamyka się', closed: 'Zamknięta' }[s] || 'Brak danych';
  return { eid: e, s, open, label, last: st(e) && st(e).last_changed };
}
function weather() {
  const e = index().roles.weather; if (!e) return null;
  return { t: parseFloat(attr(e, 'temperature')), cond: WEATHER[sv(e)] || sv(e) };
}
function outside() { const X = index(); const n = num(X.roles.temp_out); if (Number.isFinite(n)) return n; const w = weather(); return w ? w.t : NaN; }
function g12w(d = new Date()) {
  const day = d.getDay(); const h = d.getHours() + d.getMinutes() / 60;
  if (day === 0 || day === 6) return true;
  return h < 6 || (h >= 13 && h < 15) || h >= 22;
}
function nextZone(d = new Date()) {
  const cur = g12w(d); const t = new Date(d);
  for (let i = 0; i < 7 * 24 * 4; i++) { t.setMinutes(t.getMinutes() + 15); if (g12w(t) !== cur) return { cheap: !cur, at: t }; }
  return null;
}
function zoneText(short) {
  const c = g12w(); const n = nextZone(); if (!n) return c ? 'tania strefa' : 'droga strefa';
  const when = n.at.toDateString() === new Date().toDateString() ? hhmm(n.at) : DAYS[n.at.getDay()].slice(0, 3) + ' ' + hhmm(n.at);
  if (short) return (c ? 'tania strefa do ' : 'tania strefa od ') + when;
  return c ? 'Teraz tania strefa, do ' + when + '.' : 'Teraz droga strefa. Tania od ' + when + '.';
}
function lightsOn() { return index().lights.filter((e) => sv(e) === 'on'); }
function scenes() {
  const R = index().roles;
  return [['scene_away', 'Wychodzimy', 'out', 'F1'], ['scene_film', 'Film', 'film', 'F2'], ['scene_night', 'Dobranoc', 'moon', 'F3']].map(([k, label, icon, fk]) => ({ k, label, icon, fk, eid: R[k] }));
}
function runScene(eid) {
  if (!eid) { toast('Brak sceny - ustaw ją w Admin › Ustawienia'); return; }
  const d = dom(eid);
  call(d, d === 'script' ? 'turn_on' : 'turn_on', { entity_id: eid }).then((r) => { if (r.success) toast('Gotowe: ' + fname(eid)); });
}
function school() {
  const X = index(); const now = new Date(); const today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const kids = X.kids.map((k) => {
    const a = (st(k.eid) || {}).attributes || {};
    const td = a.today || null; const nx = a.next || null;
    const endT = td && td.end ? new Date(today + 'T' + td.end) : null;
    const done = !td || !td.count || (endT && now > endT);
    const day = done ? nx : td;
    const exams = (a.exams || []).filter((x) => x.days_left !== undefined && x.days_left <= 2 && x.kind !== 'informacja').slice(0, 2);
    const changes = (a.changes || []).filter((c) => c.date === today);
    return { name: k.name, where: a.where || sv(k.eid), day, isToday: !done, exams, changes, hw: a.homework_count || 0, status: sv(k.eid) };
  });
  const unread = X.schoolMsg ? num(X.schoolMsg) : NaN;
  return { kids, unread };
}
function calToday() {
  const t = new Date().toDateString();
  return (S.cal || []).filter((e) => e.start && new Date(e.start).toDateString() === t);
}
function calTomorrow() {
  const d = new Date(); d.setDate(d.getDate() + 1); const t = d.toDateString();
  return (S.cal || []).filter((e) => e.start && new Date(e.start).toDateString() === t);
}

// ------------------------------------------------------------------ nagłówek
function isNight() {
  if (S.theme !== 'a' || S.settings.night === false) return false;
  if (Date.now() < S.nightOff) return false;
  if (!FAMILY_VIEWS.includes(S.view) || S.view !== 'start') return false;
  const d = new Date(); const h = d.getHours() + d.getMinutes() / 60;
  return h >= 22 || h < 6.5;
}
function tabsHtml() {
  const admin = S.view.startsWith('a_');
  const T = admin
    ? [['a_heat', 'Ciepło'], ['a_energy', 'Energia'], ['a_lights', 'Światło i pokoje'], ['a_system', 'System'], ['a_settings', 'Ustawienia']]
    : [['start', 'Start'], ['rooms', 'Pokoje'], ['cams', 'Kamery']];
  return `<nav class="tabs" aria-label="Widoki">${T.map(([v, l]) => `<button data-act="view" data-v="${v}" class="${S.view === v ? 'on' : ''}" ${S.view === v ? 'aria-current="page"' : ''}>${l}</button>`).join('')}</nav>`;
}
function statusLine() {
  if (!S.connected) return '<span class="dot bad"></span>Brak połączenia z dodatkiem';
  if (!S.loaded) return '<span class="dot warn"></span>Łączenie z Home Assistant…';
  const X = index(); const g = garage();
  const issues = [];
  if (g && g.open) issues.push('brama otwarta');
  const p = num(X.roles.hp_pressure); if (Number.isFinite(p) && p > 0 && p < 1) issues.push('niskie ciśnienie: ' + f1(p) + ' bar');
  if (X.roomTempAll.length && !X.comfortOk) issues.push('czujniki temperatury nie odpowiadają');
  return issues.length ? '<span class="dot warn"></span>' + esc(issues.join(' · ')) : '<span class="dot"></span>Wszystko w porządku';
}
function headerA() {
  const X = index(); const w = weather(); const admin = S.view.startsWith('a_');
  const people = X.persons.map((p) => `<span class="av ${sv(p) === 'home' ? '' : 'away'}" title="${esc(fname(p))}: ${sv(p) === 'home' ? 'w domu' : 'poza domem'}">${esc(fname(p).slice(0, 1).toUpperCase())}</span>`).join('');
  return `<header class="top">
    <div class="brand"><div class="logo">${ic('home', 22)}</div><div><b>${admin ? 'Dom · admin' : 'Dom'}</b><small>${statusLine()}</small></div></div>
    ${tabsHtml()}
    <div class="right">
      ${people ? `<div class="people">${people}</div>` : ''}
      ${w && !admin ? `<span class="chip">${ic('cloud', 18)}${f1(w.t, 0)}° <span class="sub">${esc(w.cond || '')}</span></span>` : ''}
      <span class="clock" data-clock>${hhmm(new Date())}</span>
      <button class="iconbtn" data-act="theme" aria-label="Zmień motyw na tym urządzeniu" title="Motyw: Jasny / Kineskop">${ic('palette', 20)}</button>
      ${S.me.admin ? (admin ? `<button class="iconbtn" data-act="view" data-v="start" aria-label="Panel rodziny" title="Panel rodziny">${ic('back', 20)}</button>`
    : `<button class="iconbtn" data-act="view" data-v="a_heat" aria-label="Panel admina" title="Panel admina">${ic('lock', 20)}</button>`) : ''}
    </div></header>`;
}

// ------------------------------------------------------------------ Start (Jasny)
function cardHeat() {
  const X = index(); const t = heatTarget(); const mode = X.roles.heat_mode ? sv(X.roles.heat_mode) : null;
  const fl = X.floorTemp.filter((f) => Number.isFinite(f.temp));
  const lo = 17; const hi = 24;
  const bars = fl.map((f) => `<div class="fb"><span>${esc(f.name)}</span><div class="bar"><i style="width:${Math.max(4, Math.min(100, (f.temp - lo) / (hi - lo) * 100)).toFixed(0)}%"></i></div><b>${f1(f.temp)}°</b></div>`).join('');
  return `<article class="card s2">
    <div class="ch"><div class="t"><div class="ico acc">${ic('therm')}</div><div><h2>Ciepło w domu</h2><div class="sub">${esc(zoneText(true))}</div></div></div>${mode ? `<span class="pill info">${esc(mode)}</span>` : ''}</div>
    <div style="display:flex;gap:28px;align-items:center;flex-wrap:wrap;flex:1">
      <div style="display:flex;flex-direction:column;gap:2px;min-width:150px"><span class="big">${f1(X.avg)}°</span><span class="sub">średnio · na dworze ${f1(outside())}°</span></div>
      <div class="floorbars" style="min-width:220px">${bars || `<span class="empty">${X.roomTempAll.length ? 'Czujniki temperatury w pokojach nie odpowiadają (' + (X.roomTempAll.length - X.roomTempOk.length) + ' z ' + X.roomTempAll.length + ').' + (X.avgSrc === 'climate' ? ' Średnia z termostatu.' : '') : 'Przypisz czujniki temperatury do obszarów i pięter w HA.'}</span>`}</div>
    </div>
    ${t ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--line2)">
      <span class="sub">${X.coldest ? 'Najzimniej: ' + esc(X.coldest.name) + ' ' + f1(X.coldest.temp) + '°' : ''}</span>
      <div class="stepper"><button data-act="target" data-d="-0.5" aria-label="Chłodniej">−</button><div class="v"><small>CEL</small><b>${f1(t.val)}°</b></div><button data-act="target" data-d="0.5" aria-label="Cieplej">+</button></div>
    </div>` : ''}
  </article>`;
}
function cardSchool() {
  const sc = school(); const ev = calToday();
  let rows = '';
  if (sc.kids.length) {
    rows = sc.kids.map((k, i) => {
      const day = k.day; const when = day && day.count ? `${k.isToday ? '' : esc(day.label || 'jutro') + ' · '}${day.count} lekcji · ${esc(day.start)}-${esc(day.end)}` : 'brak lekcji';
      const tag = k.exams.length ? `<span class="pill acc">${esc(k.exams[0].title || k.exams[0].kind)} ${k.exams[0].days_left === 0 ? 'dziś' : k.exams[0].days_left === 1 ? 'jutro' : 'za 2 dni'}</span>`
        : k.changes.length ? `<span class="pill warn">${esc(k.changes[0].subject)}: ${esc(k.changes[0].kind)}</span>` : '';
      return `<div class="kid" style="display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:var(--r2);background:var(--soft)">
        <div class="av" style="width:40px;height:40px;${i % 2 ? 'background:var(--info-soft);color:var(--info)' : ''}">${esc(k.name.slice(0, 1))}</div>
        <div style="flex:1 1 200px;min-width:0;display:flex;flex-direction:column;gap:2px"><b style="font-size:15px">${esc(k.name)} <span class="sub" style="font-weight:500">· ${esc(k.where || '')}</span></b><span class="sub">${when}</span></div>${tag}</div>`;
    }).join('');
  } else if (ev.length) {
    rows = ev.slice(0, 4).map((e) => `<div class="row"><div class="l"><b>${esc(e.summary)}</b><span class="sub">${esc(e.name)}</span></div><span class="pill">${e.allDay ? 'cały dzień' : hhmm(new Date(e.start))}</span></div>`).join('');
  } else rows = '<span class="empty">Dziś nic w kalendarzach.</span>';
  const extra = Number.isFinite(sc.unread) && sc.unread > 0 ? `<div class="sub" style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:var(--info)"></span>${sc.unread} nieprzeczytanych wiadomości ze szkoły</div>` : '';
  return `<article class="card s2"><div class="ch"><div class="t"><div class="ico info">${ic('book')}</div><div><h2>${sc.kids.length ? 'Szkoła' : 'Dziś w kalendarzu'}</h2><div class="sub">${sc.kids.length ? 'mobiDziennik' : (S.cal.length ? 'kalendarze HA' : '')}</div></div></div></div>
    <div style="display:flex;flex-direction:column;gap:10px;flex:1">${rows}</div>${extra}</article>`;
}
function cardWasher() {
  const w = washer();
  if (!w) return `<article class="card"><div class="ch"><div class="t"><div class="ico">${ic('wash')}</div><h2>Pralka</h2></div></div><span class="empty">Nie znalazłem pralki. Ustaw ją w Admin › Ustawienia.</span></article>`;
  return `<article class="card"><div class="ch"><div class="t"><div class="ico">${ic('wash')}</div><h2>Pralka</h2></div><span class="pill ${w.running ? 'acc' : ''}">${esc(w.state)}</span></div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:4px">
      <span class="mid">${w.left !== null ? w.left + ' min' : (w.running ? 'pierze' : '–')}</span>
      <span class="sub">${w.fin && w.left !== null ? 'koniec ok. ' + hhmm(w.fin) : 'nic się nie pierze'}</span></div>
    ${Number.isFinite(w.prog) && w.running ? `<div class="bar"><i style="width:${Math.max(2, Math.min(100, w.prog))}%"></i></div>` : ''}
  </article>`;
}
function cardGarage() {
  const g = garage();
  if (!g) return `<article class="card"><div class="ch"><div class="t"><div class="ico">${ic('garage')}</div><h2>Brama garażowa</h2></div></div><span class="empty">Nie znalazłem bramy (cover).</span></article>`;
  const armed = S.armed && S.armed.k === 'garage' && S.armed.until > Date.now();
  return `<article class="card"><div class="ch"><div class="t"><div class="ico">${ic('garage')}</div><h2>Brama garażowa</h2></div></div>
    <div style="flex:1;display:flex;flex-direction:column;justify-content:center;gap:6px">
      <span class="mid" style="display:flex;align-items:center;gap:10px;font-size:30px"><span class="dot ${g.open ? 'warn' : ''}" style="width:12px;height:12px"></span>${esc(g.label)}</span>
      <span class="sub">zmiana ${esc(rel(g.last))}</span></div>
    <button class="btn ${armed ? 'acc' : 'dark'}" data-act="garage">${armed ? 'Dotknij jeszcze raz' : (g.open ? 'Zamknij bramę' : 'Otwórz bramę')}</button>
  </article>`;
}
function cardLights() {
  const on = lightsOn(); const X = index();
  const list = (on.length ? on : X.lights.filter((e) => ok(e))).slice(0, 3);
  return `<article class="card"><div class="ch"><div class="t"><div class="ico lamp">${ic('bulb')}</div><h2>Światła</h2></div><span class="sub">${on.length ? 'włączone: ' + on.length : 'wszystkie zgaszone'}</span></div>
    <div class="rows" style="flex:1">${list.map((e) => `<button class="tg ${sv(e) === 'on' ? 'on' : ''}" data-act="toggle" data-e="${esc(e)}" aria-pressed="${sv(e) === 'on'}"><span>${esc(shortName(e, (X.areas[X.areaOf(e)] || {}).name))}</span><span class="sw2"><i></i></span></button>`).join('') || '<span class="empty">Brak świateł w HA.</span>'}</div>
    <button class="btn sm" data-act="alloff" ${on.length ? '' : 'disabled'}>Wyłącz wszystkie</button></article>`;
}
function cardCamera() {
  const e = index().roles.camera;
  return `<article class="card darkc" id="kamery"><div class="ch"><h2>Przed domem</h2><span class="pill" style="background:transparent;color:inherit"><span class="dot" style="background:#FF6B57"></span>NA ŻYWO</span></div>
    <div class="cam" style="flex:1;min-height:120px">${e ? `<img data-cam="${esc(e)}" alt="Podgląd: ${esc(fname(e))}" src="${camSrc(e)}">` : ic('cam', 34)}</div>
    <div style="display:flex;justify-content:space-between;align-items:center"><span class="sub">${e ? esc(fname(e)) : 'brak kamery'}</span><button class="btn sm" style="background:transparent;color:inherit;border-color:rgba(255,255,255,.3)" data-act="view" data-v="cams">Kamery</button></div></article>`;
}
function startA() {
  const d = new Date(); const h = d.getHours();
  const greet = h < 5 ? 'Dobranoc' : h < 12 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór';
  const sc = scenes();
  return `<div class="wrap">${headerA()}
    <section class="hero"><div><div class="eyebrow">${DAYS[d.getDay()]} · ${d.getDate()} ${MONTHS[d.getMonth()]}</div><h1>${greet}</h1></div>
      <div class="scenes">${sc.map((s) => `<button class="btn" data-act="scene" data-e="${esc(s.eid || '')}" ${s.eid ? '' : 'title="Brak sceny - ustaw w Admin › Ustawienia"'}>${ic(s.icon)}${s.label}</button>`).join('')}</div></section>
    <main class="grid">${cardHeat()}${cardSchool()}${cardWasher()}${cardGarage()}${cardLights()}${cardCamera()}</main></div>`;
}

// ------------------------------------------------------------------ Noc (Jasny)
function nightA() {
  const X = index(); const g = garage(); const w = washer(); const on = lightsOn(); const sc = school(); const t = calTomorrow(); const d = new Date();
  const chk = [];
  if (g) chk.push(g.open ? ['warn', '!', 'Brama garażowa otwarta', 'zamknij przed snem'] : ['', '✓', 'Brama garażowa zamknięta', 'zmiana ' + rel(g.last)]);
  if (w && w.running) chk.push(['warn', '!', 'Pralka jeszcze pierze', w.left !== null ? 'koniec ' + hhmm(w.fin) : '']);
  chk.push(on.length ? ['', String(on.length), on.length === 1 ? 'Świeci się 1 światło' : 'Świecą się ' + on.length + ' światła', on.slice(0, 3).map((e) => fname(e)).join(', ')] : ['', '✓', 'Wszystko zgaszone', '']);
  const kid = sc.kids.find((k) => k.day && k.day.count);
  if (kid) chk.push(['', '›', 'Jutro do szkoły', sc.kids.map((k) => k.day && k.day.count ? k.name + ' ' + k.day.start : '').filter(Boolean).join(' · ')]);
  else if (t.length) chk.push(['', '›', 'Jutro: ' + t[0].summary, t[0].allDay ? 'cały dzień' : hhmm(new Date(t[0].start))]);
  const night = scenes()[2];
  return `<div class="nightv">
    <div class="cols"><section><div class="eyebrow">${DAYS[d.getDay()]} · ${d.getDate()} ${MONTHS[d.getMonth()]}</div>
      <div class="clockbig" data-clock>${hhmm(d)}</div>
      <div style="display:flex;gap:28px;flex-wrap:wrap;margin-top:18px;font-size:18px;color:var(--ink2)"><span>W domu ${f1(X.avg)}°</span><span>Na dworze ${f1(outside())}°${weather() ? ', ' + esc(weather().cond) : ''}</span></div></section>
    <section aria-label="Przed snem"><div class="eyebrow" style="margin-bottom:12px">Przed snem</div>
      ${chk.map(([c, m, a, b]) => `<div class="chk ${c}"><span class="m">${esc(m)}</span><div style="display:flex;flex-direction:column;gap:2px"><b style="font-size:16px">${esc(a)}</b><span class="sub">${esc(b)}</span></div></div>`).join('')}</section></div>
    <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">
      <button class="btn dark" style="min-height:64px;font-size:18px;padding:0 28px" data-act="scene" data-e="${esc(night.eid || '')}">${ic('moon', 22)}Dobranoc</button>
      ${g && g.open ? '<button class="btn" style="min-height:64px" data-act="garage">Zamknij bramę</button>' : ''}
      <button class="btn" style="min-height:64px" data-act="view" data-v="cams">${ic('cam')}Kamery</button>
      <button class="btn" style="margin-left:auto;min-height:64px;background:transparent;border-color:transparent;color:var(--mute)" data-act="wake">Pokaż pełny panel</button>
    </div></div>`;
}

// ------------------------------------------------------------------ Start (Kineskop)
function lensSvg(avg, target, floors, size) {
  const C = 240; const ang = (t) => (135 + (t - 18) / 6 * 270) * Math.PI / 180;
  const P = (t, r) => { const tt = Math.max(18, Math.min(24, t)); return [C + r * Math.cos(ang(tt)), C + r * Math.sin(ang(tt))]; };
  const r1 = (n) => n.toFixed(1);
  let ticks = '';
  for (let i = 0; i <= 24; i++) { const t = 18 + i * 0.25; const M = i % 4 === 0; const a = P(t, 200); const b = P(t, M ? 182 : 192); ticks += `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${M ? '#8CFFB4' : '#1E7A47'}" stroke-width="1.5"/>`; }
  let labels = '';
  [18, 19, 20, 21, 22, 23, 24].forEach((t) => { const p = P(t, 214); labels += `<text x="${r1(p[0])}" y="${r1(p[1])}" text-anchor="middle" dominant-baseline="middle" font-size="20" fill="#4FD487" font-family="VT323, monospace">${t}</text>`; });
  let arc = '';
  if (Number.isFinite(avg)) { const a0 = P(18, 168); const a1 = P(avg, 168); const large = (Math.max(18, Math.min(24, avg)) - 18) / 6 * 270 > 180 ? 1 : 0; arc = `<path d="M${r1(a0[0])} ${r1(a0[1])} A168 168 0 ${large} 1 ${r1(a1[0])} ${r1(a1[1])}" fill="none" stroke="#8CFFB4" stroke-width="3"/>`; }
  let fl = '';
  floors.filter((f) => Number.isFinite(f.temp)).forEach((f) => { const c = P(f.temp, 176); const l = P(f.temp, 156); const lab = (f.name.match(/[IVX]+$/) || [f.name.slice(0, 1)])[0]; fl += `<rect x="${r1(c[0] - 3.5)}" y="${r1(c[1] - 3.5)}" width="7" height="7" fill="#8CFFB4"/><text x="${r1(l[0])}" y="${r1(l[1])}" text-anchor="middle" dominant-baseline="middle" font-size="18" fill="#8CFFB4" font-family="VT323, monospace">${esc(lab)}</text>`; });
  let tg = '';
  if (target && Number.isFinite(target.val)) { const g1 = P(target.val, 176); const g2 = P(target.val, 208); tg = `<line class="bl" x1="${r1(g1[0])}" y1="${r1(g1[1])}" x2="${r1(g2[0])}" y2="${r1(g2[1])}" stroke="#FFB347" stroke-width="4"/>`; }
  const delay = -((Date.now() % 5000) / 1000);
  return `<svg role="img" aria-label="Średnia temperatura ${f1(avg)} stopnia" viewBox="0 0 480 480" style="max-width:${size}px">
    <circle cx="240" cy="240" r="226" fill="none" stroke="#0F3D26"/><circle cx="240" cy="240" r="200" fill="none" stroke="#1E7A47"/>
    <circle cx="240" cy="240" r="150" fill="#031008" stroke="#1E7A47"/><circle cx="240" cy="240" r="100" fill="none" stroke="#0F3D26" stroke-dasharray="2 6"/>
    <path d="M40 240H440M240 40V440" stroke="#0F3D26"/>
    <g class="sw" style="animation-delay:${delay}s"><path d="M240 240 L240 40 A200 200 0 0 0 140 66.8 Z" fill="#5CFF9A" opacity=".07"/><path d="M240 240 L240 40" stroke="#5CFF9A" stroke-width="1.5" opacity=".8"/></g>
    ${ticks}${labels}${arc}${fl}${tg}
    <text x="240" y="238" text-anchor="middle" font-size="120" fill="#8CFFB4" font-family="VT323, monospace">${f1(avg)}</text>
    <text x="240" y="282" text-anchor="middle" font-size="22" letter-spacing="4" fill="#4FD487" font-family="VT323, monospace">ŚREDNIO °C</text>
    ${target ? `<text x="240" y="312" text-anchor="middle" font-size="22" letter-spacing="3" fill="#FFB347" font-family="VT323, monospace">CEL ${f1(target.val)}°</text>` : ''}
  </svg>`;
}
function waveD(amp) {
  let d = ''; const a = Math.max(0.25, Math.min(1.6, amp));
  for (let x = 0; x <= 1200; x += 6) { const k = 2 * Math.PI * x / 600; const y = 29 + a * (12 * Math.sin(4 * k) + 6 * Math.sin(13 * k) + 3 * Math.sin(29 * k)); d += (x ? 'L' : 'M') + x + ' ' + y.toFixed(1); }
  return d;
}
function headerB() {
  const admin = S.view.startsWith('a_');
  const T = admin
    ? [['a_heat', 'CIEPŁO'], ['a_energy', 'ENERGIA'], ['a_lights', 'POKOJE'], ['a_system', 'SYSTEM'], ['a_settings', 'USTAW.']]
    : [['start', 'START'], ['rooms', 'POKOJE'], ['cams', 'KAMERY']];
  const d = new Date();
  return `<header class="k-top"><span class="vt">DOM/${admin ? 'ADMIN' : 'BAJKOWE'}<span class="bl">▌</span></span>
    <nav class="k-tabs" aria-label="Widoki">${T.map(([v, l]) => `<button data-act="view" data-v="${v}" class="${S.view === v ? 'on' : ''}">${l}</button>`).join('')}</nav>
    <div class="right" style="font-family:var(--fontd);font-size:24px;letter-spacing:.08em"><span class="kdate" style="color:var(--mute)">${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}</span><span data-clock data-sec>${hhmm(d)}:${pad(d.getSeconds())}</span>
      <button class="kbtn" data-act="theme" title="Motyw">[A/B]</button>
      ${S.me.admin ? `<button class="kbtn" data-act="view" data-v="${admin ? 'start' : 'a_heat'}">${admin ? '[RODZINA]' : '[ADMIN]'}</button>` : ''}</div></header>`;
}
function startB() {
  const X = index(); const t = heatTarget(); const w = washer(); const g = garage(); const on = lightsOn(); const sc = school(); const wt = weather();
  const camE = X.roles.camera; const armed = S.armed && S.armed.k === 'garage' && S.armed.until > Date.now();
  const pw = num(X.roles.power); const hp = num(X.roles.hp_power);
  const pwKW = Number.isFinite(pw) ? (unit(X.roles.power) === 'W' ? pw / 1000 : pw) : (Number.isFinite(hp) ? (unit(X.roles.hp_power) === 'W' ? hp / 1000 : hp) : NaN);
  const pwLabel = Number.isFinite(pw) ? 'DOM' : 'POMPA';
  const rows = [];
  if (sc.kids.length) rows.push(['SZKOŁA', sc.kids.map((k) => `<span>${esc(k.name)} ${k.day && k.day.count ? (k.isToday ? 'do ' + esc(k.day.end) : 'jutro ' + esc(k.day.start)) : 'wolne'}${k.exams.length ? ' · ' + esc(k.exams[0].title || k.exams[0].kind) : ''}</span>`).join(''), Number.isFinite(sc.unread) && sc.unread > 0 ? `<span style="font-size:12px;color:var(--acc)">${sc.unread} WIAD.<span class="bl">▌</span></span>` : '']);
  else { const ev = calToday(); rows.push(['KALENDARZ', ev.length ? ev.slice(0, 2).map((e) => `<span>${e.allDay ? '' : hhmm(new Date(e.start)) + ' '}${esc(e.summary)}</span>`).join('') : '<span>dziś pusto</span>', '']); }
  if (w) rows.push(['PRALKA', `<span>${esc(w.state)}${w.fin && w.left !== null ? ' · ' + hhmm(w.fin) : ''}</span>${Number.isFinite(w.prog) && w.running ? `<span style="font-family:var(--fontd);font-size:18px;color:#5CFF9A">${'█'.repeat(Math.round(w.prog / 5))}${'░'.repeat(20 - Math.round(w.prog / 5))}</span>` : ''}`, `<span class="vt">${w.left !== null ? w.left + ' MIN' : '–'}</span>`]);
  if (g) rows.push(['BRAMA', `<span>${esc(g.label.toUpperCase())}</span><small>zmiana ${esc(rel(g.last))}</small>`, `<button class="kbtn acc" data-act="garage">${armed ? '[POTWIERDŹ]' : (g.open ? '[ZAMKNIJ]' : '[OTWÓRZ]')}</button>`]);
  rows.push(['ŚWIATŁA', `<span>${on.length ? esc(on.slice(0, 3).map((e) => shortName(e, (X.areas[X.areaOf(e)] || {}).name)).join(', ')) : 'wszystko zgaszone'}</span>`, `<button class="kbtn" data-act="alloff" ${on.length ? '' : 'disabled'}>[ZGAŚ]</button>`]);
  if (camE) rows.push(['KAMERA', `<span>${esc(fname(camE))} <span class="bl" style="color:#FF6B6B">● REC</span></span>`, '<button class="kbtn" data-act="view" data-v="cams">[PODGLĄD]</button>']);
  if (wt) rows.push(['POGODA', `<span>${esc(wt.cond)}</span><small>${esc(zoneText(true))}</small>`, `<span class="vt">${f1(outside(), 0)}°</span>`]);
  const ticker = [zoneText(true).toUpperCase(), g ? 'BRAMA ' + g.label.toUpperCase() : '', X.coldest ? 'NAJZIMNIEJ ' + X.coldest.name.toUpperCase() + ' ' + f1(X.coldest.temp) + '°' : '',
    X.roles.hp_pressure && ok(X.roles.hp_pressure) ? 'CIŚNIENIE ' + f1(num(X.roles.hp_pressure)) + ' BAR' : '', X.roles.hp_dhw && ok(X.roles.hp_dhw) ? 'CWU ' + f1(num(X.roles.hp_dhw), 0) + '°' : '',
    w && w.running && w.fin ? 'PRALKA KOŃCZY ' + hhmm(w.fin) : ''].filter(Boolean).join(' ··· ');
  const md = -((Date.now() % 30000) / 1000); const od = -((Date.now() % 2400) / 1000);
  return `<div class="wrap">${headerB()}
    <main class="k-main">
      <section class="k-lens" aria-label="Ciepło w domu"><span class="k-lab" style="align-self:flex-start">01 · CIEPŁO · ${esc((X.roles.heat_mode && sv(X.roles.heat_mode)) || 'SKAN').toUpperCase()}</span>
        ${lensSvg(X.avg, t, X.floorTemp, 440)}
        ${t ? `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center"><button class="kbtn" style="width:72px;min-height:48px;font-size:28px!important" data-act="target" data-d="-0.5" aria-label="Chłodniej">[−]</button>
          <span class="k-lab" style="letter-spacing:.14em">${X.coldest ? 'NAJZIMNIEJ ' + esc(X.coldest.name.toUpperCase()) : 'CEL TEMPERATURY'}</span>
          <button class="kbtn" style="width:72px;min-height:48px;font-size:28px!important" data-act="target" data-d="0.5" aria-label="Cieplej">[+]</button></div>` : ''}
      </section>
      <section class="k-idx" aria-label="Indeks domu">
        <h1 class="k-h1 gl">&gt; <span class="tw">DZIEN DOBRY, RODZINO</span><span class="bl">_</span></h1>
        <div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--line)" class="k-lab"><span>INDEKS</span><span>${S.connected && S.loaded ? 'STAN: SPRAWNY' : 'STAN: BRAK ŁĄCZA'}</span></div>
        <div>${rows.map((r, i) => `<div class="k-row rv" style="animation-delay:${1.6 + i * 0.2}s"><span class="n">${pad(i + 2)}</span><span class="k-lab" style="letter-spacing:.2em">${r[0]}</span><span class="v">${r[1]}</span>${r[2] || '<span></span>'}</div>`).join('')}</div>
        <div class="rv" style="animation-delay:${1.6 + rows.length * 0.2}s;display:flex;flex-direction:column;gap:4px;margin-top:auto">
          <div style="display:flex;justify-content:space-between" class="k-lab"><span>${pad(rows.length + 2)} · POBÓR MOCY · ${pwLabel}</span><span style="color:var(--ink)">${Number.isFinite(pwKW) ? f1(pwKW, 2) + ' KW · ' : ''}${g12w() ? 'TANIA STREFA' : 'DROGA STREFA'}</span></div>
          <div class="k-osc"><svg aria-hidden="true" viewBox="0 0 600 58" preserveAspectRatio="none"><g class="osc" style="animation-delay:${od}s"><path d="${waveD(Number.isFinite(pwKW) ? 0.35 + pwKW / 3 : 0.8)}" fill="none" stroke="#8CFFB4" stroke-width="1.6"/></g></svg></div>
        </div>
      </section>
    </main>
    <footer class="k-foot"><div style="display:flex;gap:8px;flex-wrap:wrap">${scenes().map((s) => `<button class="kbtn" data-act="scene" data-e="${esc(s.eid || '')}">${s.fk} ${s.label.toUpperCase()}</button>`).join('')}</div>
      <div class="k-mq"><span class="mq" style="animation-delay:${md}s">${esc(ticker)} ··· ${esc(ticker)} ··· </span></div></footer>
  </div>`;
}

// ------------------------------------------------------------------ Pokoje
function roomsView() {
  const X = index();
  if (!X.floors.find((f) => f.id === S.floor)) S.floor = X.floors[0] ? X.floors[0].id : null;
  const rooms = X.floors.length > 1 ? X.rooms.filter((r) => r.floor === S.floor) : X.rooms;
  const seg = X.floors.length > 1 ? `<div class="seg" role="group" aria-label="Piętro" style="max-width:520px">${X.floors.map((f) => `<button data-act="floor" data-f="${esc(f.id)}" class="${f.id === S.floor ? 'on' : ''}" aria-pressed="${f.id === S.floor}">${esc(f.name)}</button>`).join('')}</div>` : '';
  const cards = rooms.map((r) => `<article class="card room">
    <div class="ch"><h2>${esc(r.name)}</h2>${Number.isFinite(r.temp) ? `<span class="mid" style="font-size:28px">${f1(r.temp)}°</span>` : ''}</div>
    ${r.motion.length ? `<span class="motion ${r.motionNow ? 'now' : ''}"><span class="dot"></span>${r.motionNow ? 'ruch teraz' : 'ruch ' + esc(rel(r.motionLast))}</span>` : ''}
    ${Number.isFinite(r.hum) ? `<span class="sub">wilgotność ${f1(r.hum, 0)}%</span>` : ''}
    <div class="lights">${r.lights.map((e) => `<button class="tg ${sv(e) === 'on' ? 'on' : ''}" data-act="toggle" data-e="${esc(e)}" aria-pressed="${sv(e) === 'on'}" ${ok(e) ? '' : 'disabled'}><span>${esc(shortName(e, r.name))}${ok(e) ? '' : ' <span class="sub">(niedostępne)</span>'}</span><span class="sw2"><i></i></span></button>`).join('')}</div>
  </article>`).join('');
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">Obszary i piętra z Home Assistant</div><h1>Pokoje</h1></div>${seg}</section>
    <div class="rooms">${cards || '<p class="empty">Na tym piętrze nie ma pokoi z czujnikami ani światłami. Przypisz urządzenia do obszarów w HA.</p>'}</div></div>`;
}

// ------------------------------------------------------------------ Kamery
function camsView() {
  const X = index();
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">odświeżane co 3 s</div><h1>Kamery</h1></div></section>
    <div class="rooms" style="grid-template-columns:repeat(auto-fill,minmax(340px,1fr))">${X.cameras.map((e) => `<article class="card"><div class="ch"><h2>${esc(fname(e))}</h2><span class="pill">${esc(sv(e))}</span></div>
      <div class="cam"><img data-cam="${esc(e)}" alt="Podgląd: ${esc(fname(e))}" src="${camSrc(e)}"><span class="lbl"><span class="dot"></span>NA ŻYWO</span></div></article>`).join('') || '<p class="empty">Brak kamer w HA.</p>'}</div></div>`;
}

// ------------------------------------------------------------------ Admin: Ciepło
function chartLines(series, opts) {
  const W = 700; const H = 240; const x0 = 44; const x1 = 600; const y0 = 20; const y1 = 210;
  const all = series.flatMap((s) => s.pts.map((p) => p[1])).concat(opts.extraY || []).filter(Number.isFinite);
  if (!all.length) return '<p class="empty">Brak historii do wykresu.</p>';
  let lo = Math.floor(Math.min(...all) - 0.3); let hi = Math.ceil(Math.max(...all) + 0.3); if (hi - lo < 2) hi = lo + 2;
  const t0 = opts.t0; const t1 = opts.t1;
  const X = (t) => x0 + (t - t0) / (t1 - t0) * (x1 - x0); const Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
  let g = '';
  for (let v = lo; v <= hi; v += Math.max(1, Math.round((hi - lo) / 4))) g += `<path d="M${x0} ${Y(v).toFixed(1)}H${x1}" stroke="var(--line2)"/><text x="${x0 - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--mute)">${f1(v, opts.dec ?? 0)}${opts.unit || ''}</text>`;
  const bands = (opts.bands || []).map(([a, b]) => `<rect x="${X(a).toFixed(1)}" y="${y0}" width="${(X(b) - X(a)).toFixed(1)}" height="${y1 - y0}" fill="var(--info-soft)"/>`).join('');
  const ref = Number.isFinite(opts.ref) ? `<path d="M${x0} ${Y(opts.ref).toFixed(1)}H${x1}" stroke="var(--ink)" stroke-width="1.2" stroke-dasharray="5 5"/>` : '';
  const lines = series.map((s) => s.pts.length ? `<polyline points="${s.pts.map((p) => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round"/>` : '').join('');
  const lab = series.map((s) => { const l = s.pts[s.pts.length - 1]; return l ? `<text x="${x1 + 8}" y="${(Y(l[1]) + 4).toFixed(1)}" font-size="11" font-weight="600" fill="var(--ink2)">${esc(s.name)}</text>` : ''; }).join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => { const t = t0 + p * (t1 - t0); return `<text x="${X(t).toFixed(1)}" y="232" text-anchor="${p === 0 ? 'start' : p === 1 ? 'end' : 'middle'}" font-size="11" fill="var(--mute)">${p === 1 ? 'teraz' : hhmm(new Date(t))}</text>`; }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || 'wykres')}">${bands}${g}${ref}${lines}${lab}${ticks}</svg>`;
}
function cheapBands(t0, t1) {
  const out = []; let s = null; const d = new Date(t0);
  for (let t = t0; t <= t1; t += 15 * 60 * 1000) { d.setTime(t); const c = g12w(d); if (c && s === null) s = t; if (!c && s !== null) { out.push([s, t]); s = null; } }
  if (s !== null) out.push([s, t1]);
  return out;
}
function seriesFrom(hist, eid) {
  const arr = (hist || []).find((a) => a && a[0] && a[0].entity_id === eid) || [];
  return arr.map((p) => [new Date(p.last_changed || p.lu * 1000).getTime(), parseFloat(p.state)]).filter((p) => Number.isFinite(p[1]));
}
function adminHeat() {
  const X = index(); const R = X.roles; const t = heatTarget();
  const t1 = Date.now(); const t0 = t1 - 24 * 3600 * 1000;
  const floorSensors = X.floors.map((f) => ({ f, ents: X.rooms.filter((r) => (f.id ? r.floor === f.id : true) && r.comfort).flatMap((r) => r.temps) }));
  const ents = [...new Set(floorSensors.flatMap((x) => x.ents))];
  const hist = S.hist.heat; if (!hist) loadHistory('heat', ents, 24);
  const colors = ['#4A5BD0', '#E8590C', '#0E9384', '#8A5A00'];
  const series = hist ? floorSensors.map((x, i) => {
    const per = x.ents.map((e) => seriesFrom(hist, e)).filter((s) => s.length);
    if (!per.length) return null;
    const pts = [];
    for (let tt = t0; tt <= t1; tt += 30 * 60 * 1000) {
      const vals = per.map((s) => { let v = null; for (const p of s) { if (p[0] <= tt) v = p[1]; else break; } return v ?? s[0][1]; });
      pts.push([tt, vals.reduce((a, b) => a + b, 0) / vals.length]);
    }
    return { name: x.f.name, pts, color: colors[i % colors.length] };
  }).filter(Boolean) : [];
  if (series.length && X.coldest) { const cf = X.floors.find((f) => f.id === X.coldest.floor); series.forEach((s) => { if (cf && s.name === cf.name) s.w = 3; }); }
  if (S.theme === 'b') series.forEach((s, i) => { s.color = s.w === 3 ? '#8CFFB4' : (i % 2 ? '#2FA866' : '#4FD487'); if (s.w !== 3) s.dash = i % 2 ? '2 4' : ''; });
  const modeE = R.heat_mode; const opts = modeE ? (attr(modeE, 'options') || []) : [];
  const press = num(R.hp_pressure);
  const kv = [['Na dworze', f1(outside()) + '°'], ['Zasilanie', R.hp_flow ? f1(num(R.hp_flow)) + '°' : '–'], ['Powrót', R.hp_return ? f1(num(R.hp_return)) + '°' : '–'],
    ['CWU', R.hp_dhw ? f1(num(R.hp_dhw), 0) + '°' : '–'], ['Ciśnienie', Number.isFinite(press) ? f1(press) + ' bar' : '–'], ['Sprężarka', R.hp_compressor ? (sv(R.hp_compressor) === 'on' ? 'pracuje' : 'stoi') : '–']];
  const err = R.hp_error ? sv(R.hp_error) : null;
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">${esc(R.climate ? fname(R.climate) : 'pompa ciepła')}</div><h1>Ciepło</h1>
      <p class="sub" style="margin:4px 0 0">${esc(zoneText())} ${X.coldest ? 'Najzimniej: ' + esc(X.coldest.name) + ' ' + f1(X.coldest.temp) + '°.' : ''}</p></div></section>
    <div class="grid">
      <article class="card">
        <h2>Sterowanie</h2>
        ${opts.length ? `<label class="sub" for="modeSel">Tryb (${esc(modeE)})</label><select id="modeSel" class="in" data-act="mode">${opts.map((o) => `<option ${o === sv(modeE) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : '<span class="empty">Brak encji trybu (input_select).</span>'}
        ${t ? `<div class="ch"><span>Cel</span><div class="stepper"><button data-act="target" data-d="-0.5" aria-label="Obniż cel">−</button><div class="v"><small>CEL</small><b>${f1(t.val)}°</b></div><button data-act="target" data-d="0.5" aria-label="Podnieś cel">+</button></div></div>
          <span class="sub" style="font-family:ui-monospace,monospace;font-size:11px">${esc(t.eid)}</span>` : ''}
        ${R.temp_avg ? `<span class="sub" style="font-family:ui-monospace,monospace;font-size:11px">${esc(R.temp_avg)}</span>` : ''}
      </article>
      <article class="card s3"><div class="ch"><h2>Piętra · ostatnie 24 h</h2><div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}<span><i style="background:var(--info-soft);height:10px"></i>tania strefa</span>${t ? '<span><i style="border-top:2px dashed var(--ink);height:0;background:none"></i>cel</span>' : ''}</div></div>
        ${hist ? chartLines(series, { t0, t1, ref: t ? t.val : NaN, bands: cheapBands(t0, t1), unit: '°', label: 'Temperatura pięter przez ostatnie 24 godziny', extraY: t ? [t.val] : [] }) : '<p class="empty">Ładuję historię…</p>'}
      </article>
      <article class="card s2"><div class="ch"><h2>Pompa teraz</h2>${R.hp_compressor ? `<span class="pill ${sv(R.hp_compressor) === 'on' ? 'ok' : ''}">${sv(R.hp_compressor) === 'on' ? 'sprężarka pracuje' : 'sprężarka stoi'}</span>` : ''}</div>
        <div class="kv">${kv.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
        ${Number.isFinite(press) ? `<div class="bar" style="height:10px;position:relative"><i style="width:${Math.min(100, press / 3 * 100).toFixed(0)}%;background:${press < 1 ? 'var(--bad)' : 'var(--ok)'}"></i></div><span class="sub">ciśnienie: alarm poniżej 1,0 bar</span>` : ''}
      </article>
      <article class="card s2"><div class="ch"><h2>Błędy i pokoje</h2>${err ? `<span class="pill ${/^(0|ok|brak|none|-+)?$/i.test(String(err).trim()) ? 'ok' : 'warn'}">${esc(err)}</span>` : ''}</div>
        <table class="tbl"><thead><tr><th scope="col">Pokój</th><th scope="col" class="r">Temp.</th><th scope="col" class="r">vs cel</th></tr></thead><tbody>
        ${X.rooms.filter((r) => Number.isFinite(r.temp)).sort((a, b) => a.temp - b.temp).map((r) => `<tr><th scope="row">${esc(r.name)}${r.comfort ? '' : ' <span class="sub">(poza)</span>'}</th><td class="r">${f1(r.temp)}°</td><td class="r" style="${t && r.comfort && r.temp < t.val - 0.3 ? 'color:var(--acc-ink);font-weight:700' : ''}">${t ? (r.temp - t.val >= 0 ? '+' : '') + f1(r.temp - t.val) + '°' : '–'}</td></tr>`).join('')}
        </tbody></table></article>
    </div></div>`;
}

// ------------------------------------------------------------------ Admin: Energia
function adminEnergy() {
  const X = index(); const R = X.roles;
  const t1 = Date.now(); const t0 = t1 - 24 * 3600 * 1000;
  const pe = R.power || R.hp_power;
  const hist = pe ? S.hist['p_' + pe] : null; if (pe && !hist) loadHistory('p_' + pe, [pe], 24);
  const kw = (e, v) => (unit(e) === 'W' ? v / 1000 : v);
  const pts = hist ? seriesFrom(hist, pe).map((p) => [p[0], kw(pe, p[1])]) : [];
  let cheapKWh = 0; let peakKWh = 0;
  for (let i = 1; i < pts.length; i++) { const dt = (pts[i][0] - pts[i - 1][0]) / 3600000; const e = pts[i - 1][1] * dt; if (g12w(new Date(pts[i - 1][0]))) cheapKWh += e; else peakKWh += e; }
  const pc = num(R.price_cheap); const pp = num(R.price_peak);
  const cost = Number.isFinite(pc) && Number.isFinite(pp) ? cheapKWh * pc + peakKWh * pp : NaN;
  const consumers = Object.keys(S.states).filter((e) => e.startsWith('sensor.') && dc(e) === 'power' && ok(e) && !X.skip(e))
    .map((e) => [e, kw(e, num(e))]).filter((x) => Number.isFinite(x[1]) && x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maxC = consumers.length ? consumers[0][1] : 1;
  const day = new Date(); const zones = []; for (let h = 0; h < 24; h++) { const d = new Date(day); d.setHours(h, 0, 0, 0); zones.push(g12w(d)); }
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">taryfa G12w · weekendy w całości tanie</div><h1>Energia</h1><p class="sub" style="margin:4px 0 0">${esc(zoneText())}</p></div>
      <div class="kv" style="min-width:320px;flex:0 1 520px"><div><span>Strefa teraz</span><b>${g12w() ? 'tania' : 'droga'}</b></div><div><span>Cena kWh</span><b>${Number.isFinite(g12w() ? pc : pp) ? f1(g12w() ? pc : pp, 2) + ' zł' : '–'}</b></div><div><span>${pe ? (R.power ? 'Dom teraz' : 'Pompa teraz') : 'Moc'}</span><b>${pe ? f1(kw(pe, num(pe)), 2) + ' kW' : '–'}</b></div></div></section>
    <div class="grid">
      <article class="card s4"><div class="ch"><h2>Strefy dziś</h2><div class="legend"><span><i style="background:var(--info);height:10px"></i>tania</span><span><i style="background:var(--acc);height:10px"></i>droga</span></div></div>
        <div style="display:grid;grid-template-columns:repeat(24,1fr);gap:2px">${zones.map((c, h) => `<div title="${pad(h)}:00" style="height:28px;background:${c ? 'var(--info)' : 'var(--acc)'};opacity:${h === day.getHours() ? 1 : 0.55};border-radius:2px"></div>`).join('')}</div>
        <div style="display:flex;justify-content:space-between" class="sub"><span>00</span><span>06</span><span>13</span><span>15</span><span>22</span><span>24</span></div></article>
      <article class="card s3"><div class="ch"><h2>${pe ? esc(fname(pe)) + ' · 24 h' : 'Moc · 24 h'}</h2><span class="sub">${pe ? '' : 'Brak licznika domu - ustaw encję mocy w Ustawieniach'}</span></div>
        ${pe ? (hist ? chartLines([{ name: 'kW', pts, color: 'var(--acc)' }], { t0, t1, bands: cheapBands(t0, t1), unit: '', dec: 1, label: 'Moc w ostatnich 24 godzinach' }) : '<p class="empty">Ładuję historię…</p>') : ''}</article>
      <article class="card"><h2>Ostatnie 24 h</h2>
        <div class="kv" style="grid-template-columns:1fr"><div><span>w taniej strefie</span><b>${f1(cheapKWh, 1)} kWh</b></div><div><span>w drogiej strefie</span><b>${f1(peakKWh, 1)} kWh</b></div><div><span>koszt (ceny z HA)</span><b>${Number.isFinite(cost) ? f1(cost, 2) + ' zł' : '–'}</b></div></div>
        <span class="sub">${pe ? 'liczone z ' + esc(R.power ? 'licznika domu' : 'mocy pompy') : ''}</span></article>
      <article class="card s4"><h2>Kto teraz bierze prąd</h2>
        <div class="rows">${consumers.map(([e, v]) => `<div style="display:grid;grid-template-columns:minmax(140px,260px) 1fr 80px;gap:12px;align-items:center;min-height:34px"><span>${esc(fname(e))}</span><div class="bar"><i style="width:${(v / maxC * 100).toFixed(0)}%;background:var(--info)"></i></div><b style="text-align:right">${v < 1 ? f1(v * 1000, 0) + ' W' : f1(v, 2) + ' kW'}</b></div>`).join('') || '<span class="empty">Żaden czujnik mocy nie pokazuje teraz poboru.</span>'}</div></article>
    </div></div>`;
}

// ------------------------------------------------------------------ Admin: Światło i pokoje
function adminLights() {
  const X = index();
  const fl = (id) => (X.floors.find((f) => f.id === id) || {}).name || '';
  const rows = X.rooms.map((r) => {
    const on = r.lights.filter((e) => sv(e) === 'on').length;
    const bmin = r.bats.length ? Math.min(...r.bats.map(num)) : NaN;
    return `<tr><th scope="row">${esc(r.name)} <span class="sub">· ${esc(fl(r.floor))}</span></th><td class="r">${Number.isFinite(r.temp) ? f1(r.temp) + '°' : '–'}</td>
      <td>${r.motion.length ? (r.motionNow ? '<b style="color:var(--ok-ink)">teraz</b>' : esc(rel(r.motionLast))) : '–'}</td>
      <td>${r.lights.length ? on + ' / ' + r.lights.length : '–'}</td>
      <td class="r">${Number.isFinite(bmin) ? (bmin < 25 ? `<span class="pill warn">! ${f1(bmin, 0)}%</span>` : f1(bmin, 0) + '%') : '–'}</td></tr>`;
  }).join('');
  const all = X.lights;
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">obszary HA · ${X.rooms.length} pomieszczeń · ${all.length} świateł</div><h1>Światło i pokoje</h1></div></section>
    <div class="grid">
      <article class="card s3"><h2>Pokoje na żywo</h2><div class="scroll"><table class="tbl" style="min-width:560px"><thead><tr><th scope="col" style="width:34%">Pokój</th><th scope="col" class="r" style="width:12%">Temp.</th><th scope="col" style="width:20%">Ruch</th><th scope="col" style="width:14%">Światła</th><th scope="col" class="r" style="width:20%">Bateria</th></tr></thead><tbody>${rows}</tbody></table></div></article>
      <article class="card"><h2>Wszystkie światła</h2><div class="rows">${all.map((e) => `<button class="tg ${sv(e) === 'on' ? 'on' : ''}" data-act="toggle" data-e="${esc(e)}" aria-pressed="${sv(e) === 'on'}" ${ok(e) ? '' : 'disabled'}><span>${esc(fname(e))}${ok(e) ? '' : ' <span class="sub">(niedostępne)</span>'}</span><span class="sw2"><i></i></span></button>`).join('') || '<span class="empty">Brak świateł.</span>'}</div></article>
      ${schoolAdmin()}
    </div></div>`;
}
function schoolAdmin() {
  const X = index(); if (!X.kids.length) return '';
  return `<article class="card s4"><h2>Szkoła · mobiDziennik</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${X.kids.map((k) => {
    const a = (st(k.eid) || {}).attributes || {};
    const ex = (a.exams || []).slice(0, 3); const gr = (a.grades || []).slice(0, 3);
    return `<div class="card" style="box-shadow:none"><div class="ch"><b>${esc(k.name)}</b><span class="pill">${esc(a.where || '')}</span></div>
      <span class="sub">${esc(sv(k.eid))}</span>
      ${ex.length ? '<div class="rows">' + ex.map((x) => `<div class="row"><div class="l"><b>${esc(x.title || x.kind)}</b><span class="sub">${esc(x.label || '')} · ${esc(x.kind || '')}</span></div></div>`).join('') + '</div>' : ''}
      ${gr.length ? `<span class="sub">Oceny: ${gr.map((g) => esc((g.grade || g.value || '') + ' ' + (g.subject || ''))).join(' · ')}</span>` : ''}</div>`;
  }).join('')}</div></article>`;
}

// ------------------------------------------------------------------ Admin: System
function adminSystem() {
  const X = index(); const ids = Object.keys(S.states);
  const unav = ids.filter((e) => sv(e) === 'unavailable' && !X.skip(e) && !/^(update|button|scene|event|image|notify|tts|stt|conversation|ai_task)\./.test(e));
  const lowBat = ids.filter((e) => !X.skip(e) && ((e.startsWith('sensor.') && dc(e) === 'battery' && num(e) < 25) || (e.startsWith('binary_sensor.') && dc(e) === 'battery' && sv(e) === 'on')));
  const upd = ids.filter((e) => e.startsWith('update.') && sv(e) === 'on');
  const autos = ids.filter((e) => e.startsWith('automation.') && attr(e, 'last_triggered')).sort((a, b) => String(attr(b, 'last_triggered')).localeCompare(String(attr(a, 'last_triggered')))).slice(0, 8);
  const off = ids.filter((e) => e.startsWith('automation.') && sv(e) === 'off');
  const todo = [];
  if (!S.connected) todo.push(['bad', 'Brak połączenia z dodatkiem', '']);
  lowBat.slice(0, 6).forEach((e) => todo.push(['warn', fname(e) + ': ' + (e.startsWith('sensor.') ? f1(num(e), 0) + '%' : 'słaba'), 'wymień baterię']));
  if (upd.length) todo.push(['info', upd.length + ' aktualizacji czeka', upd.slice(0, 4).map((e) => fname(e).replace(/ (update|aktualizacja)$/i, '')).join(', ')]);
  if (unav.length) todo.push(['warn', unav.length + ' encji niedostępnych', unav.slice(0, 5).map((e) => fname(e)).join(', ')]);
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">Home Assistant · ${Object.keys(S.states).length} encji · dodatek Dom</div><h1>System i kamery</h1><p class="sub" style="margin:4px 0 0">${todo.length ? todo.length + ' rzeczy czeka na Ciebie.' : 'Nic nie czeka na Ciebie.'}</p></div>
      <div class="kv" style="min-width:300px;flex:0 1 520px"><div><span>Encje</span><b>${ids.length}</b></div><div><span>Automatyzacje</span><b>${ids.filter((e) => e.startsWith('automation.')).length}</b></div><div><span>Wyłączone</span><b>${off.length}</b></div></div></section>
    <div class="grid">
      <article class="card s2"><h2>Do zrobienia</h2><div class="rows">${todo.map(([lv, a, b]) => `<div class="row"><div class="l"><b>${esc(a)}</b><span class="sub" style="overflow-wrap:anywhere">${esc(b)}</span></div><span class="pill ${lv}">${lv === 'bad' ? 'pilne' : lv === 'warn' ? 'uwaga' : 'info'}</span></div>`).join('') || '<span class="empty">Wszystko gra.</span>'}</div></article>
      <article class="card s2"><h2>Kamery</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">${X.cameras.map((e) => `<div class="cam"><img data-cam="${esc(e)}" alt="${esc(fname(e))}" src="${camSrc(e)}"><span class="lbl"><span class="dot"></span>${esc(fname(e))}</span></div>`).join('') || '<span class="empty">Brak kamer.</span>'}</div></article>
      <article class="card s2"><h2>Automatyzacje · ostatnio</h2><table class="tbl"><thead><tr><th scope="col" style="width:66%">Automatyzacja</th><th scope="col" class="r">Ostatnio</th></tr></thead><tbody>${autos.map((e) => `<tr><th scope="row">${esc(fname(e))}${sv(e) === 'off' ? ' <span class="sub">(wył.)</span>' : ''}</th><td class="r">${esc(rel(attr(e, 'last_triggered')))}</td></tr>`).join('')}</tbody></table></article>
      <article class="card s2"><h2>Wygląd na tym urządzeniu</h2>
        <div class="seg" role="group" aria-label="Motyw"><button data-act="settheme" data-t="a" class="${S.theme === 'a' ? 'on' : ''}">Jasny</button><button data-act="settheme" data-t="b" class="${S.theme === 'b' ? 'on' : ''}">Kineskop</button></div>
        ${S.theme === 'b' ? `<button class="tg ${S.fx ? 'on' : ''}" data-act="fx" aria-pressed="${S.fx}"><span>Efekty kineskopu (linie, migotanie, szum)</span><span class="sw2"><i></i></span></button>` : ''}
        <span class="sub">Motyw zapisuje się osobno na każdym urządzeniu (tablet, telefony). Tryb nocny tabletu: 22:00-6:30 w motywie Jasnym.</span></article>
    </div></div>`;
}

// ------------------------------------------------------------------ Admin: Ustawienia
const ROLE_LABELS = [
  ['temp_avg', 'Średnia temperatura domu', 'sensor'], ['temp_out', 'Temperatura na zewnątrz', 'sensor'], ['heat_target', 'Cel ogrzewania', 'input_number'],
  ['climate', 'Termostat', 'climate'], ['heat_mode', 'Tryb ogrzewania', 'input_select'], ['washer_state', 'Pralka: stan', 'sensor'],
  ['washer_finish', 'Pralka: koniec programu', 'sensor'], ['washer_progress', 'Pralka: postęp %', 'sensor'], ['garage', 'Brama garażowa', 'cover'],
  ['camera', 'Kamera na Start', 'camera'], ['weather', 'Pogoda', 'weather'], ['power', 'Moc całego domu', 'sensor'], ['hp_power', 'Moc pompy', 'sensor'],
  ['hp_flow', 'Pompa: zasilanie', 'sensor'], ['hp_return', 'Pompa: powrót', 'sensor'], ['hp_dhw', 'Pompa: CWU', 'sensor'], ['hp_pressure', 'Pompa: ciśnienie', 'sensor'],
  ['hp_error', 'Pompa: kod błędu', 'sensor'], ['hp_compressor', 'Pompa: sprężarka', 'binary_sensor'], ['price_cheap', 'Cena kWh tania', 'input_number'],
  ['price_peak', 'Cena kWh droga', 'input_number'], ['scene_away', 'Scena: Wychodzimy', 'scene|script'], ['scene_film', 'Scena: Film', 'scene|script'],
  ['scene_night', 'Scena: Dobranoc', 'scene|script'],
];
function adminSettings() {
  const X = index(); const map = S.settings.map || {};
  const lists = {};
  ROLE_LABELS.forEach(([, , d]) => { if (!lists[d]) { const re = new RegExp('^(' + d + ')\\.'); lists[d] = Object.keys(S.states).filter((e) => re.test(e)).sort(); } });
  return `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}
    <section class="hero"><div><div class="eyebrow">co panel bierze z Home Assistant</div><h1>Ustawienia</h1><p class="sub" style="margin:4px 0 0">Puste pole = wykrywanie automatyczne (wartość w podpowiedzi).</p></div>
      <div class="scenes"><button class="btn dark" data-act="save">Zapisz</button></div></section>
    <article class="card">
      ${ROLE_LABELS.map(([k, label, d]) => `<div class="field"><label for="r_${k}">${esc(label)}</label><select id="r_${k}" data-role="${k}"><option value="">auto: ${esc(X.roles[k] && !map[k] ? X.roles[k] : (map[k] ? '' : 'nie znaleziono'))}</option>${lists[d].map((e) => `<option value="${esc(e)}" ${map[k] === e ? 'selected' : ''}>${esc(e)} · ${esc(fname(e))}</option>`).join('')}</select></div>`).join('')}
      <button class="tg ${S.settings.night === false ? '' : 'on'}" data-act="night" aria-pressed="${S.settings.night !== false}"><span>Tryb nocny tabletu (22:00-6:30, motyw Jasny)</span><span class="sw2"><i></i></span></button>
    </article></div>`;
}

// ------------------------------------------------------------------ render
let rq = 0; let dirty = false; let lastHtml = '';
function invalidate() { IDX = null; schedule(); }
function schedule() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
function render() {
  const a = document.activeElement;
  if (a && $app.contains(a) && (a.tagName === 'SELECT' || a.tagName === 'INPUT')) return;
  body.dataset.theme = S.theme === 'b' ? 'b' : 'a';
  body.classList.toggle('nofx', !S.fx);
  if (S.hello && !S.me.admin && S.view.startsWith('a_')) S.view = 'start';
  const night = isNight();
  body.classList.toggle('night', night);
  const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = S.theme === 'b' ? '#04120A' : night ? '#0D0F14' : '#F3F2EE';
  let html;
  if (!S.loaded && !S.connected) html = `<div class="wrap">${S.theme === 'b' ? headerB() : headerA()}<p class="empty">Łączenie z domem…</p></div>`;
  else if (S.view === 'start') html = night ? nightA() : (S.theme === 'b' ? startB() : startA());
  else if (S.view === 'rooms') html = roomsView();
  else if (S.view === 'cams') html = camsView();
  else if (S.view === 'a_heat') html = adminHeat();
  else if (S.view === 'a_energy') html = adminEnergy();
  else if (S.view === 'a_lights') html = adminLights();
  else if (S.view === 'a_system') html = adminSystem();
  else if (S.view === 'a_settings') html = adminSettings();
  else { S.view = 'start'; html = startA(); }
  if (S.theme === 'b' && S.loaded && !S.introDone) { S.introDone = true; intro(); }
  if (html !== lastHtml) { $app.innerHTML = html; lastHtml = html; }
}
setInterval(() => { if (dirty && !body.classList.contains('intro')) { dirty = false; schedule(); } }, 1500);

function setTheme(t) {
  S.theme = t; LS.set('theme', t);
  S.introDone = false;
  render();
}
function intro() {
  body.classList.add('poweron', 'intro');
  clearTimeout(intro.t1); clearTimeout(intro.t2);
  intro.t1 = setTimeout(() => body.classList.remove('poweron'), 1500);
  intro.t2 = setTimeout(() => { body.classList.remove('intro'); }, 4600);
}

// ------------------------------------------------------------------ akcje
const ACT = {
  view(el) { S.view = el.dataset.v; LS.set('view', S.view.startsWith('a_') ? 'start' : S.view); window.scrollTo(0, 0); if (S.view.startsWith('a_')) { S.hist = {}; S.histAt = {}; } render(); },
  theme() { setTheme(S.theme === 'b' ? 'a' : 'b'); toast(S.theme === 'b' ? 'Motyw: Kineskop' : 'Motyw: Jasny'); },
  settheme(el) { setTheme(el.dataset.t); },
  fx() { S.fx = !S.fx; LS.set('fx', S.fx ? '1' : '0'); render(); },
  target(el) { setTarget(parseFloat(el.dataset.d)); },
  toggle(el) { const e = el.dataset.e; const d = dom(e); call(d === 'light' ? 'light' : 'switch', 'toggle', { entity_id: e }); },
  alloff() { const on = lightsOn(); if (!on.length) return; const L = on.filter((e) => dom(e) === 'light'); const W = on.filter((e) => dom(e) === 'switch'); if (L.length) call('light', 'turn_off', { entity_id: L }); if (W.length) call('switch', 'turn_off', { entity_id: W }); toast('Gaszę ' + on.length + ' świateł'); },
  garage() {
    const g = garage(); if (!g) return;
    if (!(S.armed && S.armed.k === 'garage' && S.armed.until > Date.now())) { S.armed = { k: 'garage', until: Date.now() + 4000 }; render(); setTimeout(render, 4100); return; }
    S.armed = null; call('cover', g.open ? 'close_cover' : 'open_cover', { entity_id: g.eid }).then((r) => { if (r.success) toast(g.open ? 'Zamykam bramę' : 'Otwieram bramę'); }); render();
  },
  scene(el) { runScene(el.dataset.e || null); },
  floor(el) { S.floor = el.dataset.f; LS.set('floor', S.floor); render(); },
  wake() { S.nightOff = Date.now() + 10 * 60 * 1000; render(); },
  night() { S.settings.night = S.settings.night === false; saveSettings(); },
  save() {
    const map = {};
    $app.querySelectorAll('select[data-role]').forEach((s) => { if (s.value) map[s.dataset.role] = s.value; });
    S.settings.map = map; saveSettings();
  },
};
async function saveSettings() {
  try {
    const r = await fetch('api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ map: S.settings.map || {}, night: S.settings.night }) });
    if (r.ok) { const j = await r.json(); S.settings = j.settings; toast('Zapisane'); invalidate(); } else toast('Nie zapisano: ' + (await r.text()));
  } catch (e) { toast('Nie zapisano'); }
}
$app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
  if (el.tagName === 'SELECT') return;
  const f = ACT[el.dataset.act]; if (f) { ev.preventDefault(); f(el); }
});
$app.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset && el.dataset.act === 'mode') { const e = index().roles.heat_mode; if (e) call('input_select', 'select_option', { entity_id: e, option: el.value }).then((r) => { if (r.success) toast('Tryb: ' + el.value); }); el.blur(); }
});
$app.addEventListener('focusout', () => setTimeout(schedule, 50));
document.addEventListener('keydown', (ev) => {
  if (S.theme !== 'b' || S.view !== 'start' || ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT') return;
  const i = { F1: 0, F2: 1, F3: 2 }[ev.key]; if (i === undefined) return; ev.preventDefault(); runScene(scenes()[i].eid);
});

// zegar, kamery, tryb nocny
let wasNight = null;
setInterval(() => {
  const d = new Date();
  document.querySelectorAll('[data-clock]').forEach((el) => { el.textContent = el.hasAttribute('data-sec') ? hhmm(d) + ':' + pad(d.getSeconds()) : hhmm(d); });
  const n = isNight(); if (wasNight !== null && n !== wasNight) render(); wasNight = n;
}, 1000);
let camBusy = false;
setInterval(async () => {
  if (document.hidden || camBusy) return;
  const cams = [...new Set([...document.querySelectorAll('img[data-cam]')].map((i) => i.dataset.cam))];
  if (!cams.length) return;
  camBusy = true;
  for (const e of cams) {
    try {
      const r = await fetch('api/camera/' + encodeURIComponent(e) + '?t=' + Date.now());
      if (!r.ok) continue;
      const u = URL.createObjectURL(await r.blob()); const old = CAM[e]; CAM[e] = u;
      document.querySelectorAll('img[data-cam]').forEach((i) => { if (i.dataset.cam === e) i.src = u; });
      if (old) setTimeout(() => URL.revokeObjectURL(old), 8000);
    } catch (x) { /* kamera chwilowo niedostępna */ }
  }
  camBusy = false;
}, 3000);
setInterval(() => { loadCalendar(); if (S.view.startsWith('a_')) schedule(); }, 60 * 1000);

// sesja ingress, gdy panel siedzi w pulpicie HA (karta Strona internetowa) - podtrzymanie co minutę
let SESS = (location.hash.match(/s=([^&]+)/) || [])[1] || null;
function parentHass() {
  let w = window;
  for (let i = 0; i < 5; i++) {
    try { if (w === w.parent) break; w = w.parent; const ha = w.document.querySelector('home-assistant'); if (ha && ha.hass && ha.hass.connection) return ha.hass; } catch (e) { break; }
  }
  return null;
}
if (SESS) history.replaceState(null, '', location.pathname + location.search);
setInterval(async () => {
  const h = parentHass(); if (!h) return;
  const sv = (endpoint, data) => h.callWS({ type: 'supervisor/api', endpoint, method: 'post', ...(data ? { data } : {}) });
  try { if (SESS) { await sv('/ingress/validate_session', { session: SESS }); return; } } catch (e) { /* sesja wygasła */ }
  try { const r = await sv('/ingress/session'); if (r && r.session) { SESS = r.session; document.cookie = 'ingress_session=' + SESS + ';path=/api/hassio_ingress/;SameSite=Strict' + (location.protocol === 'https:' ? ';Secure' : ''); } } catch (e) { /* spróbuje za minutę */ }
}, 60000);

render();
connect();
})();
