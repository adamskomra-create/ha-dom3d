// ------------------------------------------------------------------ życie panelu: sesja w pulpicie, zdarzenia Frigate na żywo, pilnowanie poleceń
// Sesja ingress, gdy panel siedzi w pulpicie HA (karta Strona internetowa): podtrzymanie co minutę i po zerwaniu połączenia.
let SESS = (location.hash.match(/s=([^&]+)/) || [])[1] || null;
const SLUG_ADDON = qs.get('slug') || '';
if (SESS) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* */ } }
function parentHass() {
  let w = window;
  for (let i = 0; i < 5; i++) {
    try { if (w === w.parent) break; w = w.parent; const ha = w.document.querySelector('home-assistant'); if (ha && ha.hass && ha.hass.connection) return ha.hass; } catch (e) { break; }
  }
  return null;
}
let sessBusy = false;
async function keepSession() {
  if (sessBusy || API.demo) return;
  const h = parentHass(); if (!h) return;
  sessBusy = true;
  const sv2 = (endpoint, data) => h.callWS({ type: 'supervisor/api', endpoint, method: 'post', ...(data ? { data } : {}) });
  // nowe HA: polecenia ingress dla każdego konta (też tabletu bez uprawnień administratora), starsze: supervisor/api
  const slug = SLUG_ADDON || S.slug;
  const validate = () => h.callWS({ type: 'supervisor/ingress/validate_session', session: SESS }).catch(() => sv2('/ingress/validate_session', { session: SESS }));
  const create = () => (slug ? h.callWS({ type: 'supervisor/ingress/session', slug }) : Promise.reject(new Error('slug'))).catch(() => sv2('/ingress/session'));
  try {
    if (SESS) { try { await validate(); sessBusy = false; return; } catch (e) { /* wygasła - nowa niżej */ } }
    const r = await create();
    if (r && r.session) { SESS = r.session; document.cookie = 'ingress_session=' + SESS + ';path=/api/hassio_ingress/;SameSite=Strict' + (location.protocol === 'https:' ? ';Secure' : ''); }
  } catch (e) { /* spróbuje za minutę */ }
  sessBusy = false;
}
setInterval(keepSession, 60000);

// Zdarzenie z Frigate (serwer wysyła nowe co kilka sekund): lista, czerwona ramka kafelka, alert z bramy
function onFrigateEvent(ev, isNew) {
  if (!ev || !ev.id) return;
  const list = (S.events || []).filter((e) => e.id !== ev.id);
  list.unshift(ev); list.sort((a, b) => (b.start || 0) - (a.start || 0));
  S.events = list.slice(0, 120);
  const cam = camOfEvent(ev);
  const fresh = Date.now() / 1000 - (ev.start || 0) < 90;
  if (fresh && !ev.end) S.det[cam] = { t: Date.now(), label: ev.label };
  if (isNew && fresh && S.dev.gate && (ev.label === 'person' || ev.label === 'car') && cam === gateCam() && Date.now() - (lastAlert[cam] || 0) > 90000) {
    lastAlert[cam] = Date.now();
    Viewer.open(cam, { alert: OBJ[ev.label] || ev.label });
  }
  if (Viewer.el && Viewer.eid === cam) Viewer.renderEvents();
  dirty = true;
}

// Polecenie wysłane, ale urządzenie nie zmieniło stanu: po chwili wracamy do prawdy i mówimy o tym
const sameState = (a, b) => a && b && a.state === b.state && ['brightness', 'color_temp_kelvin', 'temperature'].every((k) => (a.attributes || {})[k] === (b.attributes || {})[k]);
setInterval(() => {
  const now = Date.now();
  Object.entries(S.opt).forEach(([e, o]) => {
    const limit = dom(e) === 'cover' ? 40000 : 8000;
    if (now - o.t < limit) return;
    delete S.opt[e];
    const cur = S.states[e];
    if (!cur || sameState(cur, o.prev)) return;
    if (S.drag && S.drag.el && S.drag.el.dataset && S.drag.el.dataset.e === e) return;
    S.states[e] = o.prev; schedule();
    toast(fname(e) + ' nie odpowiada', { icon: 'alert', ms: 5000 });
  });
}, 2000);

// Kalendarz i zdarzenia odświeżane w tle
setInterval(() => { loadCalendar(); loadForecast(); if (S.view === 'cams' || S.view === 'home') loadEvents(); }, 60000);

// Odtwarzacze (telewizor)
const MP = { PAUSE: 1, VOL_SET: 4, MUTE: 8, ON: 128, OFF: 256, VOL_STEP: 1024, PLAY: 16384 };
function mpHas(e, f) { return ((attr(e, 'supported_features') || 0) & f) === f; }
Object.assign(ACT, {
  mp: (a) => {
    const i = a.indexOf(':'); const what = a.slice(0, i); const e = a.slice(i + 1); buzz();
    const svc = { power: sv(e) === 'off' || sv(e) === 'standby' ? 'turn_on' : 'turn_off', play: 'media_play_pause', up: 'volume_up', down: 'volume_down', mute: 'volume_mute' }[what];
    if (!svc) return;
    const data = { entity_id: e }; if (what === 'mute') data.is_volume_muted = !attr(e, 'is_volume_muted');
    if (what === 'power') optimistic(e, svc === 'turn_on' ? 'on' : 'off');
    if (what === 'play') optimistic(e, sv(e) === 'playing' ? 'paused' : 'playing');
    schedule(); call('media_player', svc, data);
  },
  cwu: (e) => { call('script', 'turn_on', { entity_id: e }).then((r) => { if (r.success) toast('Grzeję ciepłą wodę', { icon: 'drop' }); }); buzz(15); },
  flag: (e) => { const on = sv(e) === 'on'; const prev = optimistic(e, on ? 'off' : 'on'); schedule(); call('input_boolean', on ? 'turn_off' : 'turn_on', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } }); },
  sidebar: () => { S.dev.sideOff = !S.dev.sideOff; LS.set('sideoff' + (PIN.style ? '.' + PIN.style + (PIN.tv ? '.' + PIN.tv : '') : ''), S.dev.sideOff ? '1' : '0'); schedule(); },
  side: (v) => { S.dev.side = v === 'house' ? 'house' : 'info'; LS.set('side', S.dev.side); schedule(); },
  style: (v) => { const was = S.dev.style; S.dev.style = v; if (!PIN.style) LS.set('style', v); schedule(); if (v === 'crt' && was !== 'crt') setTimeout(() => SFX.play('power'), 60); },
});
