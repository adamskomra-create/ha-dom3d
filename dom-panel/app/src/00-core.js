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
