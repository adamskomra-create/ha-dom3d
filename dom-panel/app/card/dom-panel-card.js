/* Dom - karta pulpitu: osadza panel dodatku Dom (ingress) na pełnym ekranie widoku.
 * Konfiguracja:  type: custom:dom-panel-card
 *                theme: a        # a = Jasny, b = Kineskop
 *                view: start     # start | rooms | cams | a_heat | a_energy | a_lights | a_system
 */
(() => {
  const SLUG = '__DOM_SLUG__';
  const VERSION = '__DOM_VERSION__';
  const sv = (hass, endpoint, method, data) => hass.callWS({ type: 'supervisor/api', endpoint, method: method || 'get', ...(data ? { data } : {}) });

  class DomPanelCard extends HTMLElement {
    setConfig(config) {
      this._cfg = { theme: 'a', view: 'start', ...(config || {}) };
      if (this._frame) this._frame.src = this._src();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this._started) { this._started = true; this._start(); }
    }

    getCardSize() { return 12; }

    getGridOptions() { return { columns: 'full', rows: 'auto' }; }

    _src() {
      const p = new URLSearchParams({ theme: this._cfg.theme || 'a', view: this._cfg.view || 'start', embed: '1' });
      return this._base + '?' + p.toString();
    }

    async _session() {
      const res = await this._hass.callWS({ type: 'supervisor/ingress/session', slug: SLUG }).catch(() => sv(this._hass, '/ingress/session', 'post'));
      const s = res && (res.session || (res.data && res.data.session));
      if (!s) throw new Error('brak sesji ingress');
      this._sess = s;
      document.cookie = 'ingress_session=' + s + ';path=/api/hassio_ingress/;SameSite=Strict' + (location.protocol === 'https:' ? ';Secure' : '');
    }

    async _start() {
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = '<style>:host{display:block}'
        + '.w{position:relative;width:100%;height:calc(100vh - var(--header-height,56px) - env(safe-area-inset-top,0px));min-height:480px;background:#F3F2EE}'
        + 'iframe{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}'
        + '.msg{padding:24px;font:15px/1.5 system-ui,sans-serif;color:#4F535C}</style>'
        + '<div class="w"><div class="msg">Łączenie z panelem Dom…</div></div>';
      const box = root.querySelector('.w');
      try {
        const info = await sv(this._hass, '/addons/' + SLUG + '/info');
        const url = info && (info.ingress_url || (info.data && info.data.ingress_url));
        if (!url) throw new Error('dodatek Dom nie ma adresu ingress - czy jest uruchomiony?');
        this._base = url;
        await this._session();
        if (this._cfg.theme === 'b') box.style.background = '#04120A';
        box.innerHTML = '';
        const f = document.createElement('iframe');
        f.title = 'Dom';
        f.allow = 'fullscreen';
        f.src = this._src();
        box.appendChild(f);
        this._frame = f;
        this._timer = setInterval(async () => {
          try { await this._hass.callWS({ type: 'supervisor/ingress/validate_session', session: this._sess }).catch(() => sv(this._hass, '/ingress/validate_session', 'post', { session: this._sess })); } catch (e) { try { await this._session(); } catch (x) { /* spróbuje za minutę */ } }
        }, 60000);
      } catch (e) {
        box.innerHTML = '<div class="msg"><b>Nie mogę otworzyć panelu Dom.</b><br>' + String((e && e.message) || e) + '</div>';
      }
    }

    disconnectedCallback() { clearInterval(this._timer); this._timer = null; }

    connectedCallback() {
      if (this._sess && !this._timer) {
        this._timer = setInterval(async () => {
          try { await this._hass.callWS({ type: 'supervisor/ingress/validate_session', session: this._sess }).catch(() => sv(this._hass, '/ingress/validate_session', 'post', { session: this._sess })); } catch (e) { try { await this._session(); } catch (x) { /* za minutę */ } }
        }, 60000);
      }
    }
  }

  if (!customElements.get('dom-panel-card')) customElements.define('dom-panel-card', DomPanelCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'dom-panel-card', name: 'Dom - panel', description: 'Panel Dom (Jasny albo Kineskop) na całym widoku. Wersja ' + VERSION });
})();
