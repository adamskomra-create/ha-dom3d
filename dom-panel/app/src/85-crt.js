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
