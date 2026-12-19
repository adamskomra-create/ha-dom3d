// ------------------------------------------------------------------ indeks domu (struktura; wartości liczone na bieżąco)
let IDX = null;
const LIGHTY = /swiat|lamp|oswietl|wlacznik|kinkiet|zyrandol|zarowk|(^|[^a-z])led([^a-z]|$)|lustro|light|tasm|reflektor/;
const NOT_LIGHT = /a1mini|bambu|printer|drukark|wskaznik|indicator|turbo|detach|network_led|dock|grill(?!plats)|child_lock|blokad|alarm|czujnik|sensor|zalani|enabled|powiadom|wykryw/;
const NOT_COMFORT = /garaz|taras|ogrod|strych|kotlown|zewn|balkon/;
const NOT_CAM = /a1mini|bambu|printer|drukark/;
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
  let floors = (R.floors || []).slice().sort((a, b) => (b.level ?? 0) - (a.level ?? 0)).map((f) => ({ id: f.floor_id, name: f.name, level: f.level ?? 0 }));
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
    garage: pick('garage', (e) => e.startsWith('cover.') && (dc(e) === 'garage' || dc(e) === 'gate' || has(e, /brama|garaz|garage/))),
    camera: pick('camera', (e) => e.startsWith('camera.') && !has(e, NOT_CAM), (e) => (has(e, /brama|front|przod|wejsc|drzwi|gate/) ? 1 : 0)),
    weather: pick('weather', (e) => e.startsWith('weather.')),
    power: pick('power', (e) => e.startsWith('sensor.') && dc(e) === 'power' && has(e, /dom|total|licznik|sieci|grid|house|calkowit/)),
    hp_power: pick('hp_power', (e) => e.startsWith('sensor.') && dc(e) === 'power' && attr(e, 'state_class') === 'measurement' && /^k?W$/.test(unit(e) || '') && has(e, /boiler|compressor|sprezar|pompa|heat_?pump/) && !has(e, /output|nominal|max|rated|setpoint|znamion/)),
    hp_energy: pick('hp_energy', (e) => e.startsWith('sensor.') && dc(e) === 'energy' && attr(e, 'state_class') === 'total_increasing' && has(e, /boiler|compressor|sprezar|pompa|heat/) && !has(e, /cooling|pool|chlodz|basen|_dhw_|cwu/) && num(e) < 1e8, (e) => (has(e, /total_energy_consumption$/) ? 3 : 0) + (has(e, /total/) ? 1 : 0)),
    hp_flow: pick('hp_flow', (e) => e.startsWith('sensor.boiler') && has(e, /flow_temp|curflowtemp|zasilan/) && !has(e, /selected|target|set/)),
    hp_return: pick('hp_return', (e) => e.startsWith('sensor.boiler') && has(e, /return_temp|rettemp|powrot/)),
    hp_dhw: pick('hp_dhw', (e) => e.startsWith('sensor.boiler') && has(e, /dhw|ww_|cwu/) && dc(e) === 'temperature' && !has(e, /_set_|setpoint|selected|target/), (e) => (has(e, /current|curr/) ? 2 : 0) + (has(e, /intern/) ? 1 : 0)),
    hp_pressure: pick('hp_pressure', (e) => e.startsWith('sensor.') && (unit(e) === 'bar' || dc(e) === 'pressure') && has(e, /boiler|system|instalac|cisnien|pressure/) && !has(e, /atmos|baro|weather|pogod/)),
    hp_error: pick('hp_error', (e) => e === 'sensor.boiler_last_error_code' || (e.startsWith('sensor.boiler') && has(e, /last_error|service_code/))),
    hp_compressor: pick('hp_compressor', (e) => e === 'binary_sensor.boiler_hp_compressor' || (e.startsWith('binary_sensor.boiler') && has(e, /compressor|sprezar/))),
    price_cheap: pick('price_cheap', (e) => e.startsWith('input_number.') && has(e, /cena_tania|price_cheap|tania_cena/)),
    price_peak: pick('price_peak', (e) => e.startsWith('input_number.') && has(e, /cena_droga|price_peak|droga_cena/)),
    music_player: pick('music_player', (e) => e.startsWith('media_player.') && plat(e) === 'music_assistant', (e) => (sv(e) === 'playing' ? 2 : ok(e) ? 1 : 0)),
    scene_away: pick('scene_away', (e) => /^(scene|script)\./.test(e) && has(e, /wychodz|away|leave/)),
    scene_film: pick('scene_film', (e) => /^(scene|script)\./.test(e) && has(e, /film|movie|kino/)),
    scene_night: pick('scene_night', (e) => /^(scene|script)\./.test(e) && has(e, /dobranoc|good_?night|bedtime/)),
  };
  const lights = ids.filter((e) => !skip(e) && !has(e, NOT_LIGHT) && (dom(e) === 'light' || (dom(e) === 'switch' && has(e, LIGHTY))))
    .sort((a, b) => fname(a).localeCompare(fname(b), 'pl'));
  const lightSet = new Set(lights);
  const kids = ids.filter((e) => e.startsWith('sensor.') && attr(e, 'student') && attr(e, 'today') !== undefined)
    .map((e) => ({ eid: e, name: attr(e, 'student') || fname(e) })).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const schoolMsg = ids.find((e) => /^sensor\.mobi_nieprzeczytane$/.test(e)) || null;
  const persons = ids.filter((e) => e.startsWith('person.') && ok(e) && (attr(e, 'device_trackers') || []).length);
  const cameras = ids.filter((e) => e.startsWith('camera.') && !has(e, NOT_CAM) && !skip(e))
    .sort((a, b) => (a === roles.camera ? -1 : b === roles.camera ? 1 : fname(a).localeCompare(fname(b), 'pl')));
  const motionOK = (e) => e.startsWith('binary_sensor.') && ['motion', 'occupancy', 'presence'].includes(dc(e)) && !skip(e) && plat(e) !== 'frigate';
  // Frigate: czujniki osoby/auta dla każdej kamery (binary_sensor.<kamera>_person_occupancy)
  const camObj = {}; const frigCam = {};
  const OCC = /_(person|car|dog|cat|bicycle|motorcycle)_occupancy$/;
  cameras.forEach((c) => {
    const base = c.split('.')[1]; const dev = er[c] && er[c].di;
    const fn = attr(c, 'camera_name'); if (fn) frigCam[fn] = c;
    camObj[c] = ids.filter((e) => e.startsWith('binary_sensor.') && OCC.test(e) && ((dev && er[e] && er[e].di === dev) || e.startsWith('binary_sensor.' + base + '_') || (fn && e.startsWith('binary_sensor.' + fn + '_'))));
  });
  const autos = ids.filter((e) => e.startsWith('automation.'));
  const rooms = Object.values(areas).map((a) => {
    const ents = a.ents.filter((e) => !skip(e));
    const temps = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'temperature');
    const hums = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'humidity');
    const motion = ents.filter(motionOK);
    const ls = ents.filter((e) => lightSet.has(e));
    const bats = ents.filter((e) => e.startsWith('sensor.') && dc(e) === 'battery');
    const an = ' ' + norm(a.name).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    const auto = an.length > 4 ? autos.find((e) => has(e, /ruch|motion|obecn|presence/) && (' ' + norm(fname(e) + ' ' + e.split('.')[1]).replace(/[^a-z0-9]+/g, ' ') + ' ').includes(an)) || null : null;
    return { ...a, temps, hums, motion, lights: ls, bats, auto, comfort: !NOT_COMFORT.test(norm(a.name)) };
  }).filter((r) => r.temps.length || r.lights.length || r.motion.length)
    .sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const floorOf = (fid) => floors.find((f) => f.id === fid) || null;
  const media = ids.filter((e) => e.startsWith('media_player.') && !skip(e) && sv(e) !== 'unavailable' && plat(e) !== 'xbox' && plat(e) !== 'music_assistant' && !/xbox/.test(e)).slice(0, 3);
  const cwu = ids.find((e) => e.startsWith('script.') && /cwu|c_w_u|ciepla_woda|dhw/.test(e) && /wymus|boost|podgrz|grzej/.test(e)) || null;
  const pumpFlags = ids.filter((e) => e.startsWith('input_boolean.') && /^input_boolean\.(pompa|cwu|co)_/.test(e));
  // przycisk dzwonka (np. IKEA na Zigbee): encja zdarzenia + bateria tego samego urządzenia
  const bellEv = ids.find((e) => e.startsWith('event.') && has(e, /dzwon|doorbell/)) || null;
  let bell = null;
  const bellLast = ids.find((e) => e.startsWith('sensor.') && /dzwonek_ostatnio|doorbell_last/.test(e)) || null;
  const bellScript = ids.includes('script.dzwonek') ? 'script.dzwonek' : null;
  const bellActive = ids.includes('input_boolean.dzwonek_aktywny') ? 'input_boolean.dzwonek_aktywny' : null;
  if (bellEv || bellLast || bellScript) {
    const di = bellEv && er[bellEv] && er[bellEv].di;
    // bateria: najpierw „ostatnia znana” z HA (przycisk śpi i bywa niedostępny), inaczej czujnik urządzenia
    const rawBatt = (di && ids.find((e) => e.startsWith('sensor.') && dc(e) === 'battery' && er[e] && er[e].di === di)) || null;
    const keptBatt = ids.find((e) => e.startsWith('sensor.') && dc(e) === 'battery' && /dzwonek_bateria/.test(e)) || null;
    bell = { ev: bellEv, batt: keptBatt || rawBatt, rawBatt, lastS: bellLast, script: bellScript, active: bellActive,
      evs: di ? ids.filter((e) => e.startsWith('event.') && er[e] && er[e].di === di) : (bellEv ? [bellEv] : []) };
  }
  const swDev = new Set(ids.filter((e) => e.startsWith('switch.') && er[e] && er[e].di).map((e) => er[e].di));
  const contacts = ids.filter((e) => e.startsWith('binary_sensor.') && ['door', 'window', 'opening', 'garage_door'].includes(dc(e)) && !skip(e)
    && !(dc(e) === 'garage_door' && roles.garage) && !(er[e] && er[e].di && swDev.has(er[e].di)));
  IDX = { er, areaOf, skip, plat, areas, floors, floorOf, roles, lights, kids, schoolMsg, persons, cameras, camObj, frigCam, rooms, media, cwu, pumpFlags, bell, contacts };
  return IDX;
}

// ------------------------------------------------------------------ wartości bieżące
const avgOf = (ents) => { const v = ents.map(num).filter((n) => Number.isFinite(n) && ok2(n)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN; };
const ok2 = (n) => n > -40 && n < 70;
function roomTemp(r) { return avgOf(r.temps.filter(ok)); }
function roomHum(r) { return avgOf(r.hums.filter(ok)); }
function roomMotion(r) {
  let last = null; let now = false;
  r.motion.forEach((e) => { if (sv(e) === 'on') now = true; const lc = st(e) && st(e).last_changed; if (lc && (!last || lc > last)) last = lc; });
  return { now, last };
}
function floorTemp(f) {
  const rs = IDX.rooms.filter((r) => (f.id ? r.floor === f.id : true) && r.comfort).map(roomTemp).filter(Number.isFinite);
  return rs.length ? rs.reduce((s, x) => s + x, 0) / rs.length : NaN;
}
function houseTemp() {
  const X = index();
  let avg = num(X.roles.temp_avg); let src = 'sensor';
  const rooms = X.rooms.filter((r) => r.comfort).map(roomTemp).filter(Number.isFinite);
  if (!(avg > 5 && avg < 40)) avg = NaN;
  if (!Number.isFinite(avg) && rooms.length) { avg = rooms.reduce((s, x) => s + x, 0) / rooms.length; src = 'rooms'; }
  if (!Number.isFinite(avg) && X.roles.climate) { const c = parseFloat(attr(X.roles.climate, 'current_temperature')); if (Number.isFinite(c)) { avg = c; src = 'climate'; } }
  const dead = X.rooms.filter((r) => r.comfort && r.temps.length && !r.temps.some(ok)).length;
  return { t: avg, src, dead };
}
function heatTarget() {
  const X = index();
  if (X.roles.heat_target) return { val: num(X.roles.heat_target), eid: X.roles.heat_target, kind: 'input', min: +(attr(X.roles.heat_target, 'min') ?? 15), max: +(attr(X.roles.heat_target, 'max') ?? 26), step: +(attr(X.roles.heat_target, 'step') ?? 0.5) };
  if (X.roles.climate) return { val: parseFloat(attr(X.roles.climate, 'temperature')), eid: X.roles.climate, kind: 'climate', min: +(attr(X.roles.climate, 'min_temp') ?? 15), max: +(attr(X.roles.climate, 'max_temp') ?? 26), step: 0.5 };
  return null;
}
let targetT = 0;
function setTarget(v, now) {
  const t = heatTarget(); if (!t) return;
  v = clamp(Math.round(v / t.step) * t.step, t.min, t.max);
  if (S.states[t.eid]) { if (t.kind === 'input') S.states[t.eid] = { ...S.states[t.eid], state: String(v) }; else S.states[t.eid] = { ...S.states[t.eid], attributes: { ...S.states[t.eid].attributes, temperature: v } }; }
  schedule(); clearTimeout(targetT);
  targetT = setTimeout(() => {
    if (t.kind === 'input') call('input_number', 'set_value', { entity_id: t.eid, value: v });
    else call('climate', 'set_temperature', { entity_id: t.eid, temperature: v });
  }, now ? 0 : 700);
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
  const done = !running && /skoncz|finish|koniec|gotow/.test(norm(label)) && R.washer_state && Date.now() - new Date(st(R.washer_state).last_changed) < 3 * 3600e3;
  return { label, left, fin, prog, running, done, since: R.washer_state && st(R.washer_state) ? st(R.washer_state).last_changed : null };
}
// dzwonek przy bramie: ostatni dzwonek (zdjęcie + opis AI) i historia z sensor.dzwonek_ostatnio
function doorbell() {
  const b = index().bell; if (!b) return null;
  const okT = (e) => { const v = e && sv(e); if (!v || v === 'unknown' || v === 'unavailable') return null; const d = new Date(v); return isNaN(d) ? null : d; };
  const raw = b.lastS ? attr(b.lastS, 'historia') : null;
  const hist = (Array.isArray(raw) ? raw : []).filter((h) => h && h.czas).map((h) => ({ t: new Date(h.czas), opis: h.opis || '', foto: h.zdjecie || '' }));
  const last = okT(b.lastS);
  const press = b.evs.map(okT).filter(Boolean).sort((x, y) => y - x)[0] || null;
  return { ...b, hist, last, press, opis: b.lastS ? attr(b.lastS, 'opis') || '' : '', foto: b.lastS ? attr(b.lastS, 'zdjecie') || '' : '',
    battery: b.batt ? num(b.batt) : NaN, asleep: !!(b.ev && sv(b.ev) === 'unavailable'),
    ringing: (b.active && sv(b.active) === 'on') || (b.script && sv(b.script) === 'on') };
}
// otwarte drzwi i okna (czujniki otwarcia)
function contactName(e) {
  let n = fname(e).replace(/czujnik\s*/i, '').replace(/otwarci[ae]\s*/i, '').replace(/\(nowy\)/i, '').replace(/\s+/g, ' ').trim();
  if (/^dom$/i.test(n) || !n) n = 'Drzwi wejściowe';
  return n.charAt(0).toUpperCase() + n.slice(1);
}
function openings() { return (index().contacts || []).filter((e) => sv(e) === 'on').map((e) => ({ e, name: contactName(e), since: st(e) && st(e).last_changed })); }
function doorbellFresh() { const d = doorbell(); return !!(d && (d.ringing || (d.last && Date.now() - d.last < 10 * 60000))); }
function garage() {
  const e = index().roles.garage; if (!e) return null;
  const s = sv(e);
  const open = s === 'open' || s === 'opening';
  const moving = s === 'opening' || s === 'closing';
  const label = { open: 'Otwarta', opening: 'Otwiera się', closing: 'Zamyka się', closed: 'Zamknięta' }[s] || 'Brak danych';
  const X = index(); const ids = Object.keys(S.states);
  const inGar = (x) => (X.areaOf && /gara/.test(norm(X.areaOf(x) || ''))) || /gara/.test(norm(x + ' ' + fname(x)));
  const occ = ids.find((x) => x.startsWith('binary_sensor.') && ['occupancy', 'motion', 'presence'].includes(dc(x)) && inGar(x) && !X.skip(x)) || null;
  const present = occ && ok(occ) ? sv(occ) === 'on' : null;
  return { eid: e, s, open, moving, label, last: st(e) && st(e).last_changed, okk: ok(e), occ, present, occSince: occ && st(occ) ? st(occ).last_changed : null,
    auto: S.states['input_boolean.garaz_auto_zamykanie'] ? 'input_boolean.garaz_auto_zamykanie' : null, mins: S.states['input_number.garaz_czas_bez_ruchu'] ? 'input_number.garaz_czas_bez_ruchu' : null };
}
// gniazdka z harmonogramem (np. choinka): switch + input_boolean.<nazwa>_harmonogram + input_datetime.<nazwa>_wlacz / _wylacz
function timedPlugs() {
  const ids = Object.keys(S.states); const X = index();
  return ids.filter((e) => e.startsWith('switch.') && /choink/.test(norm(e + ' ' + fname(e))) && !X.skip(e)).map((e) => {
    const base = (norm(fname(e)).match(/choink\w*/) || ['choinka'])[0].replace(/i$/, 'a');
    const h = (d, k) => (S.states[d + '.' + base + '_' + k] ? d + '.' + base + '_' + k : null);
    const dev = X.er[e] && X.er[e].di;
    const same = (c) => ids.find((x) => x.startsWith('sensor.') && dc(x) === c && X.er[x] && dev && X.er[x].di === dev) || null;
    const pw = same('power'); const en = same('energy');
    return { e, name: fname(e).replace(/^salon\s+/i, ''), on: sv(e) === 'on', okk: ok(e), pw, en, sched: h('input_boolean', 'harmonogram'), tOn: h('input_datetime', 'wlacz'), tOff: h('input_datetime', 'wylacz') };
  });
}
function weather() {
  const e = index().roles.weather; if (!e) return null;
  return { t: parseFloat(attr(e, 'temperature')), cond: WEATHER[sv(e)] || sv(e), key: sv(e) };
}
function outside() { const X = index(); const n = num(X.roles.temp_out); if (Number.isFinite(n)) return n; const w = weather(); return w ? w.t : NaN; }
function g12w(d = new Date()) {
  const day = d.getDay(); const h = d.getHours() + d.getMinutes() / 60;
  if (day === 0 || day === 6) return true;
  return h < 6 || (h >= 13 && h < 15) || h >= 22;
}
function nextZone(d = new Date()) {
  const cur = g12w(d); const t = new Date(d); t.setSeconds(0, 0); t.setMinutes(Math.floor(t.getMinutes() / 15) * 15);
  for (let i = 0; i < 7 * 24 * 4; i++) { t.setMinutes(t.getMinutes() + 15); if (g12w(t) !== cur) return { cheap: !cur, at: new Date(t) }; }
  return null;
}
function whenText(at) { return at.toDateString() === new Date().toDateString() ? hhmm(at) : DAYS3[at.getDay()] + ' ' + hhmm(at); }
// zużycie z licznika kWh (EMS-ESP): przyrosty przypisane do strefy G12w, w której się pojawiły
function energyDays(pts, ndays) {
  const days = []; const d0 = new Date(); d0.setHours(0, 0, 0, 0);
  for (let i = ndays - 1; i >= 0; i--) { const d = new Date(d0); d.setDate(d.getDate() - i); days.push({ t: d.getTime(), kwh: 0, cheap: 0, peak: 0 }); }
  for (let i = 1; i < pts.length; i++) {
    const dv = pts[i][1] - pts[i - 1][1]; if (!(dv > 0 && dv < 200)) continue;
    const t = pts[i][0]; const day = days.filter((x) => x.t <= t).pop(); if (!day) continue;
    day.kwh += dv; if (g12w(new Date(t))) day.cheap += dv; else day.peak += dv;
  }
  return days;
}
function energyToday() {
  const R = index().roles; if (!R.hp_energy) return null;
  const h = S.hist['e8_' + R.hp_energy]; if (!h) { loadHistory('e8_' + R.hp_energy, [R.hp_energy], 24 * 8); return null; }
  const days = energyDays(seriesFrom(h, R.hp_energy).concat(ok(R.hp_energy) ? [[Date.now(), num(R.hp_energy)]] : []), 8);
  const pc = num(R.price_cheap); const pp = num(R.price_peak);
  days.forEach((d) => { d.cost = Number.isFinite(pc) && Number.isFinite(pp) ? d.cheap * pc + d.peak * pp : NaN; });
  return { days, today: days[days.length - 1] };
}
// zużycie gniazdka z jego licznika kWh, koszt wg strefy G12w (ceny z HA)
function plugEnergy(t) {
  if (!t || !t.en) return null;
  const k = 'pe_' + t.en; const h = S.hist[k]; if (!h) { loadHistory(k, [t.en], 24 * 8); return null; }
  const R = index().roles; const pc = num(R.price_cheap); const pp = num(R.price_peak); const priced = Number.isFinite(pc) && Number.isFinite(pp);
  const days = energyDays(seriesFrom(h, t.en).concat(ok(t.en) ? [[Date.now(), num(t.en)]] : []), 8);
  days.forEach((d) => { d.cost = priced ? d.cheap * pc + d.peak * pp : NaN; });
  const wk = days.slice(1);
  return { days, today: days[days.length - 1], week: wk.reduce((a, d) => a + d.kwh, 0), weekCost: priced ? wk.reduce((a, d) => a + d.cost, 0) : NaN, total: ok(t.en) ? num(t.en) : NaN, priced };
}
const whTxt = (kwh) => (!Number.isFinite(kwh) ? '–' : kwh < 1 ? f1(kwh * 1000, 0) + ' Wh' : f1(kwh, kwh < 10 ? 2 : 1) + ' kWh');
const zlTxt = (c) => (!Number.isFinite(c) ? '' : c <= 0 ? '0 gr' : c < 0.005 ? 'poniżej 1 gr' : c < 1 ? Math.round(c * 100) + ' gr' : f1(c, 2) + ' zł');
// odtwarzacz Music Assistant (Apple Music i inne źródła)
// gdzie gra muzyka: ekrany-głośniki („Panel - …”) i odtwarzacz z Ustawień; wybór pamięta każdy ekran osobno
function musOuts() {
  const X = index(); const role = X.roles.music_player;
  // ekrany-głośniki: włączone teraz, ten ekran albo konta z Ustawień HA (spk_users) - także gdy chwilowo wyłączone
  const keep = spkUsers().map((x) => norm('Panel - ' + x.name));
  const pan = Object.keys(S.states).filter((e) => e.startsWith('media_player.') && /^Panel - /.test(fname(e)) && (!X.plat(e) || X.plat(e) === 'music_assistant')
    && (sv(e) !== 'unavailable' || keep.includes(norm(fname(e))) || (spkOn() && fname(e) === spkName()))).sort();
  return pan.concat(role && !pan.includes(role) ? [role] : []);
}
function musOutName(e) { return fname(e).replace(/^Panel - /, ''); }
function music() {
  const outs = musOuts(); const pick = LS.get('musOut', ''); const role = index().roles.music_player;
  const e = outs.includes(pick) ? pick : (spkOn() && outs.find((x) => fname(x) === spkName())) || role || outs[0]; if (!e) return null;
  const s = sv(e); const vol = attr(e, 'volume_level');
  return { e, name: fname(e), s, okk: ok(e), playing: s === 'playing', paused: s === 'paused', title: attr(e, 'media_title') || '', artist: attr(e, 'media_artist') || '', album: attr(e, 'media_album_name') || '',
    pic: attr(e, 'entity_picture') || '', vol: Number.isFinite(vol) ? vol : NaN, muted: !!attr(e, 'is_volume_muted'), shuffle: !!attr(e, 'shuffle') };
}
// okładki z Music Assistant idą przez serwer panelu (http na stronie https byłby zablokowany)
function maImg(u) { if (!u) return ''; return /^http:\/\//.test(u) ? 'api/maimg?u=' + encodeURIComponent(u) : u; }
function lightsOn(list) { return (list || index().lights).filter((e) => sv(e) === 'on'); }
function brightness(e) { if (dom(e) !== 'light') return sv(e) === 'on' ? 100 : 0; const b = attr(e, 'brightness'); if (sv(e) !== 'on') return 0; return Number.isFinite(+b) && b !== null ? Math.max(1, Math.round(b / 2.55)) : 100; }
function lightCaps(e) {
  if (dom(e) !== 'light') return { dim: false, ct: false, color: false };
  const m = attr(e, 'supported_color_modes') || [];
  return { dim: m.some((x) => x !== 'onoff'), ct: m.includes('color_temp'), color: m.some((x) => ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'].includes(x)) };
}
function lightIcon(e) {
  const n = norm(fname(e) + ' ' + e);
  if (/tasm|strip|led/.test(n)) return 'strip';
  if (/lamp|solna|stojac|nocn/.test(n)) return 'lamp';
  if (dom(e) === 'switch' && /gniazd|socket|plug/.test(n)) return 'socket';
  return 'bulb';
}
function lightsByFloor(f) {
  const X = index();
  return X.rooms.filter((r) => r.floor === f.id).flatMap((r) => r.lights);
}
function scenes() {
  const R = index().roles;
  return [['away', 'Wychodzę', 'out', R.scene_away], ['night', 'Dobranoc', 'moon', R.scene_night], ['film', 'Film', 'film', R.scene_film]];
}
function school() {
  const X = index(); const now = new Date(); const today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  const kids = X.kids.map((k) => {
    const a = (st(k.eid) || {}).attributes || {};
    const td = a.today || null; const nx = a.next || null;
    const endT = td && td.end ? new Date(today + 'T' + td.end) : null;
    const done = !td || !td.count || (endT && now > endT);
    const day = done ? nx : td;
    const lessons = cleanLessons((day && day.lessons) || []);
    const dd = day && day.date ? day.date : today;
    let cur = null;
    if (!done) cur = lessons.find((l) => !l.cancelled && l.start && l.end && now >= new Date(dd + 'T' + l.start) && now <= new Date(dd + 'T' + l.end)) || null;
    const nn = a.now_next || null;
    if (!done && !cur && nn && nn.now && nn.now.end) cur = { subject: nn.now.title || 'lekcja', end: nn.now.end };
    const nextL = !done ? lessons.find((l) => !l.cancelled && l.start && new Date(dd + 'T' + l.start) > now) || null : null;
    const exams = (a.exams || []).filter((x) => x.days_left !== undefined && x.days_left <= 7 && x.kind !== 'informacja');
    const changes = (a.changes || []).filter((c) => c.date >= today);
    const pts = a.points && st(a.points) ? num(a.points) : NaN;
    const examsAll = (a.exams || []).filter((x) => x.days_left === undefined || x.days_left >= 0).slice().sort((x, y) => (x.days_left ?? 99) - (y.days_left ?? 99));
    return { eid: k.eid, name: k.name, where: a.where || '', state: sv(k.eid), day, isToday: !done, lessons, cur, nextL, exams, examsAll, week: a.week || [], changes, grades: (a.grades || []).slice(0, 6), gradesNew: a.grades_new || 0, toFix: a.to_fix || [], hw: a.homework_count || 0, homework: a.homework || [], pack: a.pack || [], pts, absent: !!(done ? a.absent_next : a.absent_today) };
  });
  const unread = X.schoolMsg ? num(X.schoolMsg) : NaN;
  // wiadomości z dziennika: czujnik rodziny z listą messages
  const fam = Object.keys(S.states).find((e) => e.startsWith('sensor.') && Array.isArray(attr(e, 'messages')) && Array.isArray(attr(e, 'children'))) || null;
  const messages = fam ? attr(fam, 'messages') || [] : [];
  return { kids, unread, messages };
}
function cleanLessons(list) {
  // ta sama godzina: zostaje lekcja, która się odbędzie (zastępstwo przed odwołaną), duplikaty znikają
  const by = {};
  list.forEach((l) => {
    const k = (l.start || '') + '|' + (l.end || '');
    const cancelled = /odwo/.test(norm(l.kind || ''));
    const x = { ...l, cancelled, sub: /zast/.test(norm(l.kind || '')) };
    const c = by[k];
    if (!c || (c.cancelled && !cancelled) || (!c.sub && x.sub && !cancelled)) by[k] = x;
  });
  return Object.values(by).sort((a, b) => String(a.start).localeCompare(String(b.start)));
}
function camOfEvent(ev) { const X = index(); return (ev && (X.frigCam[ev.camera] || (S.states['camera.' + ev.camera] ? 'camera.' + ev.camera : null))) || 'camera.' + (ev ? ev.camera : ''); }
function calDay(off) {
  const d = new Date(); d.setDate(d.getDate() + off); const t = d.toDateString();
  return (S.cal || []).filter((e) => e.start && new Date(e.start).toDateString() === t);
}
function isNight(d = new Date()) { const h = d.getHours() + d.getMinutes() / 60; return h >= 22 || h < 6.5; }
function darkNow() { return S.dev.theme === 'dark' || (S.dev.theme === 'auto' && isNight()); }
function issues() {
  const X = index(); const out = []; const g = garage(); const h = houseTemp();
  if (!S.connected) out.push({ lv: 'bad', icon: 'wifi', t: 'Brak połączenia z domem' });
  // czujnik nie potwierdził ruchu po sygnale - stan bramy niepewny (automatyzacja „Brama - kontrola czujnika po sygnale”)
  if (sv('input_boolean.brama_stan_niepewny') === 'on') out.push({ lv: 'bad', icon: 'garage', t: 'Brama: nie wiem, czy jest zamknięta - sprawdź ją', act: 'gate' });
  else if (g && g.open) out.push({ lv: 'warn', icon: 'garage', t: 'Brama otwarta' + (g.last ? ' · ' + rel(g.last) : ''), act: 'gate' });
  const vc = (typeof vacuum === 'function') ? vacuum() : null; if (vc && (vc.errText || vc.dock.length)) out.push({ lv: 'warn', icon: 'robot', t: 'Odkurzacz: ' + [vc.errText, ...vc.dock].filter(Boolean).join(', '), act: 'sheet:vac' });
  const op = openings(); if (op.length) out.push({ lv: 'warn', icon: 'door', t: 'Otwarte: ' + op.map((o) => o.name).join(', '), act: 'sheet:open' });
  const p = num(X.roles.hp_pressure); if (Number.isFinite(p) && p > 0 && p < 1) out.push({ lv: 'bad', icon: 'alert', t: 'Niskie ciśnienie: ' + f1(p) + ' bar', act: 'go:climate' });
  const bell = X.bell;
  // przycisk na baterie śpi i odzywa się tylko po naciśnięciu - „niedostępny” to u niego norma, liczy się ostatnia znana bateria
  if (bell && bell.batt && num(bell.batt) < 25) out.push({ lv: 'warn', icon: 'bell', t: 'Dzwonek: bateria ' + f1(num(bell.batt), 0) + '% - wymień CR2032', act: S.me.admin ? 'go:system' : '' });
  if (h.dead && S.me.admin) out.push({ lv: 'info', icon: 'therm', t: h.dead + ' ' + plural(h.dead, 'czujnik temperatury nie odpowiada', 'czujniki temperatury nie odpowiadają', 'czujników temperatury nie odpowiada'), act: 'go:system' });
  return out;
}
