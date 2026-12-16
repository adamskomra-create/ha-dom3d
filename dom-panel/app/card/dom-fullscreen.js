/* Dom - pełny ekran we wszystkich pulpitach Home Assistant.
 * Zasób Lovelace dodawany automatycznie przez dodatek Dom. Dodaje przycisk pełnego ekranu do górnego paska każdego
 * pulpitu. W pełnym ekranie chowa menu HA po lewej i górny pasek, a w lewym górnym rogu zostawia dwa małe przyciski:
 * ☰ (menu HA) i wyjście z pełnego ekranu. Ustawienie jest wspólne z panelem Dom (localStorage dom2.hafull, ta przeglądarka):
 * '1' włączony, '0' wyłączony, puste = włączony tylko na kontach bez uprawnień administratora (np. tablet).
 */
(() => {
  if (window.__domFullscreen) return;
  window.__domFullscreen = true;
  const KEY = 'dom2.hafull'; const PREV = 'dom2.hak.prev';
  const P = {
    full: 'M5,5H10V7H7V10H5V5M14,5H19V10H17V7H14V5M17,14H19V19H14V17H17V14M10,17V19H5V14H7V17H10Z',
    exit: 'M14,14H19V16H16V19H14V14M5,14H10V19H8V16H5V14M8,5H10V10H5V8H8V5M19,8V10H14V5H16V8H19Z',
    menu: 'M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z',
  };
  const ls = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const ha = () => document.querySelector('home-assistant');
  const hass = () => { const h = ha(); return h && h.hass; };
  const main = () => { const h = ha(); return h && h.shadowRoot ? h.shadowRoot.querySelector('home-assistant-main') : null; };
  const huiRoot = () => {
    const m = main(); const p = m && m.shadowRoot && m.shadowRoot.querySelector('partial-panel-resolver');
    const l = p && p.querySelector('ha-panel-lovelace'); return l && l.shadowRoot ? l.shadowRoot.querySelector('hui-root') : null;
  };
  const want = () => { const v = ls.get(KEY); const h = hass(); return v === '1' || (v === '' && !!h && !!h.user && !h.user.is_admin); };
  const dock = (mode) => { const h = ha(); if (h) h.dispatchEvent(new CustomEvent('hass-dock-sidebar', { detail: { dock: mode }, bubbles: true, composed: true })); };
  const menu = () => { const m = main(); if (m) m.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })); };
  // pulpit z panelem Dom ma własne przyciski w panelu, więc tam nie pokazujemy pływających
  const panelDash = (r) => { try { return JSON.stringify((r.lovelace && r.lovelace.config) || {}).includes('/local/dom-panel/start.html'); } catch (e) { return false; } };

  function toggle() {
    const on = !want(); ls.set(KEY, on ? '1' : '0'); apply();
    try {
      if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } catch (e) { /* bez pełnego ekranu przeglądarki */ }
  }

  let fab = null;
  function floating(show) {
    if (!show) { if (fab) { fab.remove(); fab = null; } return; }
    if (fab && fab.isConnected) return;
    fab = document.createElement('div'); fab.id = 'dom-full-fab';
    const btn = (path, label, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
      b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="${path}"/></svg>`;
      b.style.cssText = 'width:40px;height:40px;border-radius:50%;border:0;display:grid;place-items:center;color:#fff;background:rgba(0,0,0,.45);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);cursor:pointer;padding:0';
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    fab.style.cssText = 'position:fixed;top:10px;left:10px;z-index:10;display:flex;gap:8px;opacity:.55;transition:opacity .2s';
    fab.addEventListener('pointerenter', () => { fab.style.opacity = '1'; });
    fab.addEventListener('pointerleave', () => { fab.style.opacity = '.55'; });
    fab.append(btn(P.menu, 'Menu Home Assistant', menu), btn(P.exit, 'Zakończ pełny ekran', toggle));
    document.body.appendChild(fab);
  }

  function apply() {
    const h = hass(); if (!h) return;
    const on = want(); const cur = h.dockedSidebar || null;
    if (on && cur !== 'always_hidden') { ls.set(PREV, cur || 'docked'); dock('always_hidden'); }
    if (!on && cur === 'always_hidden' && ls.get(PREV)) { dock(ls.get(PREV) || 'docked'); ls.set(PREV, ''); }
    const r = huiRoot(); const sr = r && r.shadowRoot;
    if (sr) {
      let st = sr.getElementById('dom-kiosk');
      if (on && !st) {
        st = document.createElement('style'); st.id = 'dom-kiosk';
        st.textContent = ':host { --header-height: 0px !important; } .header { display: none !important; } #view { padding-top: 0 !important; min-height: 100vh !important; }';
        sr.appendChild(st);
      } else if (!on && st) st.remove();
      // przycisk w górnym pasku pulpitu (widoczny, gdy pełny ekran jest wyłączony)
      const ai = sr.querySelector('.action-items');
      let b = ai && ai.querySelector('.dom-full-btn');
      if (ai && !b) {
        b = document.createElement('ha-icon-button'); b.className = 'dom-full-btn';
        b.addEventListener('click', toggle); ai.prepend(b);
      }
      if (b) { b.path = on ? P.exit : P.full; b.label = on ? 'Zakończ pełny ekran' : 'Pełny ekran'; b.title = b.label; }
    }
    floating(on && !!sr && !panelDash(r));
  }

  window.addEventListener('location-changed', () => setTimeout(apply, 60));
  window.addEventListener('storage', (e) => { if (e.key === KEY) apply(); });
  setInterval(apply, 1000);
  apply();
})();
