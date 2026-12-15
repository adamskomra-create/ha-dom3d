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
