/* Dom - panel domu dla Home Assistant. Zbudowane z src/*.js - nie edytuj ręcznie. */
(() => {
'use strict';

// ==== src/00-core.js
/* Dom 0.2 - panel domu dla Home Assistant. Styl: Tesla x Apple. Jasny w dzień, ciemny nocą. */

const $root = document.getElementById('root');
const $sheet = document.getElementById('sheet');
const qs = new URLSearchParams(location.search);
// pulpit może mieć styl i telewizor na stałe (Dom Studio, Dom Esper): wtedy nie nadpisują ustawień tego urządzenia
const PIN = {
  style: ['classic', 'studio', 'crt', 'soft'].includes(qs.get('style')) ? qs.get('style') : '',
  tv: ['wall', 'esper'].includes(qs.get('tv')) ? qs.get('tv') : '',
};
const LS = {
  get(k, d) { try { const v = localStorage.getItem('dom2.' + k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('dom2.' + k, v); } catch (e) { /* tryb prywatny */ } },
};
const TOUCH = matchMedia('(pointer:coarse)').matches;
const BIG = Math.min(screen.width, screen.height) >= 600;
const KIOSK_DEFAULT = qs.get('kiosk') === '1' || (TOUCH && BIG);

const S = {
  states: {}, reg: { areas: [], floors: [], entities: [], devices: [] }, settings: { map: {} },
  me: { admin: false, name: '' }, hello: false, ha: false, connected: false, loaded: false,
  view: qs.get('view') || LS.get('view', 'home'), lightFloor: LS.get('lfloor', 'all'), schoolTab: LS.get('schoolTab', 'plan'), schoolDay: 'auto', sheet: null,
  dev: {
    theme: LS.get('theme', 'auto'),
    style: PIN.style || LS.get('style', 'classic'),
    fish: Math.min(2, Math.max(0, +LS.get('fish', '1') || 0)),
    tv: PIN.tv || LS.get('tv', 'wall'),
    side: LS.get('side', 'info'),
    sfx: LS.get('sfx', '1') === '1',
    haFull: LS.get('hafull', ''),
    sideOff: LS.get('sideoff' + (PIN.style ? '.' + PIN.style + (PIN.tv ? '.' + PIN.tv : '') : ''), '0') === '1',
    kiosk: LS.get('kiosk', KIOSK_DEFAULT ? '1' : '0') === '1',
    saver: LS.get('saver', KIOSK_DEFAULT ? '1' : '0') === '1',
    saverMin: +LS.get('saverMin', '2'),
    gate: LS.get('gate', KIOSK_DEFAULT ? '1' : '0') === '1',
    dim: LS.get('dim', KIOSK_DEFAULT ? '1' : '0') === '1',
    savInv: LS.get('savInv', '1') === '1',
    savDark: LS.get('savDark', '1') === '1',
    bellPop: LS.get('bellPop', '1') === '1',
    spk: LS.get('spk', ''),
  },
  cal: [], calAt: 0, hist: {}, histAt: {}, events: [], eventsAt: 0, shots: [], shotsAt: 0,
  drag: null, held: 0, pending: {}, msgId: 1, saver: false, lastInput: Date.now(), opt: {}, det: {},
};
const VIEWS = [
  ['home', 'Dom', 'home'], ['cams', 'Kamery', 'cam'], ['fika', 'Fika', 'paw'], ['media', 'Media', 'film'], ['lights', 'Światła', 'bulb'], ['climate', 'Klimat', 'therm'], ['heat', 'Ogrzewanie', 'flame', true],
  ['energy', 'Energia', 'bolt'], ['school', 'Szkoła', 'school'], ['system', 'System', 'pulse', true], ['settings', 'Ustawienia', 'gear'],
];
const DAYS = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const DAYS3 = ['nd', 'pon', 'wt', 'śr', 'czw', 'pt', 'sob'];
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const WX_IC = { 'clear-night': 'moon', cloudy: 'cloud', fog: 'fog', hail: 'snow', lightning: 'storm', 'lightning-rainy': 'storm', partlycloudy: 'partly',
  pouring: 'rain', rainy: 'rain', snowy: 'snow', 'snowy-rainy': 'snow', sunny: 'sun', windy: 'wind', 'windy-variant': 'wind', exceptional: 'info' };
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
const f1 = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d).replace('.', ',').replace('-', '−') : '–');
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const dom = (e) => (e || '').split('.')[0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isOn = (e) => ['on', 'open', 'opening', 'home', 'playing', 'heat'].includes(sv(e));
function plural(n, one, few, many) {
  const a = Math.abs(n); if (a === 1) return one;
  const d = a % 10; const t = a % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}
function rel(ts) {
  if (!ts) return '';
  const d = new Date(ts); const s = (Date.now() - d) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 45) return 'przed chwilą';
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min temu';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (d >= today) return 'dziś ' + hhmm(d);
  const y = new Date(today); y.setDate(y.getDate() - 1);
  if (d >= y) return 'wczoraj ' + hhmm(d);
  return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ' ' + hhmm(d);
}
function dur(min) { if (!Number.isFinite(min)) return ''; const h = Math.floor(min / 60); const m = Math.round(min % 60); return h ? h + ':' + pad(m) + ' h' : m + ' min'; }
function shortName(e, area) {
  let n = fname(e);
  if (area) { const a = norm(area); const nn = norm(n); if (nn.startsWith(a) && n.length > area.length + 2) n = n.slice(area.length).replace(/^[\s\-–:]+/, ''); }
  n = n.replace(/\s+(light|swiatlo)$/i, '');
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : fname(e);
}
const buzz = (ms = 8) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* bez wibracji */ } };

// ------------------------------------------------------------------ ikony (linie 1.7 px, styl SF Symbols)
const I = {
  home: '<path d="M3.5 10.2 12 3.5l8.5 6.7"/><path d="M5.5 8.8V20.5h13V8.8"/><path d="M10 20.5v-5.5h4v5.5"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sidebar: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M9 4.5v15"/>',
  cam: '<rect x="2.5" y="6.5" width="14" height="11" rx="2.5"/><path d="m16.5 10.5 5-3v9l-5-3"/>',
  photo: '<path d="M4 8h3l1.6-2.4h6.8L17 8h3a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9.5A1.5 1.5 0 0 1 4 8Z"/><circle cx="12" cy="13.5" r="3.6"/>',
  bulb: '<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3Z"/>',
  therm: '<path d="M14 14.6V5a2 2 0 1 0-4 0v9.6a4 4 0 1 0 4 0Z"/><path d="M12 9v7"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12l1-8Z"/>',
  paw: '<ellipse cx="6" cy="10.5" rx="1.9" ry="2.4"/><ellipse cx="9.6" cy="6.3" rx="1.9" ry="2.5"/><ellipse cx="14.4" cy="6.3" rx="1.9" ry="2.5"/><ellipse cx="18" cy="10.5" rx="1.9" ry="2.4"/><path d="M12 12.2c-2.6 0-5.2 3.4-5.2 5.6 0 1.7 1.4 2.6 3 2.2.8-.2 1.4-.5 2.2-.5s1.4.3 2.2.5c1.6.4 3-.5 3-2.2 0-2.2-2.6-5.6-5.2-5.6Z"/>',
  school: '<path d="M2.5 9 12 4.5 21.5 9 12 13.5 2.5 9Z"/><path d="M6.5 11v5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3v-5"/><path d="M21.5 9v5"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2.1 1.2M17.7 15.3l2.1 1.2M4.2 16.5l2.1-1.2M17.7 8.7l2.1-1.2"/><circle cx="12" cy="12" r="7"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>', right: '<path d="m9.5 6 6 6-6 6"/>', up: '<path d="m6 14.5 6-6 6 6"/>', down: '<path d="m6 9.5 6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  garage: '<path d="M3 20.5V9.5L12 4l9 5.5v11"/><path d="M6.5 20.5v-8h11v8"/><path d="M6.5 15h11M6.5 17.8h11"/>',
  wash: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6.5h2"/><path d="M9.5 13.6c1.3-.9 3.7.9 5 0"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9.5 5 2.5-5 2.5v-5Z"/>',
  out: '<path d="M14 3.5H6.5v17H14"/><path d="M10 12h11"/><path d="m18 9 3 3-3 3"/>',
  flame: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.4 2.6-5 3.4-8.4C11.6 8.3 13 10.4 13 12c.9-.6 1.6-1.9 1.6-3.4C16.6 10.2 18 12.6 18 15.4 18 18.6 15.6 21 12 21Z"/>',
  drop: '<path d="M12 3.5s-6 6.4-6 10.5a6 6 0 0 0 12 0c0-4.1-6-10.5-6-10.5Z"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="m9 21 2.2-6.5L14 17v4"/><path d="m7 11.5 3-3.5 3.5.8 2 3.2 2.5.8"/><path d="m11.2 14.5 1-5"/>',
  shutter: '<circle cx="12" cy="12" r="9"/>',
  share: '<path d="M12 3.5v12"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5.5 12v7.5h13V12"/>',
  trash: '<path d="M4 6.5h16"/><path d="M9.5 6.5V4h5v2.5"/><path d="M6 6.5l1 14h10l1-14"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  shrink: '<path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"/>',
  images: '<rect x="3" y="5" width="15" height="13" rx="2"/><path d="M6 21h13a2 2 0 0 0 2-2V8"/><path d="m3.5 15 4-4 3.5 3.5 2-2L17.5 17"/>',
  play: '<path d="M7 4.5v15l12.5-7.5L7 4.5Z"/>', pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="2.6"/>', live: '<circle cx="12" cy="12" r="3.5"/><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4"/>',
  speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  door: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21"/><path d="M3.5 21h17"/><circle cx="14.5" cy="12.5" r=".9"/>',
  game: '<path d="M7 8.5h10a4.5 4.5 0 0 1 4.3 5.8l-1 3.3a2.2 2.2 0 0 1-3.8.8L14.8 16H9.2l-1.7 2.4a2.2 2.2 0 0 1-3.8-.8l-1-3.3A4.5 4.5 0 0 1 7 8.5Z"/><path d="M7.5 11.5v3M6 13h3M15.5 12.2v.1M17.5 13.8v.1"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  clip: '<path d="m20 11.5-8.3 8.3a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  next: '<path d="M6 6.5v11l8.5-5.5z"/><path d="M18 6v12"/>',
  prev: '<path d="M18 6.5v11L9.5 12z"/><path d="M6 6v12"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  shuffle: '<path d="M16 4h4v4"/><path d="M4 18h3.5a4 4 0 0 0 3.2-1.6l4.6-6.8A4 4 0 0 1 18.5 8H20"/><path d="M16 20h4v-4"/><path d="M4 6h3.5a4 4 0 0 1 3.2 1.6l.8 1.2"/><path d="m14.3 15.2.9 1.2a4 4 0 0 0 3.3 1.6H20"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4"/><path d="M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
  tree: '<path d="M12 3 6.5 10h3L5 15.5h4.2L5.5 20h13l-3.7-4.5H19L14.5 10h3z"/><path d="M12 20v1.5"/>',
  bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15L6 16.5Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', alert: '<path d="M12 3.5 2.5 20h19L12 3.5Z"/><path d="M12 10v4.5"/><path d="M12 17.3v.2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.8v.2"/>',
  person: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  lamp: '<path d="M8 3.5h8l3 8H5l3-8Z"/><path d="M12 11.5v8"/><path d="M8.5 20.5h7"/>',
  strip: '<rect x="2.5" y="9.5" width="19" height="5" rx="2.5"/><path d="M6.5 12h.1M10 12h.1M13.5 12h.1M17 12h.1"/>',
  socket: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9.5 9.5v2M14.5 9.5v2M9.5 15h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  fan: '<circle cx="12" cy="12" r="1.8"/><path d="M12 10.2c0-4 1-6.7 3.4-6.7 2 0 2.3 2.7.3 4.3L12 10.2ZM13.6 12.9c3.5 2 5.2 4.3 4 6.3-1 1.7-3.4.6-3.8-1.9l-.2-4.4ZM10.4 12.9c-3.5 2-6.4 2.4-7.6.4-1-1.8 1.3-3.3 3.6-2.3l4 1.9Z"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 8v5M8 10.5h5"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.6 16a5 5 0 0 1 6.8 0"/><path d="M12 19.5v.1"/>',
  battery: '<rect x="2.5" y="7.5" width="17" height="9" rx="2"/><path d="M21.5 10.5v3"/><path d="M5.5 10.5v3"/>',
  update: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  robot: '<rect x="4.5" y="7.5" width="15" height="11" rx="3"/><path d="M12 4v3.5M9 12.5v.1M15 12.5v.1M9.5 15.5h5"/>',
  dots: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  car: '<path d="M4.5 16.5v-4l2-5h11l2 5v4"/><path d="M3.5 16.5h17v2.5h-17z"/><path d="M7 13h.1M17 13h.1"/>',
  sparkle: '<path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2L12 3.5Z"/>',
  partly: '<path d="M8 2.5v1.5M3.2 4.7l1 1M1.5 9.5H3M12.8 4.7l-1 1"/><path d="M5.3 11.3a3.5 3.5 0 0 1 6.2-3.1"/><path d="M9 19.5a3.5 3.5 0 1 1 .9-6.9 4.5 4.5 0 0 1 8.6 1.4 2.8 2.8 0 0 1-.5 5.5Z"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h6"/>',
  rain: '<path d="M7 15.5a4.5 4.5 0 1 1 1.3-8.8A5.5 5.5 0 0 1 18.8 9 3.3 3.3 0 0 1 18 15.5Z"/><path d="M9 18.5 8 21M13 18.5l-1 2.5M17 18.5l-1 2.5"/>',
  snow: '<path d="M7 14.5a4.5 4.5 0 1 1 1.3-8.8A5.5 5.5 0 0 1 18.8 8 3.3 3.3 0 0 1 18 14.5Z"/><path d="M8.5 18h.01M12 20h.01M15.5 18h.01M10 21.5h.01M14 21.5h.01"/>',
  fog: '<path d="M7 12a4.5 4.5 0 1 1 1.3-8.8A5.5 5.5 0 0 1 18.8 5.5 3.3 3.3 0 0 1 18 12"/><path d="M4 15.5h16M6 19h12"/>',
  storm: '<path d="M7 14.5a4.5 4.5 0 1 1 1.3-8.8A5.5 5.5 0 0 1 18.8 8 3.3 3.3 0 0 1 18 14.5"/><path d="m12.5 12-2.5 4.5h4l-2.5 4.5"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 17.6 9a4.5 4.5 0 0 1 .4 9.5H7Z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
};
const ic = (n, s = 22, cls = '') => `<svg class="ic ${cls}" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${I[n] || ''}</svg>`;

// ------------------------------------------------------------------ dostęp do danych (prawdziwy dom albo pokaz)
const CAMCAPS = {};
const REAL = {
  connect(onMsg) {
    let ws; let timer;
    const open = () => {
      const u = new URL('api/ws', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      try { ws = new WebSocket(u.href); } catch (e) { timer = setTimeout(open, 3000); return; }
      ws.onopen = () => onMsg({ type: '_open' });
      ws.onclose = () => { onMsg({ type: '_close' }); clearTimeout(timer); timer = setTimeout(open, 3000); };
      ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } onMsg(m); };
    };
    open();
    REAL.send = (m) => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; };
  },
  async json(path, opt) { const r = await fetch(path, opt); if (!r.ok) throw new Error(await r.text()); return r.json(); },
  async camFrame(eid, w) {
    const r = await fetch('api/camera/' + encodeURIComponent(eid) + '?w=' + (w || 640) + '&t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('kamera ' + r.status);
    return URL.createObjectURL(await r.blob());
  },
  live(eid, onState) {
    // 1) MJPEG prosto z HA (token kamery z jej stanu) - obraz od razu i bez opóźnienia;
    // 2) HLS tam, gdzie przeglądarka umie natywnie; 3) klatki co sekundę przez serwer dodatku
    const wrap = document.createElement('div'); wrap.className = 'live-el';
    let stopped = false; let tm = 0; let el = null; let tries = 0; let hd = false;
    const still = () => {
      if (hd) return;
      const img = document.createElement('img'); img.alt = ''; img.draggable = false; wrap.replaceChildren(img); el = img;
      const tick = async () => { if (stopped || hd) return; try { const u = await REAL.camFrame(eid, 1920); const old = img.src; img.src = u; if (old.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 2000); onState('still'); } catch (e) { onState('error'); } if (!hd) tm = setTimeout(tick, 1000); };
      tick();
    };
    const hls = () => {
      if (hd) return;
      const v = document.createElement('video');
      if (!v.canPlayType('application/vnd.apple.mpegurl')) { still(); return; }
      REAL.json('api/hls/' + encodeURIComponent(eid)).then((r) => {
        if (stopped) return; if (!r || !r.url) { still(); return; }
        v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.src = r.url;
        v.onplaying = () => onState('live'); v.onerror = () => { if (!stopped) still(); };
        wrap.replaceChildren(v); el = v; v.play().catch(() => {});
        tm = setTimeout(() => { if (v.readyState < 2 && !stopped) still(); }, 12000);
      }).catch(() => still());
    };
    const mjpeg = () => {
      if (hd) return;
      const tok = attr(eid, 'access_token');
      if (!tok) { hls(); return; }
      const img = document.createElement('img'); img.alt = ''; img.draggable = false; let got = false;
      img.onload = () => { got = true; onState('live'); };
      img.onerror = () => { if (stopped) return; clearTimeout(tm); if (++tries < 2) setTimeout(mjpeg, 800); else hls(); };
      img.src = '/api/camera_proxy_stream/' + encodeURIComponent(eid) + '?token=' + encodeURIComponent(tok) + '&t=' + Date.now();
      wrap.replaceChildren(img); el = img;
      clearTimeout(tm); tm = setTimeout(() => { if (!got && !stopped) { img.src = ''; hls(); } }, 7000);
    };
    // 4) WebRTC z pełną rozdzielczością (główny strumień kamery przez HA i go2rtc). MJPEG pokazuje obraz od razu,
    //    a gdy WebRTC zacznie grać, podmieniamy obraz na ostry. Jeśli WebRTC nie ruszy w 12 s, zostaje MJPEG.
    let pc = null; let unsub = null;
    const webrtc = async () => {
      const h = parentHass(); if (!h || !h.connection) return;
      let caps; try { caps = CAMCAPS[eid] || (CAMCAPS[eid] = await h.callWS({ type: 'camera/capabilities', entity_id: eid })); } catch (e) { return; }
      if (stopped || !caps || !(caps.frontend_stream_types || []).includes('web_rtc')) return;
      let conf = {}; try { const c = await h.callWS({ type: 'camera/webrtc/get_client_config', entity_id: eid }); conf = (c && c.configuration) || {}; } catch (e) { /* bez STUN */ }
      if (stopped) return;
      pc = new RTCPeerConnection(conf);
      pc.addTransceiver('video', { direction: 'recvonly' }); pc.addTransceiver('audio', { direction: 'recvonly' });
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.disablePictureInPicture = true;
      const stream = new MediaStream(); v.srcObject = stream;
      pc.ontrack = (ev) => { stream.addTrack(ev.track); v.play().catch(() => {}); };
      let sid = null; const pend = [];
      const sendCand = (c) => h.callWS({ type: 'camera/webrtc/candidate', entity_id: eid, session_id: sid, candidate: c }).catch(() => {});
      pc.onicecandidate = (ev) => { if (!ev.candidate) return; const c = ev.candidate.toJSON(); if (sid) sendCand(c); else pend.push(c); };
      const fail = () => { if (pc) { try { pc.close(); } catch (e) { /* */ } pc = null; } if (unsub) { unsub(); unsub = null; } };
      v.addEventListener('playing', () => {
        if (stopped || !v.videoWidth) return;
        // wyłączamy MJPEG bez jego obsługi błędu (inaczej uznałby zerwanie za awarię i wrócił na ekran)
        hd = true; clearTimeout(tm); const old = el; wrap.replaceChildren(v); el = v;
        if (old && old.tagName === 'IMG') { old.onload = null; old.onerror = null; old.src = ''; }
        if (old && old.tagName === 'VIDEO') { old.onerror = null; old.pause(); old.removeAttribute('src'); old.load(); }
        onState('live', 'hd');
      });
      setTimeout(() => { if (!stopped && el !== v) fail(); }, 12000);
      const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
      if (stopped) { fail(); return; }
      try {
        unsub = await h.connection.subscribeMessage((m) => {
          if (!pc) return;
          if (m.type === 'session') { sid = m.session_id; pend.splice(0).forEach(sendCand); }
          else if (m.type === 'answer') pc.setRemoteDescription({ type: 'answer', sdp: m.answer }).catch(fail);
          else if (m.type === 'candidate' && m.candidate) pc.addIceCandidate(m.candidate).catch(() => {});
          else if (m.type === 'error') fail();
        }, { type: 'camera/webrtc/offer', entity_id: eid, offer: offer.sdp });
        if (stopped) fail();
      } catch (e) { fail(); }
    };
    if (location.pathname.indexOf('/api/hassio_ingress/') === 0) { mjpeg(); if (window.RTCPeerConnection) webrtc().catch(() => {}); } else still();
    const vid = () => (el && el.tagName === 'VIDEO' ? el : null);
    return {
      el: wrap, media: () => el,
      // dźwięk z mikrofonu kamery: tylko obraz WebRTC niesie ścieżkę audio; start zawsze wyciszony
      audio() { const v = vid(); return !!(v && v.srcObject && v.srcObject.getAudioTracks().length); },
      muted() { const v = vid(); return !v || v.muted; },
      setMuted(m) { const v = vid(); if (!v) return false; v.muted = !!m; if (!m) { v.volume = 1; v.play().catch(() => {}); } return true; },
      stop() {
        stopped = true; clearTimeout(tm);
        if (pc) { try { pc.close(); } catch (e) { /* */ } pc = null; } if (unsub) { unsub(); unsub = null; }
        if (el && el.tagName === 'IMG') el.src = '';
        if (el && el.tagName === 'VIDEO') { el.pause(); if (el.srcObject) { el.srcObject.getTracks().forEach((t) => t.stop()); el.srcObject = null; } el.removeAttribute('src'); el.load(); }
      },
    };
  },
  snapshot(eid, crop, blob) {
    // z klatką z odtwarzacza (pełna rozdzielczość) albo serwer pobiera obraz z HA
    if (blob) return REAL.json('api/snapshot/' + encodeURIComponent(eid) + (crop ? '?crop=' + [crop.x, crop.y, crop.w, crop.h].map((n) => n.toFixed(5)).join(',') : ''), { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });
    return REAL.json('api/snapshot/' + encodeURIComponent(eid), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(crop ? { crop } : {}) });
  },
  shots() { return REAL.json('api/shots'); },
  shotUrl(f) { return 'api/shots/' + f.split('/').map(encodeURIComponent).join('/'); },
  delShot(f) { return REAL.json(REAL.shotUrl(f), { method: 'DELETE' }); },
  events(cam, limit) { return REAL.json('api/events?limit=' + (limit || 30) + (cam ? '&camera=' + encodeURIComponent(cam) : '')); },
  // miniatury, klatki i klipy zdarzeń prosto z integracji Frigate w HA (adresy powiadomień, bez logowania)
  frig(ev) { const inst = attr(camOfEvent(ev), 'client_id'); const base = location.pathname.indexOf('/api/hassio_ingress/') === 0 ? '/api/frigate/' : 'api/events-proxy/'; return base + (inst && inst !== 'frigate' ? encodeURIComponent(inst) + '/' : '') + 'notifications/' + encodeURIComponent(ev.id); },
  pet(after, before) { return REAL.json('api/pet?after=' + Math.floor(after) + '&before=' + Math.floor(before)); },
  petPtz() { return REAL.json('api/pet/ptz'); },
  eventThumb(ev) { return location.pathname.indexOf('/api/hassio_ingress/') === 0 ? REAL.frig(ev) + '/thumbnail.jpg' : 'api/events/' + encodeURIComponent(ev.id) + '/thumbnail.jpg'; },
  eventSnap(ev) { return location.pathname.indexOf('/api/hassio_ingress/') === 0 ? REAL.frig(ev) + '/snapshot.jpg' : 'api/events/' + encodeURIComponent(ev.id) + '/snapshot.jpg'; },
  eventClip(ev) { if (!ev.has_clip) return null; return location.pathname.indexOf('/api/hassio_ingress/') === 0 ? REAL.frig(ev) + '/' + encodeURIComponent(ev.camera) + '/clip.mp4' : 'api/events/' + encodeURIComponent(ev.id) + '/clip.mp4?camera=' + encodeURIComponent(ev.camera); },
  history(ents, hours) { return REAL.json('api/history?hours=' + hours + '&entities=' + encodeURIComponent(ents.join(','))); },
  forecast(eid) { return REAL.json('api/forecast?entity=' + encodeURIComponent(eid)); },
  calendar(a, b) { return REAL.json('api/calendar?start=' + encodeURIComponent(a.toISOString()) + '&end=' + encodeURIComponent(b.toISOString())); },
  saveSettings(data) { return REAL.json('api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); },
};
const API = window.DOM_DEMO || REAL;

// ------------------------------------------------------------------ połączenie i usługi
function onMsg(m) {
  switch (m.type) {
    case '_open': S.connected = true; schedule(); break;
    case '_close': S.connected = false; keepSession(); schedule(); break;
    case 'hello': S.me = m.me || S.me; S.hello = true; S.slug = m.slug || S.slug; setTimeout(() => HAK.apply(), 50); S.ha = !!m.ha; S.version = m.version; if (!S.me.admin && adminOnly(S.view)) S.view = 'home'; setTimeout(spkStart, 800); schedule(); break;
    case 'show': Show.run(m); break;
    case 'settings': S.settings = m.settings || { map: {} }; if (!S.settings.map) S.settings.map = {}; invalidate(); if (S.hello) setTimeout(spkStart, 300); break;
    case 'states': S.states = {}; (m.states || []).forEach((s) => { S.states[s.entity_id] = s; }); S.ha = true; S.loaded = true; invalidate(); loadCalendar(); loadForecast(); onStatesLoaded(); break;
    case 'state': {
      const prev = S.states[m.entity_id];
      if (m.state) S.states[m.entity_id] = m.state; else delete S.states[m.entity_id];
      if (!prev !== !m.state) IDX = null;
      delete S.opt[m.entity_id];
      onStateChange(m.entity_id, prev, m.state);
      dirty = true; break;
    }
    case 'registry': S.reg = { areas: m.areas || [], floors: m.floors || [], entities: m.entities || [], devices: m.devices || [] }; invalidate(); break;
    case 'fevent': onFrigateEvent(m.event, m.new); break;
    case 'result': { const p = S.pending[m.id]; delete S.pending[m.id]; if (p) p(m); break; }
    default: break;
  }
}
function call(domain, service, data, quiet) {
  return new Promise((res) => {
    const id = S.msgId++;
    const sent = API.send({ type: 'call', id, domain, service, data });
    if (!sent) { toast('Brak połączenia z domem'); res({ success: false }); return; }
    S.pending[id] = (m) => { if (!m.success && !quiet) toast(errTxt(m.error && m.error.message), { icon: 'alert' }); res(m); };
  });
}
// angielskie błędy integracji po polsku - zwłaszcza zgubione polecenia Zigbee
function errTxt(msg) {
  const t = String(msg || '');
  if (!t) return 'Nie udało się';
  if (/MAC_NO_ACK|Failed to send request|DELIVERY_FAILED|NWK_|timed? ?out/i.test(t)) return 'Urządzenie nie odpowiedziało (słaby zasięg) - spróbuj jeszcze raz';
  if (/unavailable|not available/i.test(t)) return 'Urządzenie jest niedostępne';
  return t;
}
function callR(domain, service, data) {
  return new Promise((res) => {
    const id = S.msgId++;
    const sent = API.send({ type: 'call', id, domain, service, data, ret: true });
    if (!sent) { res(null); return; }
    S.pending[id] = (m) => res(m.success ? (m.response || {}) : null);
  });
}
async function loadForecast(force) {
  const e = index().roles.weather; if (!e || !API.forecast) return;
  if (!force && Date.now() - (S.fcAt || 0) < 20 * 60 * 1000) return;
  S.fcAt = Date.now();
  try { S.fc = await API.forecast(e); schedule(); } catch (err) { /* bez prognozy */ }
}
async function loadCalendar(force) {
  if (!force && Date.now() - S.calAt < 10 * 60 * 1000) return;
  S.calAt = Date.now();
  const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(a); b.setDate(b.getDate() + 7);
  try { S.cal = await API.calendar(a, b); schedule(); } catch (e) { /* bez kalendarza */ }
}
async function loadHistory(key, ents, hours) {
  if (!ents.length) return null;
  if (S.hist[key] && Date.now() - (S.histAt[key] || 0) < 10 * 60 * 1000) return S.hist[key];
  if (S.histAt[key] && Date.now() - S.histAt[key] < 15000) return S.hist[key] || null;
  S.histAt[key] = Date.now();
  try { S.hist[key] = await API.history(ents, hours); schedule(); } catch (e) { /* bez historii */ }
  return S.hist[key] || null;
}
async function loadEvents(force) {
  if (!force && Date.now() - S.eventsAt < 30000) return;
  S.eventsAt = Date.now();
  try { S.events = await API.events(null, 60); schedule(); } catch (e) { S.events = S.events || []; }
}
async function loadShots(force) {
  if (!force && Date.now() - S.shotsAt < 30000) return;
  S.shotsAt = Date.now();
  try { S.shots = await API.shots(); schedule(); } catch (e) { S.shots = S.shots || []; }
}

// ------------------------------------------------------------------ toasty z cofnięciem
let toastT = 0; let toastUndo = null;
function toast(msg, opt = {}) {
  const t = document.getElementById('toast');
  toastUndo = opt.undo || null;
  t.innerHTML = `${opt.icon ? ic(opt.icon, 18) : ''}<span>${esc(msg)}</span>${opt.undo ? '<button data-act="undo">Cofnij</button>' : ''}${opt.action ? `<button data-act="toastAct">${esc(opt.action[0])}</button>` : ''}`;
  t.toastAction = opt.action ? opt.action[1] : null;
  t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('show'); toastUndo = null; }, opt.ms || (opt.undo || opt.action ? 6000 : 2600));
}
function hideToast() { document.getElementById('toast').classList.remove('show'); clearTimeout(toastT); }

// ------------------------------------------------------------------ łatanie DOM (bez migania kamer i bez gubienia fokusu)
function syncAttrs(a, b, keep) {
  for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name) && !(keep && (at.name === 'src' || at.name === 'style'))) a.removeAttribute(at.name);
  for (const at of Array.from(b.attributes)) { if (keep && (at.name === 'src' || at.name === 'style')) continue; if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); }
}
function morph(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.getAttribute('data-key') !== b.getAttribute('data-key')) { a.replaceWith(b); return; }
  if (a.hasAttribute('data-keep')) { syncAttrs(a, b, true); return; }
  if (a.hasAttribute('data-live') && S.drag && !S.bypass && a.contains(S.drag.el)) return;
  syncAttrs(a, b, false);
  if (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') { if (a !== document.activeElement && a.value !== b.value) a.value = b.value; a.checked = b.checked; }
  if (a.tagName === 'SELECT' && a === document.activeElement) return;
  const ac = Array.from(a.childNodes); const bc = Array.from(b.childNodes);
  for (let i = 0; i < bc.length; i++) { if (i < ac.length) morph(ac[i], bc[i]); else a.appendChild(bc[i]); }
  for (let i = bc.length; i < ac.length; i++) ac[i].remove();
  if (a.tagName === 'SELECT') { const sel = b.querySelector('option[selected]'); a.value = sel ? sel.value : (a.options[0] ? a.options[0].value : ''); }
}
const TPL = document.createElement('template');
function patch(el, html) {
  TPL.innerHTML = html;
  const nb = TPL.content;
  const ac = Array.from(el.childNodes); const bc = Array.from(nb.childNodes);
  for (let i = 0; i < bc.length; i++) { if (i < ac.length) morph(ac[i], bc[i]); else el.appendChild(bc[i]); }
  for (let i = bc.length; i < ac.length; i++) ac[i].remove();
}

// ------------------------------------------------------------------ render i harmonogram
let rq = 0; let dirty = false; let lastFull = 0;
function invalidate() { IDX = null; schedule(); }
function schedule() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
setInterval(() => { if (dirty && Date.now() - lastFull > 600) { dirty = false; schedule(); } }, 350);
setInterval(() => { IDX = null; schedule(); }, 60000);
function adminOnly(v) { const x = VIEWS.find((z) => z[0] === v); return !!(x && x[3]); }
function go(v) {
  if (!VIEWS.find((x) => x[0] === v)) v = 'home';
  if (adminOnly(v) && !S.me.admin) v = 'home';
  S.view = v; LS.set('view', v); S.sheet = null; buzz(5);
  const m = document.getElementById('main'); if (m) m.scrollTop = 0;
  schedule(); setTimeout(camRefresh, 60);
}

// ==== src/10-data.js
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

// ==== src/20-house.js
// ------------------------------------------------------------------ dom-bohater (jak samochód na ekranie Tesli)
// Szeregowiec z sąsiadami, piętra z HA, okna świecą, gdy na piętrze pali się światło, brama się otwiera.
function houseModel() {
  const X = index();
  const fl = X.floors.slice(0, 4);
  const g = garage();
  return fl.map((f) => {
    const ls = f.id ? lightsByFloor(f) : X.lights;
    return { ...f, on: lightsOn(ls).length, total: ls.length, t: floorTemp(f) };
  }).concat([]).map((f, i, arr) => ({ ...f, idx: i, n: arr.length, garage: i === arr.length - 1 && !!g }));
}
function houseSvg(model, g) {
  const n = Math.max(1, model.length);
  const GY = 372; const X0 = 178; const X1 = 462; const W = X1 - X0;
  const gh = 86; const fh = n > 3 ? 78 : 94; const par = 12;
  const top = GY - gh - fh * (n - 1) - par;
  const open = g && (g.s === 'open' || g.s === 'opening');
  const floorsTopDown = model.slice();
  let s = '';
  s += `<defs>
    <linearGradient id="hWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h-wall1)"/><stop offset="1" stop-color="var(--h-wall2)"/></linearGradient>
    <linearGradient id="hClad" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--h-clad1)"/><stop offset="1" stop-color="var(--h-clad2)"/></linearGradient>
    <linearGradient id="hGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--h-glass1)"/><stop offset=".55" stop-color="var(--h-glass2)"/><stop offset="1" stop-color="var(--h-glass1)"/></linearGradient>
    <linearGradient id="hLit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE7B0"/><stop offset="1" stop-color="#FFB14E"/></linearGradient>
    <radialGradient id="hGlow"><stop offset="0" stop-color="#FFB95C" stop-opacity=".75"/><stop offset="1" stop-color="#FFB95C" stop-opacity="0"/></radialGradient>
    <radialGradient id="hShadow"><stop offset="0" stop-color="var(--h-shadow)" stop-opacity=".55"/><stop offset="1" stop-color="var(--h-shadow)" stop-opacity="0"/></radialGradient>
    <linearGradient id="hDrive" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h-drive)" stop-opacity=".9"/><stop offset="1" stop-color="var(--h-drive)" stop-opacity="0"/></linearGradient>
    <clipPath id="hGarClip"><rect x="${X0 + 16}" y="${GY - 66}" width="136" height="66"/></clipPath>
  </defs>`;
  // podłoże i cień
  s += `<ellipse cx="320" cy="${GY + 4}" rx="330" ry="22" fill="url(#hShadow)"/>`;
  s += `<path d="M${X0 + 10} ${GY} L${X0 + 162} ${GY} L${X0 + 196} ${GY + 46} L${X0 - 26} ${GY + 46} Z" fill="url(#hDrive)"/>`;
  // sąsiedzi (szeregowiec)
  [[22, X0], [X1, 618]].forEach(([a, b]) => {
    s += `<rect x="${a}" y="${top + 6}" width="${b - a}" height="${GY - top - 6}" fill="var(--h-ghost)"/>`;
    s += `<rect x="${a}" y="${top + 6}" width="${b - a}" height="${par}" fill="var(--h-ghost2)"/>`;
    for (let i = 0; i < n; i++) {
      const fy = GY - gh - fh * (n - 1 - i) + (i === n - 1 ? 0 : 0);
      if (i === n - 1) continue;
      const y = (i === n - 1 ? GY - gh : GY - gh - fh * (n - 1 - i)) + 20;
      s += `<rect x="${a + 20}" y="${y}" width="${b - a - 40}" height="${fh - 40}" fill="var(--h-ghostwin)"/>`;
      void fy;
    }
    s += `<rect x="${a + 22}" y="${GY - 64}" width="${b - a - 44}" height="64" fill="var(--h-ghostwin)"/>`;
  });
  // bryła
  s += `<rect x="${X0}" y="${top}" width="${W}" height="${GY - top}" fill="url(#hWall)"/>`;
  s += `<rect x="${X0 + 168}" y="${top + par}" width="${W - 168}" height="${GY - gh - top - par}" fill="url(#hClad)"/>`;
  s += `<rect x="${X0 - 4}" y="${top}" width="${W + 8}" height="${par}" fill="var(--h-par)"/>`;
  s += `<rect x="${X0}" y="${GY - gh - 3}" width="${W}" height="3" fill="var(--h-par)" opacity=".55"/>`;
  // piętra od góry
  floorsTopDown.forEach((f, i) => {
    const ground = i === n - 1;
    const y0 = ground ? GY - gh : top + par + fh * i - (i ? 0 : 0);
    const fy = ground ? y0 : GY - gh - fh * (n - 1 - i);
    const lit = f.on;
    const wins = ground ? [[X0 + 232, fy + 20, 40, 34]] : (i === 0 && n > 1 ? [[X0 + 14, fy + 20, 62, 50], [X0 + 90, fy + 20, 62, 50], [X0 + 186, fy + 20, 82, 50]]
      : [[X0 + 14, fy + 18, 140, 58], [X0 + 186, fy + 18, 82, 58]]);
    wins.forEach(([x, y, w, h], k) => {
      const on = k < lit;
      s += `<g class="win ${on ? 'on' : ''}">`;
      s += `<ellipse class="glow" cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.95}" ry="${h * 1.05}" fill="url(#hGlow)"/>`;
      s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--h-frame)"/>`;
      s += `<rect x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" fill="url(#hGlass)"/>`;
      s += `<rect class="lit" x="${x + 2.5}" y="${y + 2.5}" width="${w - 5}" height="${h - 5}" fill="url(#hLit)"/>`;
      if (w > 100) s += `<path d="M${x + w / 2} ${y + 2} V${y + h - 2}" stroke="var(--h-frame)" stroke-width="2.5"/>`;
      s += '</g>';
      if (!ground && i === n - 2 && k === 0 && w > 100) s += `<rect x="${x - 6}" y="${y + h - 20}" width="${w + 12}" height="20" fill="var(--h-rail)" stroke="var(--h-frame)" stroke-width="1"/>`;
    });
    if (ground) {
      // brama garażowa
      const gx = X0 + 16; const gy = GY - 66;
      s += `<rect x="${gx - 3}" y="${gy - 3}" width="142" height="69" fill="var(--h-frame)"/>`;
      s += `<g clip-path="url(#hGarClip)"><rect x="${gx}" y="${gy}" width="136" height="66" fill="var(--h-inside)"/>`;
      s += `<path d="M${gx + 30} ${GY - 6} q4 -22 22 -24 h36 q16 2 20 24 z" fill="var(--h-car)" opacity="${open ? 1 : 0}"/>`;
      s += `<rect class="garlight" x="${gx}" y="${gy}" width="136" height="66" fill="url(#hLit)" opacity="${open ? 0.18 : 0}"/>`;
      s += `<g class="gdoor ${open ? 'open' : ''}"><rect x="${gx}" y="${gy}" width="136" height="66" fill="var(--h-gdoor)"/>`;
      for (let k = 1; k < 6; k++) s += `<path d="M${gx} ${gy + k * 11} H${gx + 136}" stroke="var(--h-slat)" stroke-width="1.2"/>`;
      s += '</g></g>';
      // drzwi wejściowe
      s += `<rect x="${X0 + 176}" y="${GY - 76}" width="44" height="76" fill="var(--h-frame)"/>`;
      s += `<rect x="${X0 + 179}" y="${GY - 73}" width="38" height="73" fill="var(--h-door)"/>`;
      s += `<rect x="${X0 + 208}" y="${GY - 44}" width="2.5" height="16" rx="1" fill="var(--h-handle)"/>`;
      s += `<circle class="porch ${darkNow() ? 'on' : ''}" cx="${X0 + 198}" cy="${GY - 84}" r="16" fill="url(#hGlow)"/>`;
      // zieleń
      s += `<ellipse cx="${X0 + 262}" cy="${GY - 9}" rx="15" ry="10" fill="var(--h-plant)"/><ellipse cx="${X0 + 246}" cy="${GY - 6}" rx="9" ry="7" fill="var(--h-plant2)"/>`;
    }
  });
  s += `<path d="M10 ${GY} H630" stroke="var(--h-ground)" stroke-width="1.2"/>`;
  // nakładka rysunku technicznego (widoczna tylko w stylu Kineskop): siatka, celownik, poziomy pięter, skan
  let bp = '<g class="bp">';
  for (let gx = 40; gx <= 600; gx += 20) bp += `<path d="M${gx} ${top - 30}V${GY + 30}" class="bp-g ${gx % 100 === 0 ? 'm' : ''}"/>`;
  for (let gy = Math.ceil((top - 30) / 20) * 20; gy <= GY + 30; gy += 20) bp += `<path d="M40 ${gy}H600" class="bp-g ${gy % 100 === 0 ? 'm' : ''}"/>`;
  const cx = (X0 + X1) / 2; const cy = (top + GY) / 2; const L = 14;
  [[X0 - 12, top - 12, 1, 1], [X1 + 12, top - 12, -1, 1], [X0 - 12, GY + 12, 1, -1], [X1 + 12, GY + 12, -1, -1]].forEach(([bx, by, sx, sy]) => { bp += `<path d="M${bx} ${by + sy * L}V${by}H${bx + sx * L}" class="bp-b"/>`; });
  bp += `<path d="M${cx} ${top - 26}V${top - 14}M${cx} ${GY + 14}V${GY + 26}M${X0 - 26} ${cy}H${X0 - 14}M${X1 + 14} ${cy}H${X1 + 26}" class="bp-b"/>`;
  floorsTopDown.forEach((f, i) => {
    const fy = i === n - 1 ? GY - gh : GY - gh - fh * (n - 1 - i);
    bp += `<path d="M${X0 - 30} ${fy}H${X0 - 4}" class="bp-l"/><text x="${X0 - 32}" y="${fy + 3}" text-anchor="end" class="bp-t">${esc(String(f.level ?? (n - 1 - i)).padStart(2, '0'))}</text>`;
  });
  for (let hx = X0 - 40; hx < X1 + 40; hx += 9) bp += `<path d="M${hx} ${GY + 11}L${hx + 9} ${GY + 2}" class="bp-h"/>`;
  bp += `<text x="${X0}" y="${top - 18}" class="bp-t">ELEWACJA · ${esc(String(n))} ${n === 1 ? 'POZIOM' : 'POZIOMY'}</text>`;
  bp += `<rect class="bp-scan" style="--bp-h:${GY - top + 12}px" x="${X0 - 8}" y="${top - 6}" width="${W + 16}" height="3"/>`;
  bp += '</g>';
  s += bp;
  const vy = Math.max(0, top - 26); const vh = 410 - vy;
  return { vy, vh, svg: `<svg class="house" viewBox="40 ${vy} 560 ${vh}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Dom: ${esc(model.map((f) => f.name + ' ' + f.on + ' świateł').join(', '))}">${s}</svg>`, top, GY, X0, X1, gh, fh, par, n };
}
function hero(compact) {
  const model = houseModel(); const g = garage();
  const H = houseSvg(model, g);
  // etykiety jak na ekranie Tesli: cienka linia + podpis
  const lab = [];
  model.forEach((f, i) => {
    const ground = i === H.n - 1;
    const cy = ground ? H.GY - H.gh / 2 - 14 : H.GY - H.gh - H.fh * (H.n - 1 - i) + H.fh / 2;
    const t = Number.isFinite(f.t) ? f1(f.t) + '°' : '';
    lab.push({ y: cy, ax: H.X1 - 4, ex: 596, side: 'r', act: `floor:${f.id || ''}`, a: f.name, b: (f.on ? f.on + ' ' + plural(f.on, 'światło', 'światła', 'świateł') : 'wyłączone') + (t ? ' · ' + t : ''), on: f.on > 0 });
  });
  if (g) lab.push({ y: H.GY - 52, ax: H.X0 + 22, ex: 44, side: 'l', act: 'gate', a: 'Brama', b: g.label, on: g.open, warn: g.open });
  const lines = lab.map((l) => `<path d="M${l.ax} ${l.y} L${l.ex} ${l.y}" class="lead"/><circle cx="${l.ax}" cy="${l.y}" r="3" class="dot ${l.on ? 'on' : ''}"/>`).join('');
  const svg = H.svg.replace('</svg>', `<g class="leads">${lines}</g></svg>`);
  const yp = (y) => ((y - H.vy) / H.vh * 100).toFixed(2);
  const btns = compact ? '' : lab.map((l) => `<button class="hs ${l.side} ${l.on ? 'on' : ''} ${l.warn ? 'warn' : ''}" style="top:${yp(l.y)}%" data-act="${esc(l.act)}"><span>${esc(l.a)}</span><b>${esc(l.b)}</b></button>`).join('');
  const row = compact ? `<div class="floors-row">${model.map((f) => `<button class="fchip ${f.on ? 'on' : ''}" data-act="floor:${esc(f.id || '')}"><span>${esc(f.name)}</span><b>${ic('bulb', 13)}${f.on}${Number.isFinite(f.t) ? ' · ' + f1(f.t) + '°' : ''}</b></button>`).join('')}</div>` : '';
  return `<div class="house-wrap ${compact ? 'compact' : ''} ${g && g.moving ? 'moving' : ''}" style="aspect-ratio:560/${H.vh}">${svg}${btns}</div>${row}`;
}

// ==== src/30-parts.js
// ------------------------------------------------------------------ części wspólne widoków
function chip(icon, text, act, tone) {
  return `<button class="chip ${tone || ''}" ${act ? `data-act="${esc(act)}"` : 'disabled'}>${ic(icon, 16)}<span>${esc(text)}</span></button>`;
}
function statusChips() {
  const X = index(); const h = houseTemp(); const g = garage(); const w = washer(); const on = lightsOn().length;
  const out = [];
  out.push(chip('therm', Number.isFinite(h.t) ? f1(h.t) + '° w domu' : 'Temperatura', 'go:climate'));
  out.push(chip('bulb', on ? on + ' ' + plural(on, 'światło', 'światła', 'świateł') : 'Światła wył.', 'go:lights', on ? 'warm' : ''));
  if (g) out.push(chip('garage', 'Brama ' + g.label.toLowerCase(), 'gate', g.open ? 'warn' : ''));
  if (g && g.present) out.push(chip('person', 'Ktoś w garażu', 'gate', ''));
  timedPlugs().filter((t) => t.on).forEach((t) => out.push(chip('tree', t.name + ' świeci', 'sheet:plug:' + t.e, 'acc')));
  const op = openings(); if (op.length) out.push(chip('door', op.length === 1 ? op[0].name + ' - otwarte' : 'Otwarte: ' + op.map((o) => o.name).join(', '), 'sheet:open', 'warn'));
  const db = doorbell(); if (db && (db.ringing || (db.last && Date.now() - db.last < 12 * 3600000))) out.push(chip('bell', db.ringing ? 'Ktoś dzwoni' : 'Dzwonek ' + rel(db.last), 'sheet:bell', db.ringing || doorbellFresh() ? 'warn' : ''));
  if (w && (w.running || w.done)) out.push(chip('wash', w.running ? 'Pralka' + (w.left !== null ? ' · ' + dur(w.left) : '') : 'Pranie gotowe', 'washer', w.done ? 'ok' : ''));
  const sc = X.kids.length ? school() : null;
  const ex = sc ? sc.kids.reduce((n, k) => n + k.exams.filter((x) => x.days_left <= 1).length, 0) : 0;
  if (ex) out.push(chip('school', ex + ' ' + plural(ex, 'sprawdzian', 'sprawdziany', 'sprawdzianów') + ' wkrótce', 'school:exams'));
  if (sc && sc.unread > 0) out.push(chip('bell', sc.unread + ' ' + plural(sc.unread, 'wiadomość', 'wiadomości', 'wiadomości') + ' ze szkoły', 'school:msg'));
  return `<div class="chips" role="list">${out.join('')}</div>`;
}
function camEvLabel(c) {
  const ev = (S.events || []).find((e) => camOfEvent(e) === c);
  return ev ? OBJ[ev.label] ? OBJ[ev.label] + ' · ' + rel(ev.start * 1000) : rel(ev.start * 1000) : '';
}
const OBJ = { person: 'osoba', car: 'samochód', dog: 'pies', cat: 'kot', bicycle: 'rower', motorcycle: 'motocykl', bus: 'autobus', truck: 'ciężarówka', package: 'paczka' };
function camTile(c, big) {
  const X = index();
  const labels = (X.camObj[c] || []).filter((e) => sv(e) === 'on').map((e) => OBJ[e.match(/_(person|car|dog|cat|bicycle|motorcycle)_occupancy$/)[1]]);
  const live = S.det[c] && Date.now() - S.det[c].t < 45000 ? S.det[c] : null;
  if (live && !labels.includes(OBJ[live.label] || live.label)) labels.push(OBJ[live.label] || live.label);
  const lbl = camEvLabel(c);
  return `<button class="cam-tile ${big ? 'big' : ''} ${labels.length ? 'det' : ''}" data-act="cam" data-e="${esc(c)}" data-key="cam-${esc(c)}" aria-label="${esc(camName(c))} - otwórz na pełnym ekranie">
    <img data-keep data-camimg="${esc(c)}" alt="" ${CAMCACHE[c] ? `src="${CAMCACHE[c]}"` : ''}>
    <span class="cam-top">${labels.length ? `<span class="cam-det">${esc(labels.join(', '))}</span>` : ''}</span>
    <span class="cam-bot"><span class="live-dot" aria-hidden="true"></span><b>${esc(camName(c))}</b>${lbl ? `<span>${esc(lbl)}</span>` : ''}</span>
    ${camOutdoor(c) && Number.isFinite(outside()) ? `<span class="cam-temp" title="Temperatura na zewnątrz">${ic('therm', 14)}${f1(outside(), 0)}°</span>` : ''}
    <span class="cam-exp">${ic('expand', 18)}</span>
  </button>`;
}
// kamery w domu (bez temperatury z zewnątrz): z ustawień albo kamera psa
function camOutdoor(c) {
  const inside = (S.settings && S.settings.cams_inside) || [(S.settings && S.settings.pet_camera) || 'salon'];
  const n = attr(c, 'camera_name') || String(c).split('.')[1];
  return !inside.includes(n);
}
// zarezerwowane miejsca na kamery, których jeszcze nie ma (znikają, gdy pojawi się pasująca kamera)
function camSlots() {
  const X = index();
  const slots = (S.settings && S.settings.cam_slots) || [{ name: 'Tył domu', match: 'tyl|tylu|ogrod|taras|back|garden|podworko|podworze' }];
  return slots.filter((sl) => { let re; try { re = new RegExp(sl.match, 'i'); } catch (e) { return false; } return !X.cameras.some((c) => re.test(c + ' ' + fname(c))); });
}
function slotTile(sl) {
  return `<div class="cam-tile cam-slot" role="img" aria-label="${esc(sl.name)} - miejsce na kamerę">
    <span class="slot-in">${ic('cam', 26)}<b>${esc(sl.name)}</b><span>miejsce na kamerę · pojawi się tu po dodaniu do Frigate</span></span>
  </div>`;
}
function camName(c) {
  const n = fname(c).replace(/^kamera[_\s]*/i, '').replace(/_/g, ' ');
  if (!n || /^\d+$/.test(n)) return c.split('.')[1].replace(/_/g, ' ').replace(/^./, (x) => x.toUpperCase());
  return n.charAt(0).toUpperCase() + n.slice(1);
}
function lightTile(e, area, showArea) {
  const on = sv(e) === 'on'; const av = ok(e); const b = brightness(e); const caps = lightCaps(e);
  let state = !av ? 'niedostępne' : on ? (caps.dim ? 'Wł. · ' + b + '%' : 'Włączone') : 'Wyłączone';
  if (showArea && area && av) state = area + (on && caps.dim ? ' · ' + b + '%' : '');
  return `<button class="tile ${on ? 'on' : ''}" data-act="toggle" data-hold="light" data-e="${esc(e)}" ${av ? '' : 'disabled'} aria-pressed="${on}" style="--b:${on ? b : 0}%" data-key="t-${esc(e)}">
    <span class="ti">${ic(lightIcon(e), 22)}</span><span class="tn">${esc(shortName(e, area))}</span><span class="ts">${esc(state)}</span>${caps.dim ? '<i class="tbar"></i>' : ''}
    ${caps.dim || caps.ct ? `<span class="tmore" data-act="sheet:light:${esc(e)}" aria-label="Szczegóły">${ic('dots', 18)}</span>` : ''}
  </button>`;
}
function sw(on, act, label, dis) {
  return `<button class="sw ${on ? 'on' : ''}" data-act="${esc(act)}" role="switch" aria-checked="${!!on}" aria-label="${esc(label || '')}" ${dis ? 'disabled' : ''}><i></i></button>`;
}
function seg(items, cur, actPrefix, label) {
  return `<div class="seg" role="group" aria-label="${esc(label || '')}">${items.map(([v, t]) => `<button class="${String(v) === String(cur) ? 'on' : ''}" data-act="${esc(actPrefix + v)}" aria-pressed="${String(v) === String(cur)}">${esc(t)}</button>`).join('')}</div>`;
}
function ring(p, size = 64, stroke = 6) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const v = clamp(p || 0, 0, 100);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="r-bg" stroke-width="${stroke}" fill="none"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="r-fg" stroke-width="${stroke}" fill="none" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - v / 100)).toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})" stroke-linecap="round"/></svg>`;
}
// wykres liniowy z najazdem (jedna oś)
const CHARTS = {};
let chartN = 0;
function lineChart(series, o) {
  const W = 720; const H = o.h || 220; const x0 = (o.unit || '').length > 1 ? 58 : 40; const x1 = W - 12; const y0 = 14; const y1 = H - 26;
  const all = series.flatMap((s) => s.pts.map((p) => p[1])).concat(o.extraY || []).filter(Number.isFinite);
  if (!all.length) return `<p class="empty">${esc(o.empty || 'Brak historii do wykresu.')}</p>`;
  let lo = Math.floor(Math.min(...all) - (o.pad ?? 0.4)); let hi = Math.ceil(Math.max(...all) + (o.pad ?? 0.4)); if (hi - lo < (o.minSpan || 2)) hi = lo + (o.minSpan || 2);
  if (o.zero) lo = 0;
  const t0 = o.t0; const t1 = o.t1;
  const X = (t) => x0 + (t - t0) / (t1 - t0) * (x1 - x0); const Y = (v) => y1 - (v - lo) / (hi - lo) * (y1 - y0);
  const step = Math.max(1, Math.round((hi - lo) / 4 / (o.unitStep || 1)) * (o.unitStep || 1));
  let g = '';
  for (let v = lo; v <= hi + 1e-9; v += step) g += `<path d="M${x0} ${Y(v).toFixed(1)}H${x1}" class="gl"/><text x="${x0 - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" class="ax">${f1(v, o.axisDec ?? 0)}${o.unit || ''}</text>`;
  const bands = (o.bands || []).map(([a, b]) => `<rect x="${X(a).toFixed(1)}" y="${y0}" width="${Math.max(0, X(b) - X(a)).toFixed(1)}" height="${y1 - y0}" class="band"/>`).join('');
  const ref = Number.isFinite(o.ref) ? `<path d="M${x0} ${Y(o.ref).toFixed(1)}H${x1}" class="refl"/><text x="${x1}" y="${(Y(o.ref) - 6).toFixed(1)}" text-anchor="end" class="ax strong">${esc(o.refLabel || '')}</text>` : '';
  const lines = series.map((s) => (s.pts.length ? `<path d="${s.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : '')).join('');
  const area = o.area && series[0] && series[0].pts.length ? `<path d="M${X(series[0].pts[0][0]).toFixed(1)} ${y1}${series[0].pts.map((p) => 'L' + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}L${X(series[0].pts[series[0].pts.length - 1][0]).toFixed(1)} ${y1}Z" fill="${series[0].color}" opacity=".10"/>` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => { const t = t0 + p * (t1 - t0); return `<text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="${p === 0 ? 'start' : p === 1 ? 'end' : 'middle'}" class="ax">${p === 1 ? 'teraz' : hhmm(new Date(t))}</text>`; }).join('');
  const id = 'c' + (++chartN % 50);
  CHARTS[id] = { series, X, Y, t0, t1, x0, x1, y0, y1, unit: o.unit || '', dec: o.tipDec ?? 1 };
  return `<svg class="chart" data-chart="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'wykres')}">${bands}${g}${area}${ref}${lines}${ticks}<g class="xh" style="display:none"><path class="xl" d="M0 ${y0}V${y1}"/><g class="xd"></g><g class="xt"><rect rx="6" height="${16 + series.length * 16}" width="120"/><text class="xtt" x="10" y="16"></text></g></g></svg>`;
}
function chartHover(svg, ev) {
  const c = CHARTS[svg.dataset.chart]; if (!c) return;
  const r = svg.getBoundingClientRect(); const vb = svg.viewBox.baseVal;
  const x = (ev.clientX - r.left) / r.width * vb.width;
  const g = svg.querySelector('.xh');
  if (x < c.x0 || x > c.x1) { g.style.display = 'none'; return; }
  const t = c.t0 + (x - c.x0) / (c.x1 - c.x0) * (c.t1 - c.t0);
  g.style.display = '';
  g.querySelector('.xl').setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
  let dots = ''; const rows = [];
  c.series.forEach((s) => {
    let best = null; for (const p of s.pts) { if (!best || Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p; }
    if (best) { dots += `<circle cx="${c.X(best[0]).toFixed(1)}" cy="${c.Y(best[1]).toFixed(1)}" r="4" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`; rows.push(s.name + ': ' + f1(best[1], c.dec) + c.unit); }
  });
  g.querySelector('.xd').innerHTML = dots;
  const tt = g.querySelector('.xt'); const txt = tt.querySelector('text');
  txt.innerHTML = `<tspan x="10" dy="0" class="strong">${hhmm(new Date(t))}</tspan>` + rows.map((l) => `<tspan x="10" dy="16">${esc(l)}</tspan>`).join('');
  const w = 150; tt.querySelector('rect').setAttribute('width', w);
  tt.setAttribute('transform', `translate(${(x + 12 + w > c.x1 ? x - 12 - w : x + 12).toFixed(1)} ${c.y0 + 4})`);
}
function seriesFrom(hist, eid) {
  const arr = (hist || []).find((a) => a && a[0] && a[0].entity_id === eid) || [];
  return arr.map((p) => [new Date(p.last_changed || p.lu * 1000).getTime(), parseFloat(p.state ?? p.s)]).filter((p) => Number.isFinite(p[1]));
}
function cheapBands(t0, t1) {
  const out = []; let s = null; const d = new Date(t0);
  for (let t = t0; t <= t1; t += 15 * 60 * 1000) { d.setTime(t); const c = g12w(d); if (c && s === null) s = t; if (!c && s !== null) { out.push([s, t]); s = null; } }
  if (s !== null) out.push([s, t1]);
  return out;
}
function resample(pts, t0, t1, stepMin) {
  const out = []; let i = 0; let v = pts.length ? pts[0][1] : NaN;
  for (let t = t0; t <= t1; t += stepMin * 60000) { while (i < pts.length && pts[i][0] <= t) { v = pts[i][1]; i++; } if (Number.isFinite(v)) out.push([t, v]); }
  return out;
}
// tarcza termostatu (270°)
function dial(t, cur, size) {
  const S0 = 135; const SW = 270; const R = 120; const C = 150;
  const val = Number.isFinite(t.val) ? t.val : t.min;
  const p = (v) => clamp((v - t.min) / (t.max - t.min), 0, 1);
  const pt = (f, r = R) => { const a = (S0 + SW * f) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
  const arc = (f0, f1_) => { const [ax, ay] = pt(f0); const [bx, by] = pt(f1_); const large = (f1_ - f0) * SW > 180 ? 1 : 0; return `M${ax.toFixed(1)} ${ay.toFixed(1)} A${R} ${R} 0 ${large} 1 ${bx.toFixed(1)} ${by.toFixed(1)}`; };
  const [kx, ky] = pt(p(val));
  const curP = Number.isFinite(cur) ? p(cur) : null;
  const ticks = []; for (let v = Math.ceil(t.min); v <= t.max; v += 1) { const [a1, b1] = pt(p(v), R - 22); const [a2, b2] = pt(p(v), R - (v % 2 ? 27 : 31)); ticks.push(`<path d="M${a1.toFixed(1)} ${b1.toFixed(1)}L${a2.toFixed(1)} ${b2.toFixed(1)}" class="dtick"/>`); }
  const heating = Number.isFinite(cur) && cur < val - 0.2;
  return `<div class="dial-wrap" data-live style="--size:${size || 300}px">
    <svg class="dial ${heating ? 'heating' : ''}" viewBox="0 0 300 300" data-slider="dial" data-min="${t.min}" data-max="${t.max}" data-step="${t.step}" role="slider" aria-label="Cel ogrzewania" aria-valuemin="${t.min}" aria-valuemax="${t.max}" aria-valuenow="${val}" tabindex="0">
      <defs><linearGradient id="dGrad" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="var(--heat2)"/><stop offset="1" stop-color="var(--heat)"/></linearGradient></defs>
      <path d="${arc(0, 1)}" class="dtrack"/>
      <path d="${arc(0, Math.max(0.001, p(val)))}" class="dval"/>
      ${ticks.join('')}
      ${curP !== null ? `<circle cx="${pt(curP)[0].toFixed(1)}" cy="${pt(curP)[1].toFixed(1)}" r="5" class="dcur"/>` : ''}
      <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="15" class="dknob"/>
    </svg>
    <div class="dial-c"><span class="eyebrow">${heating ? 'grzeje do' : 'cel'}</span><b class="dial-v">${f1(val)}°</b><span class="dial-s">${Number.isFinite(cur) ? 'teraz ' + f1(cur) + '°' : ''}</span></div>
  </div>`;
}
function sectionHead(title, right) { return `<div class="sec-h"><h3>${esc(title)}</h3>${right || ''}</div>`; }
function empty(text, icon) { return `<div class="empty">${icon ? ic(icon, 22) : ''}<span>${esc(text)}</span></div>`; }
function viewHead(title, sub, right) {
  const [t1, t2] = String(title).split('|');
  return `<header class="vh"><div><h1>${esc(t1)}${t2 ? `<span class="t2"> ${esc(t2)}</span>` : ''}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="vh-r">${right}</div>` : ''}</header>`;
}

// ==== src/40-views.js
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

// ==== src/45-more.js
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

// ==== src/46-spk.js
// ------------------------------------------------------------------ ten ekran jako głośnik Music Assistant (Sendspin)
// Panel na tablecie łączy się z Music Assistant jako odtwarzacz „Panel - <użytkownik>”. Dźwięk idzie z głośnika
// tabletu, a gdy tablet ma połączony głośnik Bluetooth - na niego (robi to sam Android).
const SPK = { p: null, st: null, err: '', busy: false, unlockOk: 0, unlockErr: '', taps: 0 };
// włączone na tym ekranie (przełącznik w Ustawieniach) albo z HA dla konta (settings.spk_users), jeśli tu nikt nie zmieniał
// spk_users: ["konto"] albo ["konto:Nazwa głośnika"], np. "tablet2:Tablet"
function spkUsers() { return ((S.settings && S.settings.spk_users) || []).map((x) => { const [u, n] = String(x).split(':'); return { u: norm(u.trim()), name: (n || u).trim() }; }); }
function spkCfg() { const me = norm((S.me && S.me.name) || ''); return me ? spkUsers().find((x) => x.u === me) || null : null; }
function spkOn() {
  const v = S.dev.spk; if (v === '1') return true; if (v === '0') return false;
  return !!spkCfg();
}
function spkName() { const c = spkCfg(); return 'Panel - ' + ((c && c.name) || (S.me && S.me.name) || 'ekran'); }
function spkUrl() { const u = new URL('api/sendspin', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; return u.href; }
async function spkStart(fromTap) {
  if (SPK.p || SPK.busy || !spkOn() || window.DOM_DEMO) return;
  SPK.busy = true; SPK.err = '';
  try {
    const mod = await import(new URL('vendor/sendspin.js', location.href).href);
    SPK.p = new mod.SendspinPlayer({
      url: spkUrl(), clientName: spkName(), productName: 'Dom', manufacturer: 'Dom panel', softwareVersion: S.version || '0',
      correctionMode: 'quality-local',
      // dźwięk idzie przez internet i dwa pośredniki - większy zapas zamiast przerw
      minBufferMs: 3000, requiredLeadTimeMs: 1500,
      onStateChange: (st) => { SPK.st = st; schedule(); },
      reconnect: { baseDelayMs: 2000, maxDelayMs: 30000 },
    });
    if (fromTap) { try { await SPK.p.unlock(); } catch (e) { /* odblokuje następne dotknięcie */ } }
    await SPK.p.connect();
  } catch (e) { SPK.err = String((e && e.message) || e); SPK.p = null; }
  SPK.busy = false; schedule();
}
function spkStop() { const p = SPK.p; SPK.p = null; SPK.st = null; if (p) { try { p.disconnect('user_request'); p.destroy(); } catch (e) { /* */ } } schedule(); }
// przeglądarka gra dźwięk dopiero po dotknięciu ekranu - każde dotknięcie odblokowuje (tanie, bez skutków ubocznych)
addEventListener('pointerdown', () => {
  SPK.taps++;
  if (SPK.p) { try { SPK.p.unlock().then(() => { SPK.unlockOk = Date.now(); SPK.unlockErr = ''; }, (e) => { SPK.unlockErr = String((e && e.message) || e); }); } catch (e) { SPK.unlockErr = String(e); } }
}, { capture: true, passive: true });
// diagnostyka dla administratora: stan odtwarzacza tego ekranu co 5 s na serwer panelu
setInterval(() => {
  if (!SPK.p && !SPK.err) return;
  const p = SPK.p; let fmt = null; let sync = null; let tp = null;
  try { fmt = p && p.currentFormat; sync = p && p.timeSyncInfo; tp = p && p.trackProgress; } catch (e) { /* */ }
  API.send({ type: 'spk', st: { name: spkName(), connected: !!(p && p.isConnected), playing: !!(p && p.isPlaying), volume: p ? p.volume : null, muted: p ? p.muted : null,
    format: fmt ? (fmt.codec || '') + '/' + (fmt.sample_rate || fmt.sampleRate || '') : null, synced: sync ? sync.synced : null, pos: tp ? tp.positionMs : null,
    taps: SPK.taps, unlockOk: SPK.unlockOk, unlockErr: SPK.unlockErr, err: SPK.err, activated: !!(navigator.userActivation && navigator.userActivation.hasBeenActive),
    visible: document.visibilityState, ua: navigator.userAgent.slice(0, 120) } });
}, 5000);
function spkInfo() {
  if (!spkOn()) return 'Music Assistant zobaczy ten ekran jako głośnik i zagra na nim muzykę. Z połączonym głośnikiem Bluetooth dźwięk pójdzie na niego.';
  if (SPK.err) return 'Nie połączono: ' + SPK.err;
  const g = SPK.st && SPK.st.groupState; const playing = SPK.st && SPK.st.isPlaying;
  return '„' + spkName() + '” · ' + (SPK.p ? (playing ? 'gra' : g ? 'połączono z Music Assistant' : 'łączę…') : 'łączę…') + ' · dotknij ekranu raz, żeby przeglądarka pozwoliła grać';
}
// przeglądarka gra dopiero po pierwszym dotknięciu od załadowania strony - przypomnienie na tym ekranie
function spkLocked(m) { return !!(m && SPK.p && spkOn() && fname(m.e) === spkName() && !(navigator.userActivation && navigator.userActivation.hasBeenActive) && !SPK.unlockOk); }
function spkUnlockRow(m) { return spkLocked(m) ? `<button class="mu-unlock" data-act="spkunlock">${ic('speaker', 18)}Dotknij, żeby włączyć dźwięk na tym ekranie</button>` : ''; }
// skąd dźwięk ekranu-głośnika: z głośnika Bluetooth (domyślnie) czy z samego ekranu - łączy/rozłącza Automate na tablecie
function btPanel(m) { return m && /^Panel - /.test(fname(m.e)) ? fname(m.e).replace(/^Panel - /, '') : null; }
function btSeg(m) {
  const p = btPanel(m); if (!p) return '';
  const cur = ((S.settings && S.settings.bt) || {})[p] || 'samsung';
  return `<div class="mu-out" data-stop><span class="sub">Dźwięk z</span>${seg([['samsung', (S.settings && S.settings.bt_label) || 'Głośnik Bluetooth'], ['tablet', p]], cur, 'musbt:', 'Skąd dźwięk')}</div>`;
}
function musBt(v) {
  const m = music(); const p = btPanel(m); if (!p) return;
  S.settings.bt = { ...(S.settings.bt || {}), [p]: v }; API.send({ type: 'bt', panel: p, val: v }); buzz(6); schedule();
  toast(v === 'tablet' ? 'Dźwięk z ' + p : 'Dźwięk z ' + ((S.settings && S.settings.bt_label) || 'głośnika Bluetooth'), { icon: 'speaker' });
}

// ==== src/47-media.js
// ------------------------------------------------------------------ Media: co było oglądane i grane, kto
// Dane z historii telewizora i Chromecasta w Home Assistant (serwer składa je w sesje: gra, film na YouTube,
// aplikacja). Do każdej sesji można przypisać dziecko - zapis jest na serwerze, wspólny dla wszystkich ekranów.
const MED = { range: LS.get('medRange', 'dzis'), data: null, at: 0, key: '', loading: false, err: '', who: '', list: [], manage: false };
const MED_KIND = { xbox: ['Xbox', 'game'], yt: ['YouTube', 'play'], app: ['Aplikacje', 'film'] };

function medWindow(range) {
  const now = new Date(); const day = (n) => { const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x; };
  if (range === 'wczoraj') return [day(-1), day(0)];
  if (range === '7d') return [day(-6), now];
  if (range === '14d') return [day(-13), now];
  return [day(0), now];
}
function medDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60);
  if (!h && !m) return sec + ' s';
  return h ? h + ' h' + (m ? ' ' + pad(m) + ' min' : '') : m + ' min';
}
const medHM = (ts) => hhmm(new Date(ts * 1000));

function medLoad(force) {
  const [a, b] = medWindow(MED.range);
  const key = MED.range + ':' + Math.floor(+a / 6e4);
  if (MED.loading || (!force && MED.key === key && Date.now() - MED.at < 30000)) return;
  MED.loading = true; MED.err = '';
  REAL.json('api/media?after=' + Math.floor(+a / 1000) + '&before=' + Math.floor(+b / 1000)).then((d) => {
    MED.loading = false; MED.at = Date.now(); MED.key = key;
    if (!d || d.error) { MED.err = (d && d.error) || 'Brak danych z Home Assistant'; schedule(); return; }
    MED.data = d; schedule();
  }).catch((e) => { MED.loading = false; MED.at = Date.now(); MED.err = String(e && e.message || e || 'błąd'); schedule(); });
}

function medSave(ids, who) {
  const d = MED.data; if (!d) return;
  d.sessions.forEach((s) => { if (ids.includes(s.id)) s.who = who.slice(); });
  schedule();
  REAL.json('api/media/assign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, who }) }).catch(() => { toast('Nie udało się zapisać', { icon: 'info' }); medLoad(true); });
}
function medToggle(idx, pi) {
  const s = MED.list[idx]; const p = MED.data && MED.data.people[pi]; if (!s || !p) return;
  const who = (s.who || []).includes(p) ? s.who.filter((w) => w !== p) : [...(s.who || []), p];
  medSave([s.id], who); buzz(6);
}
function medPeople(people) {
  if (MED.data) MED.data.people = people;
  schedule();
  REAL.json('api/media/people', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ people }) }).then(() => medLoad(true)).catch(() => toast('Nie udało się zapisać', { icon: 'info' }));
}
function medAddPerson() {
  const el = document.getElementById('med-new'); const n = el ? el.value.trim() : '';
  if (!n || !MED.data) return;
  if (!MED.data.people.includes(n)) medPeople([...MED.data.people, n]);
  if (el) el.value = '';
}
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'med-new' && e.key === 'Enter') { e.preventDefault(); medAddPerson(); } });

function medTotals(list) {
  const t = { xbox: 0, yt: 0, app: 0 }; list.forEach((s) => { t[s.kind] = (t[s.kind] || 0) + s.dur; }); return t;
}
function medDayKey(ts) { const d = new Date(ts * 1000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function medDayName(ts) {
  const d = new Date(ts * 1000); const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return (diff === 0 ? 'Dziś' : diff === 1 ? 'Wczoraj' : DAYS[d.getDay()].replace(/^./, (c) => c.toUpperCase())) + ' · ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

// oś doby 0-24 h: kolorowe bloki sesji + szare tło, gdy telewizor włączony
function medDayBar(sessions, tv, dayStart, dayEnd, hours) {
  const span = dayEnd - dayStart; const x = (t) => clamp((t - dayStart) / span * 100, 0, 100);
  const tvb = tv.filter((r) => r[1] > dayStart && r[0] < dayEnd).map((r) => `<i class="mb tvon" style="left:${x(r[0]).toFixed(2)}%;width:${Math.max(.3, x(r[1]) - x(r[0])).toFixed(2)}%"></i>`).join('');
  const blocks = sessions.filter((s) => s.end > dayStart && s.start < dayEnd).map((s) => `<i class="mb k-${s.kind}" title="${esc(s.title)} ${medHM(s.start)}-${medHM(s.end)}" style="left:${x(s.start).toFixed(2)}%;width:${Math.max(.4, x(s.end) - x(s.start)).toFixed(2)}%"></i>`).join('');
  const ticks = hours.map((h) => `<span style="left:${(h / 24 * 100)}%">${pad(h)}</span>`).join('');
  return `<div class="mbar"><div class="mtrack">${tvb}${blocks}</div><div class="mticks">${ticks}</div></div>`;
}

function viewMedia(wide) {
  medLoad();
  const d = MED.data; const [a, b] = medWindow(MED.range);
  const head = viewHead('Media|telewizor i konsola', d ? medSub(d) : '', seg([['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['7d', '7 dni'], ['14d', '14 dni']], MED.range, 'medr:', 'Okres'));
  if (!d) return `<div class="view media">${head}${MED.err ? empty(MED.err, 'info') : empty('Liczę sesje z historii telewizora…', 'clock')}</div>`;
  const all = d.sessions.slice();
  const list = MED.who ? all.filter((s) => MED.who === '_none' ? !(s.who || []).length : (s.who || []).includes(MED.who)) : all;
  const tot = medTotals(list); const tvSec = d.tv.reduce((n, r) => n + (r[1] - r[0]), 0);
  const sumAll = tot.xbox + tot.yt + tot.app;
  const tiles = `<div class="m-tiles">
    <div class="m-t k-tv"><span>Telewizor włączony</span><b>${medDur(tvSec)}</b><em>${MED.who ? 'razem, bez podziału na osoby' : d.tv.length + ' ' + plural(d.tv.length, 'włączenie', 'włączenia', 'włączeń')}</em></div>
    <div class="m-t k-xbox"><span>${ic('game', 16)}Xbox</span><b>${medDur(tot.xbox)}</b><em>${list.filter((s) => s.kind === 'xbox').length} sesji</em></div>
    <div class="m-t k-yt"><span>${ic('play', 16)}YouTube</span><b>${medDur(tot.yt)}</b><em>${list.filter((s) => s.kind === 'yt').length} filmów</em></div>
    <div class="m-t k-app"><span>${ic('film', 16)}Inne aplikacje</span><b>${medDur(tot.app)}</b><em>${list.filter((s) => s.kind === 'app').length} pozycji</em></div></div>`;
  // osie czasu
  let chart;
  if (MED.range === 'dzis' || MED.range === 'wczoraj') {
    chart = `<section class="card m-chart"><div class="w-h">${ic('clock', 18)}<span>Oś doby</span><span class="sub">szare tło = telewizor włączony</span></div>${medDayBar(list, d.tv, +a / 1000, (MED.range === 'dzis' ? +new Date(new Date().setHours(24, 0, 0, 0)) : +b) / 1000, [0, 3, 6, 9, 12, 15, 18, 21])}${medLegend()}</section>`;
  } else {
    const days = []; const t0 = new Date(a); t0.setHours(0, 0, 0, 0);
    for (let x = new Date(t0); +x <= +b; x.setDate(x.getDate() + 1)) days.push(+x / 1000);
    const per = days.map((s) => { const sub = list.filter((z) => medDayKey(z.start) === medDayKey(s)); return { s, t: medTotals(sub) }; });
    const mx = Math.max(3600, ...per.map((p) => p.t.xbox + p.t.yt + p.t.app));
    const cols = per.map((p) => { const sum = p.t.xbox + p.t.yt + p.t.app; const dt = new Date(p.s * 1000);
      return `<div class="mc" title="${esc(medDayName(p.s))}: ${medDur(sum)}"><em>${sum ? medDur(sum).replace(' min', 'm').replace(' ', '') : ''}</em><div class="mcb">${['app', 'yt', 'xbox'].map((k) => p.t[k] ? `<i class="k-${k}" style="height:${(p.t[k] / mx * 100).toFixed(1)}%"></i>` : '').join('')}</div><span>${DAYS3[dt.getDay()]}<br>${dt.getDate()}</span></div>`; }).join('');
    chart = `<section class="card m-chart"><div class="w-h">${ic('cal', 18)}<span>Dzień po dniu</span><span class="sub">czas grania i oglądania</span></div><div class="mcols">${cols}</div>${medLegend()}</section>`;
  }
  // ranking tytułów
  const g = {};
  list.forEach((s) => { const k = s.kind + '|' + s.title; const o = g[k] || (g[k] = { kind: s.kind, title: s.title, dur: 0, n: 0, who: {} }); o.dur += s.dur; o.n += 1; (s.who || []).forEach((w) => { o.who[w] = (o.who[w] || 0) + s.dur; }); });
  const top = Object.values(g).sort((x, y) => y.dur - x.dur).slice(0, 12); const topMax = top.length ? top[0].dur : 1;
  const rank = top.length ? top.map((o) => `<div class="mr k-${o.kind}"><div class="mr-t"><span class="mr-n">${esc(o.title)}</span><b>${medDur(o.dur)}</b></div><div class="mr-b"><i style="width:${(o.dur / topMax * 100).toFixed(1)}%"></i></div><div class="mr-s">${esc(MED_KIND[o.kind][0])} · ${o.n} ${plural(o.n, 'raz', 'razy', 'razy')}${Object.keys(o.who).length ? ' · ' + Object.entries(o.who).map(([w, v]) => esc(w) + ' ' + medDur(v)).join(', ') : ''}</div></div>`).join('') : empty('Brak sesji w tym okresie.', 'film');
  // kto
  const byWho = {}; let unassigned = 0, unSec = 0;
  all.forEach((s) => { if (!(s.who || []).length) { unassigned++; unSec += s.dur; } (s.who || []).forEach((w) => { const o = byWho[w] || (byWho[w] = { xbox: 0, yt: 0, app: 0, n: 0 }); o[s.kind] += s.dur; o.n++; }); });
  const chips = `<div class="m-chips"><button class="mp ${MED.who === '' ? 'on' : ''}" data-act="medf:">Wszyscy</button>${d.people.map((p, i) => `<button class="mp ${MED.who === p ? 'on' : ''}" data-act="medf:${esc(p)}">${esc(p)}${byWho[p] ? `<small>${medDur(byWho[p].xbox + byWho[p].yt + byWho[p].app)}</small>` : ''}</button>`).join('')}${unassigned ? `<button class="mp none ${MED.who === '_none' ? 'on' : ''}" data-act="medf:_none">Nieprzypisane<small>${unassigned}</small></button>` : ''}</div>`;
  const whoCard = d.people.length ? `<section class="card m-who"><div class="w-h">${ic('person', 18)}<span>Kto ile</span><button class="tag-btn" data-act="medm">${MED.manage ? 'Gotowe' : 'Osoby'}</button></div>
    ${d.people.map((p) => { const o = byWho[p]; const t = o ? o.xbox + o.yt + o.app : 0; return `<div class="mw"><b>${esc(p)}</b><span>${o ? `Xbox ${medDur(o.xbox)} · YouTube ${medDur(o.yt)}${o.app ? ' · apki ' + medDur(o.app) : ''}` : 'jeszcze nic nie przypisano'}</span><em>${t ? medDur(t) : '–'}</em>${MED.manage ? `<button class="mw-x" data-act="medx:${esc(p)}" aria-label="Usuń ${esc(p)}">${ic('x', 16)}</button>` : ''}</div>`; }).join('')}
    ${unassigned ? `<div class="mw dim"><b>Bez przypisania</b><span>${unassigned} ${plural(unassigned, 'sesja', 'sesje', 'sesji')}</span><em>${medDur(unSec)}</em></div>` : ''}
    ${MED.manage ? `<div class="mu-q"><input id="med-new" type="text" maxlength="24" enterkeyhint="done" autocomplete="off" placeholder="Dopisz osobę (imię)" aria-label="Nowa osoba"><button class="btn" data-act="meda">${ic('plus', 18)}Dodaj</button></div>` : ''}</section>` : '';
  // lista sesji, najnowsze u góry, pogrupowane po dniach
  MED.list = list.slice().sort((x, y) => y.start - x.start);
  let lastDay = ''; const rows = MED.list.map((s, i) => {
    const dk = medDayKey(s.start); const hd = dk !== lastDay ? `<div class="ms-day">${esc(medDayName(s.start))}</div>` : ''; lastDay = dk;
    const k = MED_KIND[s.kind] || MED_KIND.app;
    const pc = d.people.map((p, pi) => `<button class="mp sm ${(s.who || []).includes(p) ? 'on' : ''}" data-act="medp:${i}.${pi}" aria-pressed="${(s.who || []).includes(p)}">${esc(p)}</button>`).join('');
    return `${hd}<div class="ms k-${s.kind}"><div class="ms-i">${ic(k[1], 18)}</div><div class="ms-m"><div class="ms-t">${esc(s.title)}${s.live ? '<span class="live">teraz</span>' : ''}</div><div class="ms-s">${esc(k[0])}${s.sub ? ' · ' + esc(s.sub) : ''} · ${medHM(s.start)}-${s.live ? 'trwa' : medHM(s.end)}</div>${pc ? `<div class="ms-p">${pc}</div>` : ''}</div><div class="ms-d"><b>${medDur(s.dur)}</b><span>${medHM(s.start)}</span></div></div>`;
  }).join('');
  const sessions = `<section class="card m-list"><div class="w-h">${ic('film', 18)}<span>Sesje</span><span class="sub">${list.length} · razem ${medDur(sumAll)}</span></div>${chips}${rows || empty('Brak sesji.', 'film')}<p class="hint">Dotknij imienia pod sesją, żeby przypisać, kto grał albo oglądał. Można zaznaczyć kilka osób.</p></section>`;
  return `<div class="view media">${head}${tiles}
    <div class="m-grid"><div class="m-col">${chart}<section class="card m-rank"><div class="w-h">${ic('check', 18)}<span>Najczęściej</span><span class="sub">gry i filmy wg czasu</span></div>${rank}</section>${whoCard}</div>
    <div class="m-col">${sessions}</div></div></div>`;
}
function medLegend() { return `<div class="pet-leg"><span><i class="lg-x"></i>Xbox</span><span><i class="lg-y"></i>YouTube</span><span><i class="lg-a"></i>Inne aplikacje</span></div>`; }
function medSub(d) {
  const live = d.sessions.find((s) => s.live);
  return live ? `Teraz: <b>${esc(live.title)}</b> (${esc(MED_KIND[live.kind][0])}) od ${medHM(live.start)}` : (d.tv.length && d.tv[d.tv.length - 1][1] >= d.now - 120 ? 'Telewizor włączony' : 'Telewizor wyłączony');
}

// ==== src/48-pet.js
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

// ==== src/50-sheets.js
// ------------------------------------------------------------------ arkusze (od dołu na telefonie, okno na tablecie)
function openSheet(type, id) { S.sheet = { type, id: id || '' }; buzz(6); hideToast(); schedule(); }
function closeSheet() {
  if (!S.sheet) return;
  const el = $sheet.querySelector('.sheet');
  $sheet.classList.add('closing');
  setTimeout(() => { S.sheet = null; $sheet.classList.remove('closing'); if (el) el.style.transform = ''; schedule(); }, 230);
}
function sheetHtml() {
  if (!S.sheet || !S.loaded) return '';
  const s = S.sheet; let r = null;
  switch (s.type) {
    case 'light': r = shLight(s.id); break;
    case 'floor': r = shFloor(s.id); break;
    case 'gate': r = shGate(); break;
    case 'bell': r = shBell(s.id); break;
    case 'vac': r = shVac(); break;
    case 'xbox': r = shXbox(); break;
    case 'plug': r = shPlug(s.id); break;
    case 'music': r = shMusic(); break;
    case 'open': r = shOpen(); break;
    case 'washer': r = shWasher(); break;
    case 'away': case 'night': case 'film': r = shScene(s.type); break;
    case 'more': r = shMore(); break;
    case 'shot': r = shShot(s.id); break;
    case 'event': r = shEvent(s.id); break;
    default: r = null;
  }
  if (!r) return '';
  return `<div class="sh-back" data-act="closeSheet"></div><section class="sheet ${r.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(r.title)}" data-key="${esc(s.type + ':' + s.id)}">
    <div class="grab" data-grab aria-hidden="true"></div>
    <header class="sh-h" data-grab><div class="sh-tt">${r.icon ? `<span class="sh-ic ${r.iconOn ? 'on' : ''}">${ic(r.icon, 22)}</span>` : ''}<div><h2>${esc(r.title)}</h2>${r.sub ? `<p>${r.sub}</p>` : ''}</div></div><button class="sh-x" data-act="closeSheet" aria-label="Zamknij">${ic('x', 20)}</button></header>
    <div class="sh-b">${r.body}</div></section>`;
}
function areaNameOf(e) { const X = index(); const a = X.areaOf(e); return a && X.areas[a] ? X.areas[a].name : ''; }
function shLight(e) {
  if (!st(e)) return null;
  const on = sv(e) === 'on'; const b = brightness(e); const caps = lightCaps(e); const area = areaNameOf(e);
  let ct = '';
  if (caps.ct) {
    const mn = +(attr(e, 'min_color_temp_kelvin') || 2200); const mx = +(attr(e, 'max_color_temp_kelvin') || 6500); const k = +(attr(e, 'color_temp_kelvin') || (mn + mx) / 2);
    ct = `<div class="ctl"><span class="ctl-l">Barwa <b data-ctv>${Math.round(k / 100) * 100} K</b></span><div class="hslider ct" data-slider="ct" data-e="${esc(e)}" data-min="${mn}" data-max="${mx}" style="--v:${((k - mn) / (mx - mn) * 100).toFixed(1)}%" role="slider" aria-label="Barwa światła" aria-valuenow="${Math.round(k)}" tabindex="0"><i class="knob"></i></div><span class="ctl-e"><span>ciepła</span><span>zimna</span></span></div>`;
  }
  const sw2 = caps.color ? `<div class="ctl"><span class="ctl-l">Kolor</span><div class="swatches">${[[35, 55], [28, 85], [0, 80], [140, 70], [200, 80], [265, 60], [320, 65]].map(([h, sat]) => `<button class="swatch" style="--c:hsl(${h} ${sat}% 58%)" data-act="hs:${esc(e)}:${h},${sat}" aria-label="Kolor ${h}"></button>`).join('')}</div></div>` : '';
  const presets = caps.dim ? `<div class="ctl"><span class="ctl-l">Szybko</span><div class="presets">${[10, 30, 60, 100].map((p) => `<button class="preset ${on && Math.abs(b - p) < 3 ? 'on' : ''}" data-act="bri:${esc(e)}:${p}">${p}%</button>`).join('')}</div></div>` : '';
  const body = `<div class="ls" data-live>
    ${caps.dim ? `<div class="vslider ${on ? 'on' : ''}" data-slider="bri" data-e="${esc(e)}" style="--v:${on ? b : 0}%" role="slider" aria-label="Jasność" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${on ? b : 0}" tabindex="0"><i class="vfill"></i><span class="vl">${on ? b + '%' : 'Wył.'}</span><span class="vi">${ic(lightIcon(e), 30)}</span></div>`
      : `<button class="bigtoggle ${on ? 'on' : ''}" data-act="toggle" data-e="${esc(e)}" aria-pressed="${on}">${ic(lightIcon(e), 44)}<span>${on ? 'Włączone' : 'Wyłączone'}</span></button>`}
    <div class="ls-side">
      <button class="btn ${on ? '' : 'ghost'} wide" data-act="toggle" data-e="${esc(e)}">${ic('power', 18)}${on ? 'Wyłącz' : 'Włącz'}</button>
      ${presets}${ct}${sw2}
      <span class="sub">Ostatnia zmiana ${esc(rel(st(e).last_changed))}</span>
    </div></div>`;
  return { title: shortName(e, area), sub: esc(area || '') + (area ? ' · ' : '') + (ok(e) ? (on ? 'włączone' : 'wyłączone') : 'niedostępne'), icon: lightIcon(e), iconOn: on, body, cls: 'sh-light' };
}
function shFloor(fid) {
  const X = index(); const f = X.floorOf(fid) || { id: null, name: 'Dom' };
  const rooms = X.rooms.filter((r) => (f.id ? r.floor === f.id : true) && r.lights.length);
  const all = rooms.flatMap((r) => r.lights); const on = lightsOn(all);
  const t = floorTemp(f);
  const body = `${on.length ? `<button class="btn wide" data-act="offList:${esc(on.join(','))}">${ic('power', 18)}Wyłącz ${on.length} na piętrze</button>` : ''}
    ${rooms.map((r) => `<div class="sh-room"><div class="room-h"><div><h3>${esc(r.name)}</h3><span class="sub">${Number.isFinite(roomTemp(r)) ? f1(roomTemp(r)) + '°' : ''}</span></div></div><div class="tiles">${r.lights.map((e) => lightTile(e, r.name)).join('')}</div></div>`).join('') || empty('Na tym piętrze nie ma świateł.', 'bulb')}`;
  return { title: f.name, sub: `${on.length ? on.length + ' ' + plural(on.length, 'światło włączone', 'światła włączone', 'świateł włączonych') : 'światła wyłączone'}${Number.isFinite(t) ? ' · ' + f1(t) + '°' : ''}`, icon: 'home', body, cls: 'sh-wide' };
}
function gateCam() { const X = index(); return X.roles.camera || X.cameras[0] || null; }
function slideCtl(g) {
  const doOpen = !g.open || g.s === 'closing';
  return `<div class="slide ${doOpen ? '' : 'close'}" data-live><div class="slide-tr"><i class="slide-fill"></i><span class="slide-t">${doOpen ? 'Przesuń, aby otworzyć' : 'Przesuń, aby zamknąć'}</span></div>
    <button class="slide-k" data-act="slideKey" data-slider="slide" data-e="${esc(g.eid)}" data-do="${doOpen ? 'open' : 'close'}" aria-label="${doOpen ? 'Otwórz bramę' : 'Zamknij bramę'}">${ic(doOpen ? 'up' : 'down', 24)}</button></div>`;
}
function shGate() {
  const g = garage(); if (!g) return null;
  const cam = gateCam();
  const body = `${cam ? camTile(cam, true) : ''}
    <div class="gate-st"><span class="gdot ${g.open ? 'warn' : 'ok'}"></span><div><b>${esc(g.label)}</b><span class="sub">${g.last ? 'zmiana ' + esc(rel(g.last)) : ''}</span></div>
    ${g.moving ? `<button class="btn ghost" data-act="coverStop:${esc(g.eid)}">Zatrzymaj</button>` : ''}</div>
    ${g.okk ? slideCtl(g) : '<p class="muted">Sterowanie bramą jest teraz niedostępne.</p>'}
    ${g.occ ? `<div class="kv gar-kv"><div><span>W garażu</span><b class="${g.present ? 'acc' : ''}">${g.present === null ? 'czujnik nie odpowiada' : g.present ? 'ktoś jest' : 'nikogo'}</b></div>${g.occSince ? `<div><span>${g.present ? 'Od' : 'Pusto od'}</span><b>${esc(rel(g.occSince))}</b></div>` : ''}</div>` : ''}
    ${g.auto ? hSw(g.auto, 'Zamykaj automatycznie', g.mins ? 'Gdy brama jest otwarta, a w garażu nikogo nie ma przez ' + f1(num(g.mins), 0) + ' min - zamyka i daje znać na telefon i głośnik' : '') : ''}
    ${g.mins && g.auto && sv(g.auto) === 'on' ? hStep(g.mins, 'Zamknij po', 'Minuty bez nikogo w garażu', 0) : ''}`;
  return { title: 'Brama garażowa', sub: esc(g.label), icon: 'garage', iconOn: g.open, body, cls: 'sh-gate' };
}
// dzwonek: ostatnie zdjęcie z opisem AI, historia, kamera na żywo, próbny dzwonek
function shBell(sel) {
  const d = doorbell(); if (!d) return null;
  const cam = gateCam();
  const items = d.hist.length ? d.hist : (d.last ? [{ t: d.last, opis: d.opis, foto: d.foto }] : []);
  const cur = items.find((h) => sel && h.foto === sel) || items[0];
  const hero = cur ? `<figure class="bell-hero">${cur.foto ? `<img alt="Zdjęcie spod bramy, ${esc(rel(cur.t))}" src="${esc(cur.foto)}">` : `<div class="bell-nofoto">${ic('bell', 30)}<span>Bez zdjęcia</span></div>`}
      <figcaption><b>${esc(rel(cur.t))}</b><span>${esc(cur.opis && cur.opis !== 'Brak opisu' ? cur.opis : 'Brak opisu')}</span></figcaption></figure>` : '<p class="muted">Nikt jeszcze nie dzwonił.</p>';
  const kv = `<div class="kv"><div><span>Przycisk</span><b>${d.asleep ? 'śpi do naciśnięcia' : 'działa'}</b></div>${Number.isFinite(d.battery) ? `<div><span>Bateria</span><b class="${d.battery < 25 ? 'warnc' : ''}">${f1(d.battery, 0)}%</b></div>` : ''}${d.press ? `<div><span>Naciśnięty</span><b>${esc(rel(d.press))}</b></div>` : ''}</div>`;
  const btns = `<div class="row-btns">${cam ? `<button class="btn" data-act="camLive:${esc(cam)}">${ic('live', 18)}Kamera na żywo</button>` : ''}${d.script ? `<button class="btn ghost" data-act="bellTest">${ic('bell', 18)}${S.bellArm ? 'Na pewno? Zadzwoni w domu' : 'Zadzwoń próbnie'}</button>` : ''}</div>`;
  const list = items.length > 1 ? `<h3 class="sub-h">Historia</h3><div class="bell-list" role="list">${items.slice(0, 15).map((h) => `<button class="bell-h ${h === cur ? 'on' : ''}" role="listitem" data-act="sheet:bell:${esc(h.foto)}" ${h.foto ? '' : 'disabled'}>${h.foto ? `<img alt="" loading="lazy" src="${esc(h.foto)}">` : `<span class="bell-ph">${ic('bell', 18)}</span>`}<span><b>${esc(rel(h.t))}</b><i>${esc(h.opis && h.opis !== 'Brak opisu' ? h.opis : '')}</i></span></button>`).join('')}</div>` : '';
  return { title: d.ringing ? 'Ktoś dzwoni' : 'Dzwonek przy bramie', sub: d.last ? 'ostatnio ' + esc(rel(d.last)) : 'brak historii', icon: 'bell', iconOn: d.ringing, body: hero + kv + btns + list, cls: 'sh-wide sh-bell' };
}
function shOpen() {
  const all = index().contacts || []; if (!all.length) return null;
  const rows = all.map((e) => ({ e, name: contactName(e), on: sv(e) === 'on', bad: sv(e) === 'unavailable', t: st(e) && st(e).last_changed })).sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name, 'pl'));
  const n = rows.filter((x) => x.on).length;
  const body = `<div class="list">${rows.map((x) => `<div class="li"><span>${esc(x.name)}</span><b class="${x.on ? 'warnc' : x.bad ? 'badc' : ''}">${x.on ? 'otwarte · ' + esc(rel(x.t)) : x.bad ? 'nie odpowiada' : 'zamknięte'}</b></div>`).join('')}</div>`;
  return { title: n ? 'Otwarte: ' + n : 'Wszystko zamknięte', sub: 'drzwi i okna', icon: 'door', iconOn: !!n, body };
}
function shWasher() {
  const w = washer(); if (!w) return null; const hc = washerHC();
  const p = w.running ? (Number.isFinite(w.prog) ? w.prog : 50) : (w.done ? 100 : 0);
  const body = `<div class="wash-big">${ring(p, 150, 10)}<div class="wash-c"><b>${w.running ? (w.left !== null ? dur(w.left) : 'pierze') : esc(w.label)}</b><span class="sub">${w.running && Number.isFinite(w.prog) ? f1(w.prog, 0) + '% programu' : ''}</span></div></div>
    <div class="kv">${w.fin ? `<div><span>Koniec</span><b>${hhmm(w.fin)}</b></div>` : ''}<div><span>Stan</span><b>${esc(w.label)}</b></div>${w.since ? `<div><span>Od</span><b>${esc(rel(w.since))}</b></div>` : ''}${hc.door && ok(hc.door) ? `<div><span>Drzwi</span><b>${esc(DOOR_PL[sv(hc.door)] || sv(hc.door))}</b></div>` : ''}${hc.remote ? `<div><span>Zdalny start</span><b class="${sv(hc.remote) === 'on' ? '' : 'warnc'}">${sv(hc.remote) === 'on' ? 'włączony' : 'wyłączony na pralce'}</b></div>` : ''}</div>
    ${washBtns(w, hc, true)}
    ${hc.prog && ok(hc.prog) && !w.running ? `<h3 class="sub-h">Program</h3><div class="chips wrap">${(attr(hc.prog, 'options') || []).map((o) => `<button class="chip ${o === sv(hc.prog) ? 'on' : ''}" data-act="opt:${esc(hc.prog)}:${esc(o)}" aria-pressed="${o === sv(hc.prog)}">${esc(o)}</button>`).join('')}</div>` : (hc.prog && ok(hc.prog) ? `<p class="muted">Program: ${esc(sv(hc.prog))}</p>` : '')}
    ${hc.lock && ok(hc.lock) ? hRow('Blokada przed dziećmi', '', sw(sv(hc.lock) === 'on', 'tgl:' + hc.lock, 'Blokada przed dziećmi')) : ''}`;
  return { title: 'Pralka', sub: w.running ? 'pierze' : esc(w.label), icon: 'wash', iconOn: w.running, body };
}
function shScene(kind) {
  const X = index(); const [, label, icon, scene] = scenes().find((x) => x[0] === kind);
  const g = garage(); const w = washer();
  const top = X.floors[0];
  const lightsAll = lightsOn();
  const lightsNight = X.floors.length > 1 ? lightsOn(X.floors.slice(1).flatMap((f) => lightsByFloor(f))) : lightsAll;
  const L = kind === 'night' ? lightsNight : lightsAll;
  const rows = [];
  if (kind !== 'film') {
    rows.push(`<div class="chk ${L.length ? '' : 'done'}"><span class="chk-i">${ic(L.length ? 'bulb' : 'check', 20)}</span><div><b>${kind === 'night' && X.floors.length > 1 ? 'Światła na dole' : 'Światła'}</b><span class="sub">${L.length ? L.length + ' ' + plural(L.length, 'włączone', 'włączone', 'włączonych') + ': ' + esc(L.slice(0, 3).map((e) => fname(e)).join(', ')) + (L.length > 3 ? '…' : '') : 'wyłączone'}</span></div>${L.length ? `<button class="btn ghost sm" data-act="offList:${esc(L.join(','))}">Wyłącz</button>` : ''}</div>`);
    if (g) rows.push(`<div class="chk ${g.open ? 'warn' : 'done'}"><span class="chk-i">${ic(g.open ? 'garage' : 'check', 20)}</span><div><b>Brama</b><span class="sub">${esc(g.label.toLowerCase())}</span></div>${g.open ? `<button class="btn ghost sm" data-act="coverClose:${esc(g.eid)}">Zamknij</button>` : ''}</div>`);
    if (w && w.running) rows.push(`<div class="chk info"><span class="chk-i">${ic('wash', 20)}</span><div><b>Pralka pierze</b><span class="sub">${w.fin ? 'skończy o ' + hhmm(w.fin) : esc(w.label)}</span></div></div>`);
  }
  if (kind === 'night') {
    const sc = school(); const tom = new Date(); tom.setDate(tom.getDate() + 1);
    sc.kids.forEach((k) => {
      const d = k.isToday ? null : k.day;
      if (d && d.count) rows.push(`<div class="chk info"><span class="chk-i">${ic('school', 20)}</span><div><b>${esc(k.name)} · ${esc(d.label || 'jutro')} ${esc(d.start)}-${esc(d.end)}</b><span class="sub">${k.exams[0] && k.exams[0].days_left <= 1 ? esc(k.exams[0].title || k.exams[0].kind) + ' · ' : ''}${k.pack.length ? 'spakuj: ' + esc(k.pack.slice(0, 4).join(', ')) + (k.pack.length > 4 ? '…' : '') : ''}</span></div></div>`);
    });
    const t = heatTarget(); if (t) rows.push(`<div class="chk info"><span class="chk-i">${ic('therm', 20)}</span><div><b>Ogrzewanie</b><span class="sub">cel ${f1(t.val)}° · teraz ${f1(houseTemp().t)}°</span></div></div>`);
  }
  const need = (L.length ? 1 : 0) + (g && g.open && kind !== 'film' ? 1 : 0);
  const primary = scene ? `<button class="btn wide" data-act="run:${esc(scene)}">${ic('sparkle', 18)}Uruchom: ${esc(fname(scene))}</button>`
    : kind === 'film' ? '<p class="muted">Brak sceny „Film”. Administrator może ją wskazać w Ustawieniach.</p>'
      : need ? `<button class="btn wide" data-act="doAll:${kind}">${ic('check', 18)}${kind === 'night' ? 'Wyłącz światła i zamknij bramę' : 'Wyłącz wszystko i zamknij bramę'}</button>` : '<p class="okc center">Wszystko gotowe.</p>';
  return { title: label, sub: kind === 'away' ? 'Sprawdź dom przed wyjściem' : kind === 'night' ? 'Dom na noc' : 'Scena', icon, body: `<div class="chks">${rows.join('')}</div>${primary}` };
}
function shMore() {
  const items = VIEWS.filter((v) => !['home', 'cams', 'lights', 'climate'].includes(v[0]) && (!v[3] || S.me.admin));
  return { title: 'Więcej', body: `<div class="menu">${items.map(([v, label, icon]) => `<button class="mi ${S.view === v ? 'on' : ''}" data-act="go:${v}"><span class="mi-i">${ic(icon, 22)}</span><span>${esc(label)}</span>${v === 'school' && school().unread > 0 ? '<i class="badge"></i>' : ''}${ic('right', 18)}</button>`).join('')}</div>` };
}
function shShot(file) {
  const s = (S.shots || []).find((x) => x.file === file); if (!s) return null;
  const url = s.url || API.shotUrl(s.file);
  const body = `${s.video ? `<video class="shot-big" controls playsinline preload="metadata" poster="${esc(s.thumb || '')}" src="${esc(url)}"></video>` : `<img class="shot-big" alt="Zrzut z kamery ${esc(camName('camera.' + s.camera))}" src="${esc(url)}">`}
    <div class="row-btns"><button class="btn" data-act="shareShot:${esc(file)}">${ic('share', 18)}Udostępnij</button><button class="btn ghost" data-act="openShot:${esc(file)}">${ic('expand', 18)}Otwórz</button><button class="btn ghost danger" data-act="delShot:${esc(file)}">${ic('trash', 18)}${S.delArm === file ? 'Na pewno usunąć?' : 'Usuń'}</button></div>`;
  return { title: s.title || camName('camera.' + s.camera), sub: esc(new Date(s.ts * 1000).toLocaleString('pl-PL')) + (s.crop ? ' · przybliżony kadr' : ''), icon: 'images', body, cls: 'sh-wide' };
}
function shEvent(id) {
  const ev = (S.events || []).find((x) => String(x.id) === String(id)); if (!ev) return null;
  const clip = API.eventClip(ev);
  const body = `${clip ? `<video class="shot-big" controls playsinline preload="metadata" poster="${esc(API.eventSnap(ev))}" src="${esc(clip)}"></video>` : `<img class="shot-big" alt="" src="${esc(API.eventSnap(ev))}">`}
    <div class="kv"><div><span>Obiekt</span><b>${esc(OBJ[ev.label] || ev.label)}</b></div><div><span>Pewność</span><b>${Number.isFinite(ev.score) ? Math.round(ev.score * 100) + '%' : '–'}</b></div><div><span>Kiedy</span><b>${esc(rel(ev.start * 1000))}</b></div>${ev.end ? `<div><span>Trwało</span><b>${Math.max(1, Math.round(ev.end - ev.start))} s</b></div>` : ''}</div>
    <button class="btn wide" data-act="camLive:${esc(camOfEvent(ev))}">${ic('live', 18)}Kamera na żywo</button>`;
  return { title: (OBJ[ev.label] || ev.label).replace(/^./, (x) => x.toUpperCase()) + ' · ' + camName(camOfEvent(ev)), sub: esc(new Date(ev.start * 1000).toLocaleString('pl-PL')) + (ev.zones && ev.zones.length ? ' · ' + esc(ev.zones.join(', ')) : ''), icon: 'walk', body, cls: 'sh-wide' };
}

// ------------------------------------------------------------------ akcje
function optimistic(e, state, attrs) {
  const p = S.states[e]; if (!p) return null;
  if (!S.opt[e]) S.opt[e] = { prev: p, t: Date.now() }; else S.opt[e].t = Date.now();
  S.states[e] = { ...p, state, attributes: { ...p.attributes, ...(attrs || {}) }, last_changed: new Date().toISOString() };
  return p;
}
function svcDomain(e) { const d = dom(e); return ['light', 'switch', 'fan', 'input_boolean', 'automation', 'cover', 'scene', 'script'].includes(d) ? d : 'homeassistant'; }
function toggleEntity(e) {
  if (!ok(e)) return;
  const on = sv(e) === 'on'; const prev = optimistic(e, on ? 'off' : 'on');
  buzz(); schedule();
  call(svcDomain(e), on ? 'turn_off' : 'turn_on', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } });
}
function turnOffList(list, msg) {
  list = list.filter((e) => sv(e) === 'on'); if (!list.length) return;
  const prev = list.map((e) => [e, dom(e) === 'light' ? attr(e, 'brightness') : null]);
  list.forEach((e) => optimistic(e, 'off')); buzz(12); schedule();
  const byDom = {}; list.forEach((e) => { const d = svcDomain(e); (byDom[d] = byDom[d] || []).push(e); });
  Object.entries(byDom).forEach(([d, ids]) => call(d, 'turn_off', { entity_id: ids }));
  toast(msg || ('Wyłączono ' + list.length + ' ' + plural(list.length, 'światło', 'światła', 'świateł')), {
    icon: 'bulb',
    undo: () => { prev.forEach(([e, b]) => { optimistic(e, 'on'); if (dom(e) === 'light' && b) call('light', 'turn_on', { entity_id: e, brightness: b }); else call(svcDomain(e), 'turn_on', { entity_id: e }); }); schedule(); toast('Przywrócono'); },
  });
}
function setBri(e, pct) {
  pct = Math.round(pct);
  if (pct <= 0) { optimistic(e, 'off'); call('light', 'turn_off', { entity_id: e }); } else { optimistic(e, 'on', { brightness: Math.round(pct * 2.55) }); call('light', 'turn_on', { entity_id: e, brightness_pct: pct }); }
  schedule();
}
function coverDo(e, what) {
  const prev = optimistic(e, what === 'open' ? 'opening' : 'closing'); schedule(); buzz(25);
  call('cover', what === 'open' ? 'open_cover' : 'close_cover', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } else toast(what === 'open' ? 'Brama się otwiera' : 'Brama się zamyka', { icon: 'garage' }); });
}
async function shareShot(s) {
  if (API.demo) { toast('W podglądzie udostępnianie jest wyłączone. W HA zadziała.', { icon: 'info' }); return; }
  const url = s.url || API.shotUrl(s.file);
  const name = (s.file || 'zrzut.jpg').split('/').pop();
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Zrzut z kamery' }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast('Pobrano ' + name, { icon: 'images' });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    window.open(url, '_blank');
  }
}
const ACT = {
  show: (a) => Show.trigger(a),
  go: (v) => { if (S.sheet) closeSheet(); go(v); },
  closeSheet: () => closeSheet(),
  sheet: (a) => { const [t, ...rest] = a.split(':'); openSheet(t, rest.join(':')); },
  toggle: (_, el) => toggleEntity(el.dataset.e),
  allOff: () => turnOffList(lightsOn()),
  offList: (a) => turnOffList(a.split(',')),
  room: (id) => { const r = index().rooms.find((x) => x.id === id); if (!r) return; const on = lightsOn(r.lights); if (on.length) turnOffList(on); else { r.lights.forEach((e) => optimistic(e, 'on')); const byDom = {}; r.lights.forEach((e) => { const d = svcDomain(e); (byDom[d] = byDom[d] || []).push(e); }); Object.entries(byDom).forEach(([d, ids]) => call(d, 'turn_on', { entity_id: ids })); schedule(); } },
  floor: (id) => openSheet('floor', id),
  gate: () => openSheet('gate'),
  num: (a) => {
    const i = a.lastIndexOf(':'); const e = a.slice(0, i); const d = +a.slice(i + 1); if (!S.states[e]) return;
    const step = +(attr(e, 'step') ?? 1); const mn = +(attr(e, 'min') ?? -1e9); const mx = +(attr(e, 'max') ?? 1e9); const cur = num(e); if (!Number.isFinite(cur)) return;
    const v = +clamp(Math.round((cur + d * step) / step) * step, mn, mx).toFixed(3);
    optimistic(e, String(v)); schedule(); buzz(5);
    S.numT = S.numT || {}; clearTimeout(S.numT[e]); S.numT[e] = setTimeout(() => call(dom(e) === 'number' ? 'number' : 'input_number', 'set_value', { entity_id: e, value: v }), 700);
  },
  opt: (a) => { const i = a.indexOf(':'); const e = a.slice(0, i); const o = a.slice(i + 1); if (!S.states[e]) return; const prev = optimistic(e, o); schedule(); buzz(6);
    call(dom(e) === 'input_select' ? 'input_select' : 'select', 'select_option', { entity_id: e, option: o }).then((r) => { if (r && !r.success && prev) { S.states[e] = prev; schedule(); } }); },
  tgl: (e) => toggleEntity(e),
  press: (e) => { call('button', 'press', { entity_id: e }); buzz(8); toast('Wysłane do urządzenia', { icon: 'check' }); },
  run: (e) => { call('script', 'turn_on', { entity_id: e }); buzz(8); toast('Uruchamiam', { icon: 'play' }); },
  vac: (cmd) => { const e = vacuumMain(); if (!e) return; call('vacuum', cmd, { entity_id: e }); buzz(8); toast({ start: 'Odkurzacz rusza', pause: 'Odkurzacz: pauza', return_to_base: 'Odkurzacz wraca do bazy', locate: 'Odkurzacz daje sygnał' }[cmd] || 'Wysłane', { icon: 'robot' }); },
  tm: (a) => {
    const i = a.lastIndexOf(':'); const e = a.slice(0, i); const d = +a.slice(i + 1); if (!S.states[e]) return;
    const [hh, mm] = String(sv(e)).split(':').map((x) => parseInt(x, 10) || 0);
    const t = (((hh * 60 + mm + d) % 1440) + 1440) % 1440; const v = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + ':00';
    optimistic(e, v); schedule(); buzz(5);
    S.numT = S.numT || {}; clearTimeout(S.numT[e]); S.numT[e] = setTimeout(() => call('input_datetime', 'set_datetime', { entity_id: e, time: v }), 700);
  },
  mp: (svc) => {
    const x = xbox(); if (!x) return; buzz(6);
    if (svc === 'mute') { call('media_player', 'volume_mute', { entity_id: x.mp, is_volume_muted: !x.muted }); optimistic(x.mp, sv(x.mp), { is_volume_muted: !x.muted }); schedule(); return; }
    if (svc === 'turn_on' || svc === 'turn_off') { optimistic(x.mp, svc === 'turn_on' ? 'on' : 'off'); schedule(); toast(svc === 'turn_on' ? 'Włączam Xboxa' : 'Wyłączam Xboxa', { icon: 'game' }); }
    call('media_player', svc, { entity_id: x.mp });
  },
  fan: (s) => { const e = vacuumMain(); if (!e) return; optimistic(e, sv(e), { fan_speed: s }); schedule(); call('vacuum', 'set_fan_speed', { entity_id: e, fan_speed: s }); },
  vol: (v) => {
    const e = 'input_number.glosnosc_glosnika'; if (!S.states[e]) return;
    S.states[e] = { ...S.states[e], state: String(+v) }; schedule();
    call('input_number', 'set_value', { entity_id: e, value: +v });
  },
  volTest: () => { call('script', 'turn_on', { entity_id: 'script.glosnik_test' }); toast('Głośnik mówi komunikat testowy', { icon: 'speaker' }); },
  bellTest: () => {
    const d = doorbell(); if (!d || !d.script) return;
    if (!S.bellArm) { S.bellArm = true; clearTimeout(S.bellArmT); S.bellArmT = setTimeout(() => { S.bellArm = false; schedule(); }, 4000); schedule(); return; }
    S.bellArm = false; clearTimeout(S.bellArmT); call('script', 'turn_on', { entity_id: d.script }); toast('Dzwonię próbnie', { icon: 'bell' });
  },
  washer: () => openSheet('washer'),
  cam: (_, el) => Viewer.open(el.dataset.e),
  camLive: (e) => { closeSheet(); Viewer.open(e); },
  tgt: (d) => { const t = heatTarget(); if (t && Number.isFinite(t.val)) { setTarget(t.val + (+d) * t.step); buzz(5); } },
  mode: (o) => { const e = index().roles.heat_mode; if (!e) return; const prev = optimistic(e, o); schedule(); call('input_select', 'select_option', { entity_id: e, option: o }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } }); },
  lfloor: (f) => { S.lightFloor = f; LS.set('lfloor', f); schedule(); },
  school: (t) => { S.schoolTab = t; LS.set('schoolTab', t); if (S.sheet) closeSheet(); go('school'); },
  mus: (cmd) => musCmd(cmd),
  mustab: (t) => { S.mus.tab = t; LS.set('musTab', t); schedule(); },
  musplay: (a) => musPlay(a),
  musq: () => musSearch(),
  musradio: () => musRadio(),
  musvol: (v) => musVol(+v),
  musout: (e) => musOut(e),
  medr: (v) => { MED.range = v; LS.set('medRange', v); MED.data = null; MED.who = ''; medLoad(true); schedule(); },
  medf: (v) => { MED.who = v; schedule(); },
  medp: (v) => { const [i, p] = v.split('.'); medToggle(+i, +p); },
  medm: () => { MED.manage = !MED.manage; schedule(); },
  meda: () => medAddPerson(),
  medx: (n) => { if (MED.data) medPeople(MED.data.people.filter((p) => p !== n)); },
  petr: (v) => { PET.range = v; LS.set('petRange', v); PET.data = null; petLoad(true); schedule(); },
  ptzpre: (n) => petPtz('preset_' + n),
  musbt: (v) => musBt(v),
  spkunlock: () => { setTimeout(() => { schedule(); toast('Dźwięk na tym ekranie włączony', { icon: 'speaker' }); }, 300); },
  muslast: () => musLastPlay(),
  stab: (t) => { S.schoolTab = t; LS.set('schoolTab', t); schedule(); },
  sday: (d) => { S.schoolDay = d; schedule(); },
  msgt: (id) => { S.msgOpen = S.msgOpen || {}; S.msgOpen[id] = !S.msgOpen[id]; schedule(); },
  autoToggle: (e) => { const on = sv(e) === 'on'; const prev = optimistic(e, on ? 'off' : 'on'); schedule(); call('automation', on ? 'turn_off' : 'turn_on', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } else toast((on ? 'Wyłączono: ' : 'Włączono: ') + fname(e)); }); },
  theme: (t) => { S.dev.theme = t; LS.set('theme', t); schedule(); },
  dev: (k) => { if (k === 'spk') { S.dev.spk = spkOn() ? '0' : '1'; LS.set('spk', S.dev.spk); if (S.dev.spk === '1') spkStart(true); else spkStop(); schedule(); return; } S.dev[k] = !S.dev[k]; LS.set(k, S.dev[k] ? '1' : '0'); if (k === 'kiosk') { ['saver', 'gate', 'dim'].forEach((x) => { S.dev[x] = S.dev.kiosk; LS.set(x, S.dev.kiosk ? '1' : '0'); }); } schedule(); },
  saverMin: (m) => { S.dev.saverMin = +m; LS.set('saverMin', m); schedule(); },
  saverNow: () => setTimeout(() => Saver.show(), 300),
  gateTest: () => { const c = gateCam(); if (c) Viewer.open(c, { alert: 'Test alertu' }); },
  saveRoles: async () => {
    const map = {}; document.querySelectorAll('select[data-role]').forEach((s) => { if (s.value) map[s.dataset.role] = s.value; });
    try { await API.saveSettings({ map }); toast('Zapisano dla wszystkich ekranów', { icon: 'check' }); } catch (e) { toast('Nie udało się zapisać'); }
  },
  event: (id) => openSheet('event', id),
  shot: (f) => { S.delArm = null; openSheet('shot', f); },
  shareShot: (f) => { const s = (S.shots || []).find((x) => x.file === f); if (s) shareShot(s); },
  openShot: (f) => { if (API.demo) { toast('W podglądzie otwieranie jest wyłączone. W HA zadziała.', { icon: 'info' }); return; } const s = (S.shots || []).find((x) => x.file === f); if (s) window.open(s.url || API.shotUrl(s.file), '_blank'); },
  delShot: async (f) => {
    if (S.delArm !== f) { S.delArm = f; schedule(); setTimeout(() => { if (S.delArm === f) { S.delArm = null; schedule(); } }, 4000); return; }
    try { await API.delShot(f); S.shots = (S.shots || []).filter((x) => x.file !== f); S.delArm = null; closeSheet(); toast('Usunięto zrzut'); } catch (e) { toast('Nie udało się usunąć'); }
  },
  undo: () => { const u = toastUndo; hideToast(); toastUndo = null; if (u) u(); },
  toastAct: () => { const t = document.getElementById('toast'); const f = t.toastAction; hideToast(); if (f) f(); },
  hs: (a) => { const i = a.lastIndexOf(':'); const e = a.slice(0, i); const [h, s2] = a.slice(i + 1).split(',').map(Number); optimistic(e, 'on', { hs_color: [h, s2] }); call('light', 'turn_on', { entity_id: e, hs_color: [h, s2] }); schedule(); buzz(); },
  bri: (a) => { const i = a.lastIndexOf(':'); setBri(a.slice(0, i), +a.slice(i + 1)); buzz(); },
  run: (e) => { call(dom(e), 'turn_on', { entity_id: e }).then((r) => { if (r.success) { toast('Gotowe: ' + fname(e), { icon: 'sparkle' }); closeSheet(); } }); },
  doAll: (kind) => {
    const X = index(); const L = kind === 'night' && X.floors.length > 1 ? lightsOn(X.floors.slice(1).flatMap((f) => lightsByFloor(f))) : lightsOn();
    if (L.length) turnOffList(L); const g = garage(); if (g && g.open) coverDo(g.eid, 'close');
    closeSheet();
  },
  coverClose: (e) => coverDo(e, 'close'),
  slideKey: (_, el, ev) => { if (ev.detail === 0) coverDo(el.dataset.e, el.dataset.do); },
  coverStop: (e) => { call('cover', 'stop_cover', { entity_id: e }); buzz(20); },
};

// ==== src/55-input.js
// ------------------------------------------------------------------ dotyk: kliknięcia, przytrzymanie, suwaki, przeciąganie arkusza
function onClick(ev) {
  if (Date.now() - S.held < 650) { ev.preventDefault(); ev.stopPropagation(); return; }
  const el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
  if (el.closest('[data-stop]') && el.hasAttribute('data-stop')) return;
  const a = el.dataset.act; const i = a.indexOf(':');
  const name = i < 0 ? a : a.slice(0, i); const arg = i < 0 ? '' : a.slice(i + 1);
  const f = ACT[name]; if (!f) return;
  ev.preventDefault(); ev.stopPropagation();
  SFX.play(name === 'go' ? 'nav' : 'tap');
  f(arg, el, ev);
}
let holdT = 0; let holdStart = null;
function onDown(ev) {
  S.lastInput = Date.now();
  const sl = ev.target.closest('[data-slider]');
  if (sl) { startSlider(sl, ev); return; }
  const gr = ev.target.closest('[data-grab]');
  if (gr && !ev.target.closest('button') && !document.documentElement.classList.contains('wide')) { startSheetDrag(gr, ev); return; }
  const h = ev.target.closest('[data-hold]');
  if (h && !h.disabled) {
    holdStart = { x: ev.clientX, y: ev.clientY, el: h };
    clearTimeout(holdT);
    holdT = setTimeout(() => { if (!holdStart) return; S.held = Date.now(); h.classList.add('held'); setTimeout(() => h.classList.remove('held'), 300); buzz(18); openSheet(h.dataset.hold, h.dataset.e); holdStart = null; }, 460);
  }
}
function onMove(ev) {
  if (holdStart && Math.hypot(ev.clientX - holdStart.x, ev.clientY - holdStart.y) > 10) { clearTimeout(holdT); holdStart = null; }
  if (S.drag) S.drag.move(ev);
  const ch = ev.target.closest && ev.target.closest('svg[data-chart]');
  if (ch) chartHover(ch, ev);
}
function onUp(ev) {
  clearTimeout(holdT); holdStart = null;
  if (S.drag) { const d = S.drag; S.drag = null; d.up(ev); }
}
function startSlider(el, ev) {
  ev.preventDefault();
  const kind = el.dataset.slider; const e = el.dataset.e;
  try { el.setPointerCapture(ev.pointerId); } catch (x) { /* stary przeglądarka */ }
  const r = el.getBoundingClientRect();
  let last = 0; let val = null; let moved = false;
  if (kind === 'bri') {
    const set = (cy) => { val = clamp(Math.round((r.bottom - cy) / r.height * 100), 0, 100); el.style.setProperty('--v', val + '%'); el.classList.toggle('on', val > 0); const l = el.querySelector('.vl'); if (l) l.textContent = val ? val + '%' : 'Wył.'; el.setAttribute('aria-valuenow', val); };
    set(ev.clientY);
    S.drag = { el, move(m) { moved = true; set(m.clientY); if (Date.now() - last > 320) { last = Date.now(); setBriQuiet(e, val); } }, up() { setBri(e, val); buzz(6); } };
  } else if (kind === 'ct') {
    const mn = +el.dataset.min; const mx = +el.dataset.max;
    const set = (cx) => { const f = clamp((cx - r.left) / r.width, 0, 1); val = Math.round((mn + f * (mx - mn)) / 50) * 50; el.style.setProperty('--v', (f * 100).toFixed(1) + '%'); const l = el.closest('.ctl').querySelector('[data-ctv]'); if (l) l.textContent = val + ' K'; };
    set(ev.clientX);
    S.drag = { el, move(m) { set(m.clientX); }, up() { optimistic(e, 'on', { color_temp_kelvin: val }); call('light', 'turn_on', { entity_id: e, color_temp_kelvin: val }); buzz(6); schedule(); } };
  } else if (kind === 'dial') {
    const t = heatTarget(); if (!t) return;
    const wrap = el.closest('.dial-wrap');
    const set = (cx, cy) => {
      const rr = el.getBoundingClientRect(); const x = cx - (rr.left + rr.width / 2); const y = cy - (rr.top + rr.height / 2);
      let a = Math.atan2(y, x) * 180 / Math.PI; let rel2 = (a - 135 + 720) % 360; if (rel2 > 270) rel2 = rel2 > 315 ? 0 : 270;
      const v = clamp(Math.round((t.min + rel2 / 270 * (t.max - t.min)) / t.step) * t.step, t.min, t.max);
      if (v === val) return; val = v; buzz(4);
      if (t.kind === 'input') S.states[t.eid] = { ...S.states[t.eid], state: String(v) }; else S.states[t.eid] = { ...S.states[t.eid], attributes: { ...S.states[t.eid].attributes, temperature: v } };
      TPL.innerHTML = dial({ ...t, val: v }, houseTemp().t, parseInt(wrap.style.getPropertyValue('--size'), 10) || 300);
      const nw = TPL.content.firstElementChild; S.bypass = true; morph(wrap, nw); S.bypass = false;
    };
    set(ev.clientX, ev.clientY);
    S.drag = { el, move(m) { moved = true; set(m.clientX, m.clientY); }, up() { if (val !== null) setTarget(val, true); } };
  } else if (kind === 'slide') {
    const track = el.parentElement; const tr = track.getBoundingClientRect(); const kr = el.getBoundingClientRect();
    const max = tr.width - kr.width - 8; const x0 = ev.clientX; let off = 0;
    const fill = track.querySelector('.slide-fill');
    el.style.transition = 'none'; if (fill) fill.style.transition = 'none';
    const k = S.scale || 1; const max2 = max / k;
    const set = (cx) => { off = clamp((cx - x0) / k, 0, max2); el.style.transform = `translateX(${off}px)`; if (fill) fill.style.width = (off + kr.width + 4) + 'px'; track.style.setProperty('--p', (off / max2).toFixed(2)); };
    S.drag = {
      el, move(m) { moved = true; set(m.clientX); },
      up(u) {
        el.style.transition = ''; if (fill) fill.style.transition = '';
        if (off > max2 * 0.86) {
          el.style.transform = `translateX(${max2}px)`; S.held = Date.now();
          coverDo(e, el.dataset.do);
          setTimeout(() => { el.style.transform = ''; if (fill) fill.style.width = ''; track.style.setProperty('--p', 0); }, 1400);
        } else {
          el.style.transform = ''; if (fill) fill.style.width = ''; track.style.setProperty('--p', 0);
          if (!moved || off < 6) { track.classList.remove('nudge'); void track.offsetWidth; track.classList.add('nudge'); }
        }
      },
    };
  }
}
let briQuietT = 0;
function setBriQuiet(e, pct) {
  clearTimeout(briQuietT);
  if (pct > 0) call('light', 'turn_on', { entity_id: e, brightness_pct: pct }, true);
}
function startSheetDrag(gr, ev) {
  const sh = gr.closest('.sheet'); if (!sh) return;
  const y0 = ev.clientY; let dy = 0; const t0 = Date.now();
  sh.style.transition = 'none';
  S.drag = {
    el: sh,
    move(m) { dy = Math.max(0, (m.clientY - y0) / (S.scale || 1)); sh.style.transform = `translateY(${dy}px)`; },
    up() { sh.style.transition = ''; const fast = dy > 40 && Date.now() - t0 < 250; if (dy > 120 || fast) { sh.style.transform = 'translateY(100%)'; closeSheet(); } else sh.style.transform = ''; },
  };
}
function onKey(ev) {
  S.lastInput = Date.now();
  if (Saver.on) { Saver.hide(); ev.preventDefault(); return; }
  if (Viewer.el) { Viewer.key(ev); return; }
  if (ev.key === 'Escape' && S.sheet) { closeSheet(); return; }
  const t = ev.target;
  if (t && t.getAttribute && t.getAttribute('role') === 'slider' && t.dataset.slider === 'dial' && (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft')) {
    ev.preventDefault(); ACT.tgt(ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 1 : -1);
  }
  if (t && t.dataset && t.dataset.slider === 'bri' && /Arrow/.test(ev.key)) { ev.preventDefault(); const e = t.dataset.e; setBri(e, clamp(brightness(e) + (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 10 : -10), 0, 100)); }
}

// ==== src/60-viewer.js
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
        <div class="v-title"><b></b><span class="v-sub"><span class="v-live"><i></i><span>ŁĄCZĘ</span></span><span class="v-clock"></span><span class="v-temp"></span></span></div>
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
    const vt = el.querySelector('.v-temp'); if (vt) vt.textContent = camOutdoor(eid) && Number.isFinite(outside()) ? ' · ' + f1(outside(), 0) + '° na zewnątrz' : '';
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
    box.innerHTML = ptzRing('dark');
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

// ==== src/70-saver.js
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

// ==== src/80-live.js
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

// ==== src/85-crt.js
// ------------------------------------------------------------------ styl Kineskop: ekran w obudowie telewizora, zielony fosfor, rybie oko
// Na szerokim ekranie panel siedzi w szybie telewizora (obraz tv.webp przycięty do brzegów strony).
// Rybie oko to filtr SVG (mapa przesunięć) na całym ekranie; linie obrazu i winieta wyginają się razem z treścią.
// Dwa telewizory do wyboru w Ustawieniach. hole: szyba (obszar treści), view: fragment obrazu, który ma być zawsze widoczny (np. z logo esper).
const TVS = {
  wall: { img: 'tv-wall.webp', w: 2560, h: 1600, hole: { x: 472, y: 366, w: 1102, h: 804 }, view: { x: 236, y: 262, w: 1990, h: 1312 }, ins: 0.004, rad: '4.8% / 6.6%' },
  esper: { img: 'tv.webp', w: 1912, h: 1406, hole: { x: 204, y: 243, w: 1046, h: 805 }, view: { x: 0, y: 214, w: 1912, h: 1180 }, ins: 0.012, rad: '2.2% / 3%' },
};
const FISH = { 1: 0.08, 2: 0.16 };  // siła wybrzuszenia: lekkie, mocne
let crtKey = '';
function crtDefs() {
  const tv = TVS[S.dev.tv] || TVS.wall; const lvl = S.dev.fish;
  const key = S.dev.tv + '|' + lvl; if (key === crtKey) return; crtKey = key;
  const html = document.documentElement;
  html.style.setProperty('--tv-img', `url("${(window.DOM_TVS || {})[S.dev.tv] || tv.img}")`);
  html.style.setProperty('--tv-rad', tv.rad);
  if (!lvl) return;
  // wypukła szyba jak w kineskopie: środek obrazu zostaje prosty i ostry, wygina się tylko pas przy brzegach.
  // Przy brzegach obraz jest lekko ściśnięty do środka, rogi mocniej niż środki krawędzi, więc kontur obrazu jest beczkowaty,
  // a ramki kart pozostają symetryczne względem środka ekranu.
  const n = 256; const cv = document.createElement('canvas'); cv.width = n; cv.height = n;
  const g = cv.getContext('2d'); const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / (n - 1) * 2 - 1; const v = y / (n - 1) * 2 - 1;
      const t = Math.min(1, Math.max(0, (Math.hypot(u, v) - 0.5) / 0.9)); const k = t * t;
      const i = (y * n + x) * 4;
      img.data[i] = Math.round(128 + 127 * u * k); img.data[i + 1] = Math.round(128 + 127 * v * k); img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  let svg = document.getElementById('crt-defs');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('id', 'crt-defs'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    html.appendChild(svg);
  }
  svg.innerHTML = `<filter id="fisheye" x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
    <feImage href="${cv.toDataURL('image/png')}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/>
    <feDisplacementMap in="SourceGraphic" in2="m" scale="${FISH[lvl] || FISH[1]}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
}
function crtLayout() {
  const html = document.documentElement; const b = document.body;
  const on = S.dev.style === 'crt';
  html.classList.toggle('crt', on);
  html.classList.toggle('fish', on && S.dev.fish > 0);
  if (!on) { S.scale = 1; if (b.style.length) b.removeAttribute('style'); html.classList.remove('crt-tv'); html.style.removeProperty('--vw'); html.style.removeProperty('--vh'); return; }
  crtDefs();
  const W = innerWidth; const H = innerHeight;
  const wide = W >= 900 && W / H >= 1.12;
  html.classList.toggle('crt-tv', wide);
  let x; let y; let w; let h; let z = 1;
  if (wide) {
    const T = TVS[S.dev.tv] || TVS.wall; const V = T.view;
    // największa skala, przy której cały pas „view” (szyba i logo) mieści się w oknie; reszta obrazu może wyjść poza brzegi
    const s = Math.min(W / V.w, H / V.h);
    const iw = T.w * s; const ih = T.h * s;
    const fit = (len, img, c) => (img >= len ? clamp(len / 2 - c * s, len - img, 0) : (len - img) / 2);
    const ox = fit(W, iw, V.x + V.w / 2); const oy = fit(H, ih, V.y + V.h / 2);
    html.style.setProperty('--tv-x', ox.toFixed(1) + 'px'); html.style.setProperty('--tv-y', oy.toFixed(1) + 'px');
    html.style.setProperty('--tv-w', iw.toFixed(1) + 'px'); html.style.setProperty('--tv-h', ih.toFixed(1) + 'px');
    x = ox + T.hole.x * s; y = oy + T.hole.y * s; w = T.hole.w * s; h = T.hole.h * s;
    const ins = w * T.ins; x = Math.round(x + ins); y = Math.round(y + ins); w = Math.round(w - 2 * ins); h = Math.round(h - 2 * ins);
    z = clamp(w / 1060, 0.64, 1);
  } else { x = 8; y = 8; w = W - 16; h = H - 16; }
  ['x', 'y', 'w', 'h'].forEach((k, i) => html.style.setProperty('--scr-' + k, [x, y, w, h][i] + 'px'));
  // skala przez transform (nie zoom), żeby mapa rybiego oka leżała dokładnie na ekranie
  S.scale = z;
  html.style.setProperty('--vw', (w / z / 100).toFixed(3) + 'px'); html.style.setProperty('--vh', (h / z / 100).toFixed(3) + 'px');
  const css = `left:${x}px;top:${y}px;width:${(w / z).toFixed(2)}px;height:${(h / z).toFixed(2)}px;transform:scale(${z.toFixed(4)});transform-origin:0 0`;
  if (b.getAttribute('style') !== css) b.setAttribute('style', css);
}
function vp() {
  if (S.dev.style === 'crt' && document.body.clientWidth) return { w: document.body.clientWidth, h: document.body.clientHeight };
  return { w: innerWidth, h: innerHeight };
}
Object.assign(ACT, {
  fish: (v) => { S.dev.fish = clamp(+v || 0, 0, 2); LS.set('fish', String(S.dev.fish)); schedule(); },
  tv: (v) => { S.dev.tv = TVS[v] ? v : 'wall'; if (!PIN.tv) LS.set('tv', S.dev.tv); schedule(); },
});
addEventListener('resize', () => crtLayout());

// ==== src/87-sfx.js
// ------------------------------------------------------------------ dźwięki stylu Kineskop (własne, syntetyzowane w przeglądarce)
// Klimat terminala z lat 80.: krótkie piski klawiszy, seria pisków przy przybliżaniu, migawka z „wydrukiem”,
// trzask i buczenie lampy przy włączeniu, dwutonowy alarm. Żadnych plików ani nagrań - wszystko z Web Audio.
// Grają tylko w stylu Kineskop i gdy są włączone w Ustawieniach. Nocą (22:00-6:30) tylko alarmy, ciszej.
const SFX = {
  ctx: null, out: null, noiseBuf: null, last: {},
  on(kind) {
    if (S.dev.style !== 'crt' || !S.dev.sfx) return false;
    if (isNight() && kind !== 'alarm') return false;
    return true;
  },
  init() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try {
      this.ctx = new AC();
      this.out = this.ctx.createGain(); this.out.gain.value = 0.9;
      // lekko przytłumione wysokie tony, jak z małego głośnika obudowy
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      this.out.connect(lp); lp.connect(this.ctx.destination);
      const n = this.ctx.sampleRate; const b = this.ctx.createBuffer(1, n, n); const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    } catch (e) { this.ctx = null; }
    return this.ctx;
  },
  // przeglądarka pozwala grać dopiero po pierwszym dotknięciu
  unlock() { const c = this.init(); if (c && c.state === 'suspended') c.resume().catch(() => {}); },
  ready() { const c = this.init(); return c && c.state === 'running' ? c : null; },
  vol() { return isNight() ? 0.35 : 1; },
  throttle(k, ms) { const t = Date.now(); if (t - (this.last[k] || 0) < ms) return true; this.last[k] = t; return false; },
  tone(c, { f, f2, t0 = 0, dur = 0.05, type = 'square', g = 0.12, a = 0.003 }) {
    const o = c.createOscillator(); const v = c.createGain(); const now = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, now); if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + dur);
    v.gain.setValueAtTime(0, now); v.gain.linearRampToValueAtTime(g * this.vol(), now + a); v.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(v); v.connect(this.out); o.start(now); o.stop(now + dur + 0.02);
  },
  noise(c, { t0 = 0, dur = 0.1, g = 0.1, type = 'bandpass', f = 2000, f2, q = 1, a = 0.002, am = 0 }) {
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; const v = c.createGain(); const now = c.currentTime + t0;
    fl.frequency.setValueAtTime(f, now); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, now + dur);
    v.gain.setValueAtTime(0, now); v.gain.linearRampToValueAtTime(g * this.vol(), now + a); v.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    s.connect(fl); fl.connect(v);
    if (am) { // szarpane „drukowanie”: modulacja głośności
      const m = c.createGain(); const lfo = c.createOscillator(); const d = c.createGain();
      lfo.type = 'square'; lfo.frequency.value = am; d.gain.value = 0.5; m.gain.value = 0.5;
      lfo.connect(d); d.connect(m.gain); v.connect(m); m.connect(this.out); lfo.start(now); lfo.stop(now + dur + 0.05);
    } else v.connect(this.out);
    s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
  },
  play(kind, arg) {
    if (!this.on(kind)) return;
    const c = this.ready(); if (!c) return;
    const r = (x) => x * (0.97 + Math.random() * 0.06);
    if (kind === 'tap') {
      if (this.throttle('tap', 40)) return;
      this.tone(c, { f: r(1850), dur: 0.035, g: 0.07 });
      this.tone(c, { f: r(3700), dur: 0.02, g: 0.025, type: 'triangle' });
    } else if (kind === 'toggle') {
      const up = arg !== false;
      this.tone(c, { f: up ? 1200 : 1600, dur: 0.04, g: 0.07 });
      this.tone(c, { f: up ? 1600 : 1200, t0: 0.05, dur: 0.05, g: 0.07 });
    } else if (kind === 'nav') {
      if (this.throttle('nav', 120)) return;
      this.tone(c, { f: 980, dur: 0.03, g: 0.06 });
      this.tone(c, { f: 1470, t0: 0.035, dur: 0.045, g: 0.06 });
      this.noise(c, { dur: 0.06, g: 0.03, f: 5000, q: 0.7 });
    } else if (kind === 'zoom') {
      if (this.throttle('zoom', 260)) return;
      const out = arg !== false; const n = 7;
      for (let i = 0; i < n; i++) {
        const k = out ? i : n - 1 - i;
        this.tone(c, { f: 1050 + k * 115, t0: i * 0.045, dur: 0.028, g: 0.06 });
      }
      this.noise(c, { dur: n * 0.045 + 0.05, g: 0.05, f: out ? 900 : 2200, f2: out ? 2200 : 900, q: 6, a: 0.02 });
    } else if (kind === 'shutter') {
      this.noise(c, { dur: 0.05, g: 0.25, type: 'highpass', f: 2500, q: 0.5 });
      this.tone(c, { f: 220, f2: 90, dur: 0.08, g: 0.12, type: 'sine' });
      this.noise(c, { t0: 0.12, dur: 0.55, g: 0.06, f: 3200, q: 2, a: 0.01, am: 38 });
      this.tone(c, { f: 2100, t0: 0.7, dur: 0.06, g: 0.05 });
    } else if (kind === 'alarm') {
      if (this.throttle('alarm', 2500)) return;
      for (let i = 0; i < 3; i++) {
        this.tone(c, { f: 880, t0: i * 0.42, dur: 0.18, g: 0.09, a: 0.01 });
        this.tone(c, { f: 660, t0: i * 0.42 + 0.2, dur: 0.18, g: 0.09, a: 0.01 });
      }
    } else if (kind === 'power') {
      if (this.throttle('power', 3000)) return;
      this.noise(c, { dur: 0.05, g: 0.3, type: 'lowpass', f: 1800, q: 0.7 });
      this.tone(c, { f: 70, f2: 45, dur: 0.35, g: 0.25, type: 'sine', a: 0.005 });
      this.tone(c, { f: 100, dur: 1.4, g: 0.05, type: 'sawtooth', a: 0.15 });
      this.tone(c, { f: 11500, dur: 1.2, g: 0.012, type: 'sine', a: 0.3 });
      this.noise(c, { t0: 0.05, dur: 0.9, g: 0.04, f: 4000, f2: 800, q: 0.8, a: 0.05 });
    }
  },
};
['pointerdown', 'keydown'].forEach((t) => addEventListener(t, () => SFX.unlock(), { capture: true, passive: true }));
Object.assign(ACT, {
  sfx: () => { S.dev.sfx = !S.dev.sfx; LS.set('sfx', S.dev.sfx ? '1' : '0'); schedule(); if (S.dev.sfx) setTimeout(() => SFX.play('toggle', true), 30); },
});

// ==== src/88-hakiosk.js
// ------------------------------------------------------------------ pełny ekran w Home Assistant (tablet na ścianie)
// Panel siedzi w pulpicie HA. W trybie pełnego ekranu chowa menu HA po lewej (natywne „zawsze ukryte” HA, tylko w tej
// przeglądarce) i górny pasek pulpitu. Menu HA da się zawsze otworzyć: przytrzymaj godzinę w lewym górnym rogu
// albo przycisk w Ustawieniach. Po przejściu do innej strony HA jej górny pasek jest normalnie widoczny.
// Domyślnie włączony dla kont bez uprawnień administratora (np. konto tabletu), wyłączony dla administratora.
const HAK = {
  ha() { try { return window.parent !== window ? window.parent.document.querySelector('home-assistant') : null; } catch (e) { return null; } },
  main() { const ha = this.ha(); return ha && ha.shadowRoot ? ha.shadowRoot.querySelector('home-assistant-main') : null; },
  huiRoot() {
    const m = this.main(); const p = m && m.shadowRoot && m.shadowRoot.querySelector('partial-panel-resolver');
    const l = p && p.querySelector('ha-panel-lovelace'); return l && l.shadowRoot ? l.shadowRoot.querySelector('hui-root') : null;
  },
  // pełny ekran działa tylko w pulpicie HA (rodzic z <home-assistant>)
  inHA() { return !API.demo && !!this.ha(); },
  active() { return this.inHA() && this.want(); },
  want() { const v = S.dev.haFull; return v === '1' || (v === '' && S.hello && !!S.me && !S.me.admin); },
  dock(mode) { const ha = this.ha(); if (ha) ha.dispatchEvent(new CustomEvent('hass-dock-sidebar', { detail: { dock: mode }, bubbles: true, composed: true })); },
  apply() {
    if (API.demo || !S.hello) return;
    const ha = this.ha(); if (!ha) return;
    const on = this.want();
    const cur = (ha.hass && ha.hass.dockedSidebar) || null;
    if (on && cur !== 'always_hidden') { LS.set('hak.prev', cur || 'docked'); this.dock('always_hidden'); }
    if (!on && cur === 'always_hidden' && LS.get('hak.prev', '')) { this.dock(LS.get('hak.prev', 'docked')); LS.set('hak.prev', ''); }
    const r = this.huiRoot(); const sr = r && r.shadowRoot; if (!sr) return;
    let st = sr.getElementById('dom-kiosk');
    if (on && !st) {
      st = sr.ownerDocument.createElement('style'); st.id = 'dom-kiosk';
      st.textContent = ':host { --header-height: 0px !important; } .header { display: none !important; } #view { padding-top: 0 !important; min-height: 100vh !important; }';
      sr.appendChild(st);
    } else if (!on && st) st.remove();
  },
  // wysuwa menu HA (w trybie „zawsze ukryte” jako nakładka)
  menu() {
    clearTimeout(this.reT); this.reT = setTimeout(() => schedule(), 300); const m = this.main(); if (!m) { toast('Menu Home Assistant jest dostępne tylko w pulpicie HA'); return; } m.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); },
};
Object.assign(ACT, {
  haFull: () => {
    const on = !HAK.want(); S.dev.haFull = on ? '1' : '0'; LS.set('hafull', S.dev.haFull); HAK.apply(); schedule();
    // dodatkowo pełny ekran przeglądarki (chowa też paski przeglądarki), gdy przeglądarka na to pozwala
    try {
      const pd = window.parent.document;
      if (on && !pd.fullscreenElement && pd.documentElement.requestFullscreen) pd.documentElement.requestFullscreen().catch(() => {});
      if (!on && pd.fullscreenElement && pd.exitFullscreen) pd.exitFullscreen().catch(() => {});
    } catch (e) { /* bez pełnego ekranu przeglądarki */ }
    toast(on ? 'Pełny ekran. Menu HA: przycisk ☰ w lewym górnym rogu' : 'Menu i pasek HA wróciły');
  },
  haMenu: () => HAK.menu(),
});
// przytrzymanie godziny w lewym górnym rogu otwiera menu HA
(() => {
  let t = 0; let p0 = null;
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.tb-time'); if (!el) return;
    p0 = { x: e.clientX, y: e.clientY };
    clearTimeout(t); t = setTimeout(() => { p0 = null; S.held = Date.now(); buzz(18); HAK.menu(); }, 800);
  }, true);
  const stop = () => { clearTimeout(t); p0 = null; };
  document.addEventListener('pointerup', stop, true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.tb-time')) e.preventDefault(); }, true);
  document.addEventListener('pointermove', (e) => { if (p0 && Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 12) stop(); }, true);
})();
setInterval(() => HAK.apply(), 4000);

// ==== src/89-show.js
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

// ==== src/90-init.js
// ------------------------------------------------------------------ start
function render() {
  lastFull = Date.now();
  const html = document.documentElement;
  const dark = darkNow();
  if (html.dataset.theme !== (dark ? 'dark' : 'light')) {
    html.dataset.theme = dark ? 'dark' : 'light';
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#000000' : '#F4F4F4';
  }
  html.classList.toggle('kiosk', S.dev.kiosk);
  html.classList.toggle('side-off', !!S.dev.sideOff);
  crtLayout();
  if (html.dataset.style !== S.dev.style) html.dataset.style = S.dev.style;
  const a = document.activeElement;
  if (a && $root.contains(a) && a.tagName === 'SELECT') { dirty = true; return; }
  patch($root, layout());
  patch($sheet, sheetHtml());
  html.classList.toggle('sheet-open', !!S.sheet);
  if (Viewer.el && S.loaded) Viewer.renderEvents && Viewer.el.querySelector('.v-evs') && !Viewer.el.querySelector('.v-evs').children.length && Viewer.renderEvents();
}
function init() {
  document.addEventListener('click', onClick);
  document.addEventListener('pointerdown', onDown, { passive: false });
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', onUp);
  document.addEventListener('keydown', onKey);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold],.v-stage')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { S.lastInput = Date.now(); schedule(); } });
  ['pointerdown', 'wheel', 'touchstart'].forEach((t) => document.addEventListener(t, () => { S.lastInput = Date.now(); }, { passive: true, capture: true }));
  addEventListener('resize', () => schedule());
  document.addEventListener('pointerleave', (e) => { const ch = e.target.closest && e.target.closest('svg[data-chart]'); if (ch) { const g = ch.querySelector('.xh'); if (g) g.style.display = 'none'; } }, true);
  API.connect(onMsg);
  setInterval(() => schedule(), 15000);
  camLoop(); idleLoop();
  if (API.demo) setTimeout(() => toast('Podgląd z przykładowymi danymi', { icon: 'info', ms: 4000 }), 1400);
  schedule();
}
init();
})();
