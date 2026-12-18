// Logowanie kamer we Frigate (tylko administrator): login i hasło kamery trafiają prosto do serwera dodatku,
// który wpisuje je w strumienie go2rtc i restartuje Frigate. Hasło trzymamy tylko w pamięci karty, do wysłania.
const CAMC = { list: null, loading: false, err: '', cam: '', user: '', pass: '', busy: false, msg: '', ok: false };

function wsAsk(msg) {
  return new Promise((res) => {
    const id = S.msgId++;
    if (!API.send({ ...msg, id })) { res({ success: false, error: { message: 'Brak połączenia z domem' } }); return; }
    S.pending[id] = res;
  });
}

function camcLoad() {
  if (CAMC.loading) return;
  CAMC.loading = true; CAMC.err = ''; schedule();
  wsAsk({ type: 'camlist' }).then((m) => {
    CAMC.loading = false;
    if (!m.success) { CAMC.err = errTxt(m.error && m.error.message); CAMC.list = []; schedule(); return; }
    CAMC.list = m.response || [];
    if (!CAMC.list.some((g) => g.cam === CAMC.cam)) CAMC.cam = (CAMC.list[0] && CAMC.list[0].cam) || '';
    schedule();
  });
}

function camcSave() {
  const u = document.getElementById('camc-user'); const p = document.getElementById('camc-pass');
  if (u) CAMC.user = u.value; if (p) CAMC.pass = p.value;
  if (!CAMC.cam || !CAMC.user || !CAMC.pass) { CAMC.msg = 'Podaj login i hasło kamery'; CAMC.ok = false; schedule(); return; }
  CAMC.busy = true; CAMC.msg = ''; schedule();
  wsAsk({ type: 'camcreds', cam: CAMC.cam, user: CAMC.user, pass: CAMC.pass }).then((m) => {
    CAMC.busy = false; CAMC.pass = '';
    if (p) p.value = '';
    CAMC.ok = !!m.success;
    CAMC.msg = m.success ? 'Zapisane. Frigate uruchamia się ponownie - obraz pojawi się za ok. minutę.' : errTxt(m.error && m.error.message);
    if (m.success) { CAMC.list = (CAMC.list || []).map((g) => (g.cam === CAMC.cam ? { ...g, missing: false } : g)); buzz(8); }
    schedule();
  });
}

function camcCard() {
  if (!S.me.admin) return '';
  if (CAMC.list === null && !CAMC.loading) setTimeout(camcLoad, 0);
  const L = CAMC.list || [];
  const g = L.find((x) => x.cam === CAMC.cam);
  const body = CAMC.loading && !L.length ? '<p class="muted">Sprawdzam kamery we Frigate…</p>'
    : CAMC.err ? `<p class="badc">${esc(CAMC.err)}</p>`
    : !L.length ? '<p class="muted">Brak kamer z adresem rtsp:// w go2rtc.</p>'
    : `${L.length > 1 ? seg(L.map((x) => [x.cam, x.cam + (x.missing ? ' ·' : '')]), CAMC.cam, 'camc:', 'Kamera') : ''}
      <p class="sub">${g ? `${esc(g.host)} · ${g.missing ? '<b class="warnc">czeka na login i hasło</b>' : 'zmiana loginu lub hasła'}` : ''}</p>
      <form class="camc-f" autocomplete="off" onsubmit="return false">
        <label><span>Login kamery</span><input id="camc-user" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(CAMC.user)}" placeholder="np. frigate"></label>
        <label><span>Hasło kamery</span><input id="camc-pass" type="password" autocomplete="new-password" value="${esc(CAMC.pass)}"></label>
        <button class="btn" type="button" data-act="camcsave" ${CAMC.busy ? 'disabled' : ''}>${ic('check', 18)}${CAMC.busy ? 'Zapisuję…' : 'Zapisz we Frigate'}</button>
      </form>
      ${CAMC.msg ? `<p class="${CAMC.ok ? 'okc' : 'badc'}">${esc(CAMC.msg)}</p>` : ''}
      <p class="hint">${ic('info', 16)}Dla Tapo: „Konto kamery” z aplikacji (Ustawienia zaawansowane), nie login do konta TP-Link. Hasło idzie prosto do Frigate i nie jest zapisywane w panelu.</p>`;
  return `<section class="card camc"><div class="w-h">${ic('cam', 18)}<span>Logowanie kamer</span><span class="sub">Frigate</span><button class="tag-btn" data-act="camcload" title="Odśwież">${ic('update', 14)}</button></div>${body}</section>`;
}

document.addEventListener('input', (e) => {
  const t = e.target; if (!t) return;
  if (t.id === 'camc-user') CAMC.user = t.value;
  else if (t.id === 'camc-pass') CAMC.pass = t.value;
});
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'camc-pass' && e.key === 'Enter') { e.preventDefault(); camcSave(); } });
