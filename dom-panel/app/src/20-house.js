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
