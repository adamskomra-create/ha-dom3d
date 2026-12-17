// ------------------------------------------------------------------ ten ekran jako głośnik Music Assistant (Sendspin)
// Panel na tablecie łączy się z Music Assistant jako odtwarzacz „Panel - <użytkownik>”. Dźwięk idzie z głośnika
// tabletu, a gdy tablet ma połączony głośnik Bluetooth - na niego (robi to sam Android).
const SPK = { p: null, st: null, err: '', busy: false, unlockOk: 0, unlockErr: '', taps: 0 };
// włączone na tym ekranie (przełącznik w Ustawieniach) albo z HA dla konta (settings.spk_users), jeśli tu nikt nie zmieniał
// spk_users: ["konto"] albo ["konto:Nazwa głośnika"], np. "tablet2:Tablet"
function spkUsers() { return ((S.settings && S.settings.spk_users) || []).map((x) => { const [u, n] = String(x).split(':'); return { u: norm(u.trim()), name: (n || u).trim() }; }); }
function spkCfg() { const me = norm((S.me && S.me.name) || ''); return me ? spkUsers().find((x) => x.u === me) || null : null; }
function spkOn() {
  const v = S.dev.spk; if (v === '1') return true; if (v === '0') return false;
  return !!spkCfg();
}
function spkName() { const c = spkCfg(); return 'Panel - ' + ((c && c.name) || (S.me && S.me.name) || 'ekran'); }
function spkUrl() { const u = new URL('api/sendspin', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; return u.href; }
async function spkStart(fromTap) {
  if (SPK.p || SPK.busy || !spkOn() || window.DOM_DEMO) return;
  SPK.busy = true; SPK.err = '';
  try {
    const mod = await import(new URL('vendor/sendspin.js', location.href).href);
    SPK.p = new mod.SendspinPlayer({
      url: spkUrl(), clientName: spkName(), productName: 'Dom', manufacturer: 'Dom panel', softwareVersion: S.version || '0',
      correctionMode: 'quality-local',
      // dźwięk idzie przez internet i dwa pośredniki - większy zapas zamiast przerw
      minBufferMs: 3000, requiredLeadTimeMs: 1500,
      onStateChange: (st) => { SPK.st = st; schedule(); },
      reconnect: { baseDelayMs: 2000, maxDelayMs: 30000 },
    });
    if (fromTap) { try { await SPK.p.unlock(); } catch (e) { /* odblokuje następne dotknięcie */ } }
    await SPK.p.connect();
  } catch (e) { SPK.err = String((e && e.message) || e); SPK.p = null; }
  SPK.busy = false; schedule();
}
function spkStop() { const p = SPK.p; SPK.p = null; SPK.st = null; if (p) { try { p.disconnect('user_request'); p.destroy(); } catch (e) { /* */ } } schedule(); }
// przeglądarka gra dźwięk dopiero po dotknięciu ekranu - każde dotknięcie odblokowuje (tanie, bez skutków ubocznych)
addEventListener('pointerdown', () => {
  SPK.taps++;
  if (SPK.p) { try { SPK.p.unlock().then(() => { SPK.unlockOk = Date.now(); SPK.unlockErr = ''; }, (e) => { SPK.unlockErr = String((e && e.message) || e); }); } catch (e) { SPK.unlockErr = String(e); } }
}, { capture: true, passive: true });
// diagnostyka dla administratora: stan odtwarzacza tego ekranu co 5 s na serwer panelu
setInterval(() => {
  if (!SPK.p && !SPK.err) return;
  const p = SPK.p; let fmt = null; let sync = null; let tp = null;
  try { fmt = p && p.currentFormat; sync = p && p.timeSyncInfo; tp = p && p.trackProgress; } catch (e) { /* */ }
  API.send({ type: 'spk', st: { name: spkName(), connected: !!(p && p.isConnected), playing: !!(p && p.isPlaying), volume: p ? p.volume : null, muted: p ? p.muted : null,
    format: fmt ? (fmt.codec || '') + '/' + (fmt.sample_rate || fmt.sampleRate || '') : null, synced: sync ? sync.synced : null, pos: tp ? tp.positionMs : null,
    taps: SPK.taps, unlockOk: SPK.unlockOk, unlockErr: SPK.unlockErr, err: SPK.err, activated: !!(navigator.userActivation && navigator.userActivation.hasBeenActive),
    visible: document.visibilityState, ua: navigator.userAgent.slice(0, 120) } });
}, 5000);
function spkInfo() {
  if (!spkOn()) return 'Music Assistant zobaczy ten ekran jako głośnik i zagra na nim muzykę. Z połączonym głośnikiem Bluetooth dźwięk pójdzie na niego.';
  if (SPK.err) return 'Nie połączono: ' + SPK.err;
  const g = SPK.st && SPK.st.groupState; const playing = SPK.st && SPK.st.isPlaying;
  return '„' + spkName() + '” · ' + (SPK.p ? (playing ? 'gra' : g ? 'połączono z Music Assistant' : 'łączę…') : 'łączę…') + ' · dotknij ekranu raz, żeby przeglądarka pozwoliła grać';
}
// przeglądarka gra dopiero po pierwszym dotknięciu od załadowania strony - przypomnienie na tym ekranie
function spkLocked(m) { return !!(m && SPK.p && spkOn() && fname(m.e) === spkName() && !(navigator.userActivation && navigator.userActivation.hasBeenActive) && !SPK.unlockOk); }
function spkUnlockRow(m) { return spkLocked(m) ? `<button class="mu-unlock" data-act="spkunlock">${ic('speaker', 18)}Dotknij, żeby włączyć dźwięk na tym ekranie</button>` : ''; }
// skąd dźwięk ekranu-głośnika: z głośnika Bluetooth (domyślnie) czy z samego ekranu - łączy/rozłącza Automate na tablecie
function btPanel(m) { return m && /^Panel - /.test(fname(m.e)) ? fname(m.e).replace(/^Panel - /, '') : null; }
function btSeg(m) {
  const p = btPanel(m); if (!p) return '';
  const cur = ((S.settings && S.settings.bt) || {})[p] || 'samsung';
  return `<div class="mu-out" data-stop><span class="sub">Dźwięk z</span>${seg([['samsung', (S.settings && S.settings.bt_label) || 'Głośnik Bluetooth'], ['tablet', p]], cur, 'musbt:', 'Skąd dźwięk')}</div>`;
}
function musBt(v) {
  const m = music(); const p = btPanel(m); if (!p) return;
  S.settings.bt = { ...(S.settings.bt || {}), [p]: v }; API.send({ type: 'bt', panel: p, val: v }); buzz(6); schedule();
  toast(v === 'tablet' ? 'Dźwięk z ' + p : 'Dźwięk z ' + ((S.settings && S.settings.bt_label) || 'głośnika Bluetooth'), { icon: 'speaker' });
}
