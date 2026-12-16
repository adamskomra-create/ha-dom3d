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
