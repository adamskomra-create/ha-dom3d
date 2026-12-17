// ------------------------------------------------------------------ ten ekran jako głośnik Music Assistant (Sendspin)
// Panel na tablecie łączy się z Music Assistant jako odtwarzacz „Panel - <użytkownik>”. Dźwięk idzie z głośnika
// tabletu, a gdy tablet ma połączony głośnik Bluetooth - na niego (robi to sam Android).
const SPK = { p: null, st: null, err: '', busy: false };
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
addEventListener('pointerdown', () => { if (SPK.p) { try { SPK.p.unlock(); } catch (e) { /* */ } } }, { capture: true, passive: true });
function spkInfo() {
  if (!spkOn()) return 'Music Assistant zobaczy ten ekran jako głośnik i zagra na nim muzykę. Z połączonym głośnikiem Bluetooth dźwięk pójdzie na niego.';
  if (SPK.err) return 'Nie połączono: ' + SPK.err;
  const g = SPK.st && SPK.st.groupState; const playing = SPK.st && SPK.st.isPlaying;
  return '„' + spkName() + '” · ' + (SPK.p ? (playing ? 'gra' : g ? 'połączono z Music Assistant' : 'łączę…') : 'łączę…') + ' · dotknij ekranu raz, żeby przeglądarka pozwoliła grać';
}
