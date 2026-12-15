// ------------------------------------------------------------------ styl Kineskop: ekran w obudowie telewizora, zielony fosfor, rybie oko
// Na szerokim ekranie panel siedzi w szybie telewizora (obraz tv.webp przycięty do brzegów strony).
// Rybie oko to filtr SVG (mapa przesunięć) na całym ekranie; linie obrazu i winieta wyginają się razem z treścią.
const TV = { w: 1912, h: 1406, hole: { x: 204, y: 243, w: 1046, h: 805 }, top: 214, bottom: 1394 };  // top/bottom: widoczny pas od górnej ramki do logo
let crtReady = false;
function crtDefs() {
  if (crtReady) return; crtReady = true;
  // wybrzuszenie szyby: ściska obraz przy brzegach (u³, v³) i lekko wygina linie (u·v²) - ramki zostają symetryczne
  const F = window.__FISH || { a: 1, c: 0.12, s: 0.08 };
  const n = 128; const cv = document.createElement('canvas'); cv.width = n; cv.height = n;
  const g = cv.getContext('2d'); const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / (n - 1) * 2 - 1; const v = y / (n - 1) * 2 - 1;
      const i = (y * n + x) * 4;
      img.data[i] = Math.round(128 + 127 * (F.a * u * u * u + F.c * u * v * v)); img.data[i + 1] = Math.round(128 + 127 * (F.a * v * v * v + F.c * v * u * u)); img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('id', 'crt-defs'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = `<filter id="fisheye" x="0" y="0" width="1" height="1" filterUnits="objectBoundingBox" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
    <feImage href="${cv.toDataURL('image/png')}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/>
    <feDisplacementMap in="SourceGraphic" in2="m" scale="${F.s}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  document.documentElement.appendChild(svg);
  document.documentElement.style.setProperty('--tv-img', `url("${window.DOM_TV || 'tv.webp'}")`);
}
function crtLayout() {
  const html = document.documentElement; const b = document.body;
  const on = S.dev.style === 'crt';
  html.classList.toggle('crt', on);
  html.classList.toggle('fish', on && S.dev.fish);
  if (!on) { S.scale = 1; if (b.style.length) b.removeAttribute('style'); html.classList.remove('crt-tv'); return; }
  crtDefs();
  const W = innerWidth; const H = innerHeight;
  const tv = W >= 900 && W / H >= 1.12;
  html.classList.toggle('crt-tv', tv);
  let x; let y; let w; let h; let z = 1;
  if (tv) {
    // cały pas od górnej ramki do logo esper ma się zmieścić w pionie
    const span = TV.bottom - TV.top;
    const s = Math.min(H / span, W * 0.84 / TV.hole.w);
    w = TV.hole.w * s; h = TV.hole.h * s; x = Math.round((W - w) * 0.22); y = Math.round((H - span * s) / 2 + (TV.hole.y - TV.top) * s);
    html.style.setProperty('--tv-x', (x - TV.hole.x * s).toFixed(1) + 'px'); html.style.setProperty('--tv-y', (y - TV.hole.y * s).toFixed(1) + 'px');
    html.style.setProperty('--tv-w', (TV.w * s).toFixed(1) + 'px'); html.style.setProperty('--tv-h', (TV.h * s).toFixed(1) + 'px');
    const ins = Math.round(w * 0.012); x += ins; y += ins; w -= 2 * ins; h -= 2 * ins;
    z = clamp(w / 1100, 0.7, 1);
  } else { x = 8; y = 8; w = W - 16; h = H - 16; }
  ['x', 'y', 'w', 'h'].forEach((k, i) => html.style.setProperty('--scr-' + k, [x, y, w, h][i] + 'px'));
  // skala przez transform (nie zoom), żeby mapa rybiego oka leżała dokładnie na ekranie
  S.scale = z;
  const css = `left:${x}px;top:${y}px;width:${(w / z).toFixed(2)}px;height:${(h / z).toFixed(2)}px;transform:scale(${z.toFixed(4)});transform-origin:0 0`;
  if (b.getAttribute('style') !== css) b.setAttribute('style', css);
}
function vp() {
  if (S.dev.style === 'crt' && document.body.clientWidth) return { w: document.body.clientWidth, h: document.body.clientHeight };
  return { w: innerWidth, h: innerHeight };
}
Object.assign(ACT, { fish: () => { S.dev.fish = !S.dev.fish; LS.set('fish', S.dev.fish ? '1' : '0'); schedule(); } });
addEventListener('resize', () => crtLayout());
