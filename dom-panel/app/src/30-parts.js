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
