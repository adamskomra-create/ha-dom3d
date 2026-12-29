// ------------------------------------------------------------------ Media: co było oglądane i grane, kto
// Dane z historii telewizora i Chromecasta w Home Assistant (serwer składa je w sesje: gra, film na YouTube,
// aplikacja). Do każdej sesji można przypisać dziecko - zapis jest na serwerze, wspólny dla wszystkich ekranów.
const MED = { range: LS.get('medRange', 'dzis'), data: null, at: 0, key: '', loading: false, err: '', who: '', list: [], manage: false };
const MED_KIND = { xbox: ['Xbox', 'game'], yt: ['YouTube', 'play'], app: ['Aplikacje', 'film'] };

function medWindow(range) {
  const now = new Date(); const day = (n) => { const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + n); return x; };
  if (range === 'wczoraj') return [day(-1), day(0)];
  if (range === '7d') return [day(-6), now];
  if (range === '14d') return [day(-13), now];
  return [day(0), now];
}
function medDur(sec) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60);
  if (!h && !m) return sec + ' s';
  return h ? h + ' h' + (m ? ' ' + pad(m) + ' min' : '') : m + ' min';
}
const medHM = (ts) => hhmm(new Date(ts * 1000));

function medLoad(force) {
  const [a, b] = medWindow(MED.range);
  const key = MED.range + ':' + Math.floor(+a / 6e4);
  if (MED.loading || (!force && MED.key === key && Date.now() - MED.at < 30000)) return;
  MED.loading = true; MED.err = '';
  REAL.json('api/media?after=' + Math.floor(+a / 1000) + '&before=' + Math.floor(+b / 1000)).then((d) => {
    MED.loading = false; MED.at = Date.now(); MED.key = key;
    if (!d || d.error) { MED.err = (d && d.error) || 'Brak danych z Home Assistant'; schedule(); return; }
    MED.data = d; schedule();
  }).catch((e) => { MED.loading = false; MED.at = Date.now(); MED.err = String(e && e.message || e || 'błąd'); schedule(); });
}

function medSave(ids, who) {
  const d = MED.data; if (!d) return;
  d.sessions.forEach((s) => { if (ids.includes(s.id)) s.who = who.slice(); });
  schedule();
  REAL.json('api/media/assign', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids, who }) }).catch(() => { toast('Nie udało się zapisać', { icon: 'info' }); medLoad(true); });
}
function medToggle(idx, pi) {
  const s = MED.list[idx]; const p = MED.data && MED.data.people[pi]; if (!s || !p) return;
  const who = (s.who || []).includes(p) ? s.who.filter((w) => w !== p) : [...(s.who || []), p];
  medSave([s.id], who); buzz(6);
}
function medPeople(people) {
  if (MED.data) MED.data.people = people;
  schedule();
  REAL.json('api/media/people', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ people }) }).then(() => medLoad(true)).catch(() => toast('Nie udało się zapisać', { icon: 'info' }));
}
function medAddPerson() {
  const el = document.getElementById('med-new'); const n = el ? el.value.trim() : '';
  if (!n || !MED.data) return;
  if (!MED.data.people.includes(n)) medPeople([...MED.data.people, n]);
  if (el) el.value = '';
}
document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'med-new' && e.key === 'Enter') { e.preventDefault(); medAddPerson(); } });

function medTotals(list) {
  const t = { xbox: 0, yt: 0, app: 0 }; list.forEach((s) => { t[s.kind] = (t[s.kind] || 0) + s.dur; }); return t;
}
function medDayKey(ts) { const d = new Date(ts * 1000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function medDayName(ts) {
  const d = new Date(ts * 1000); const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return (diff === 0 ? 'Dziś' : diff === 1 ? 'Wczoraj' : DAYS[d.getDay()].replace(/^./, (c) => c.toUpperCase())) + ' · ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

// oś doby 0-24 h: kolorowe bloki sesji + szare tło, gdy telewizor włączony
function medDayBar(sessions, tv, dayStart, dayEnd, hours) {
  const span = dayEnd - dayStart; const x = (t) => clamp((t - dayStart) / span * 100, 0, 100);
  const tvb = tv.filter((r) => r[1] > dayStart && r[0] < dayEnd).map((r) => `<i class="mb tvon" style="left:${x(r[0]).toFixed(2)}%;width:${Math.max(.3, x(r[1]) - x(r[0])).toFixed(2)}%"></i>`).join('');
  const blocks = sessions.filter((s) => s.end > dayStart && s.start < dayEnd).map((s) => `<i class="mb k-${s.kind}" title="${esc(s.title)} ${medHM(s.start)}-${medHM(s.end)}" style="left:${x(s.start).toFixed(2)}%;width:${Math.max(.4, x(s.end) - x(s.start)).toFixed(2)}%"></i>`).join('');
  const ticks = hours.map((h) => `<span style="left:${(h / 24 * 100)}%">${pad(h)}</span>`).join('');
  return `<div class="mbar"><div class="mtrack">${tvb}${blocks}</div><div class="mticks">${ticks}</div></div>`;
}

function viewMedia(wide) {
  medLoad();
  const d = MED.data; const [a, b] = medWindow(MED.range);
  const head = viewHead('Media|telewizor i konsola', d ? medSub(d) : '', seg([['dzis', 'Dziś'], ['wczoraj', 'Wczoraj'], ['7d', '7 dni'], ['14d', '14 dni']], MED.range, 'medr:', 'Okres'));
  if (!d) return `<div class="view media">${head}${MED.err ? empty(MED.err, 'info') : empty('Liczę sesje z historii telewizora…', 'clock')}</div>`;
  const all = d.sessions.slice();
  const list = MED.who ? all.filter((s) => MED.who === '_none' ? !(s.who || []).length : (s.who || []).includes(MED.who)) : all;
  const tot = medTotals(list); const tvSec = d.tv.reduce((n, r) => n + (r[1] - r[0]), 0);
  const sumAll = tot.xbox + tot.yt + tot.app;
  const tiles = `<div class="m-tiles">
    <div class="m-t k-tv"><span>Telewizor włączony</span><b>${medDur(tvSec)}</b><em>${MED.who ? 'razem, bez podziału na osoby' : d.tv.length + ' ' + plural(d.tv.length, 'włączenie', 'włączenia', 'włączeń')}</em></div>
    <div class="m-t k-xbox"><span>${ic('game', 16)}Xbox</span><b>${medDur(tot.xbox)}</b><em>${list.filter((s) => s.kind === 'xbox').length} sesji</em></div>
    <div class="m-t k-yt"><span>${ic('play', 16)}YouTube</span><b>${medDur(tot.yt)}</b><em>${list.filter((s) => s.kind === 'yt').length} filmów</em></div>
    <div class="m-t k-app"><span>${ic('film', 16)}Inne aplikacje</span><b>${medDur(tot.app)}</b><em>${list.filter((s) => s.kind === 'app').length} pozycji</em></div></div>`;
  // osie czasu
  let chart;
  if (MED.range === 'dzis' || MED.range === 'wczoraj') {
    chart = `<section class="card m-chart"><div class="w-h">${ic('clock', 18)}<span>Oś doby</span><span class="sub">szare tło = telewizor włączony</span></div>${medDayBar(list, d.tv, +a / 1000, (MED.range === 'dzis' ? +new Date(new Date().setHours(24, 0, 0, 0)) : +b) / 1000, [0, 3, 6, 9, 12, 15, 18, 21])}${medLegend()}</section>`;
  } else {
    const days = []; const t0 = new Date(a); t0.setHours(0, 0, 0, 0);
    for (let x = new Date(t0); +x <= +b; x.setDate(x.getDate() + 1)) days.push(+x / 1000);
    const per = days.map((s) => { const sub = list.filter((z) => medDayKey(z.start) === medDayKey(s)); return { s, t: medTotals(sub) }; });
    const mx = Math.max(3600, ...per.map((p) => p.t.xbox + p.t.yt + p.t.app));
    const cols = per.map((p) => { const sum = p.t.xbox + p.t.yt + p.t.app; const dt = new Date(p.s * 1000);
      return `<div class="mc" title="${esc(medDayName(p.s))}: ${medDur(sum)}"><em>${sum ? medDur(sum).replace(' min', 'm').replace(' ', '') : ''}</em><div class="mcb">${['app', 'yt', 'xbox'].map((k) => p.t[k] ? `<i class="k-${k}" style="height:${(p.t[k] / mx * 100).toFixed(1)}%"></i>` : '').join('')}</div><span>${DAYS3[dt.getDay()]}<br>${dt.getDate()}</span></div>`; }).join('');
    chart = `<section class="card m-chart"><div class="w-h">${ic('cal', 18)}<span>Dzień po dniu</span><span class="sub">czas grania i oglądania</span></div><div class="mcols">${cols}</div>${medLegend()}</section>`;
  }
  // ranking tytułów
  const g = {};
  list.forEach((s) => { const k = s.kind + '|' + s.title; const o = g[k] || (g[k] = { kind: s.kind, title: s.title, dur: 0, n: 0, who: {} }); o.dur += s.dur; o.n += 1; (s.who || []).forEach((w) => { o.who[w] = (o.who[w] || 0) + s.dur; }); });
  const top = Object.values(g).sort((x, y) => y.dur - x.dur).slice(0, 12); const topMax = top.length ? top[0].dur : 1;
  const rank = top.length ? top.map((o) => `<div class="mr k-${o.kind}"><div class="mr-t"><span class="mr-n">${esc(o.title)}</span><b>${medDur(o.dur)}</b></div><div class="mr-b"><i style="width:${(o.dur / topMax * 100).toFixed(1)}%"></i></div><div class="mr-s">${esc(MED_KIND[o.kind][0])} · ${o.n} ${plural(o.n, 'raz', 'razy', 'razy')}${Object.keys(o.who).length ? ' · ' + Object.entries(o.who).map(([w, v]) => esc(w) + ' ' + medDur(v)).join(', ') : ''}</div></div>`).join('') : empty('Brak sesji w tym okresie.', 'film');
  // kto
  const byWho = {}; let unassigned = 0, unSec = 0;
  all.forEach((s) => { if (!(s.who || []).length) { unassigned++; unSec += s.dur; } (s.who || []).forEach((w) => { const o = byWho[w] || (byWho[w] = { xbox: 0, yt: 0, app: 0, n: 0 }); o[s.kind] += s.dur; o.n++; }); });
  const chips = `<div class="m-chips"><button class="mp ${MED.who === '' ? 'on' : ''}" data-act="medf:">Wszyscy</button>${d.people.map((p, i) => `<button class="mp ${MED.who === p ? 'on' : ''}" data-act="medf:${esc(p)}">${esc(p)}${byWho[p] ? `<small>${medDur(byWho[p].xbox + byWho[p].yt + byWho[p].app)}</small>` : ''}</button>`).join('')}${unassigned ? `<button class="mp none ${MED.who === '_none' ? 'on' : ''}" data-act="medf:_none">Nieprzypisane<small>${unassigned}</small></button>` : ''}</div>`;
  const whoCard = d.people.length ? `<section class="card m-who"><div class="w-h">${ic('person', 18)}<span>Kto ile</span><button class="tag-btn" data-act="medm">${MED.manage ? 'Gotowe' : 'Osoby'}</button></div>
    ${d.people.map((p) => { const o = byWho[p]; const t = o ? o.xbox + o.yt + o.app : 0; return `<div class="mw"><b>${esc(p)}</b><span>${o ? `Xbox ${medDur(o.xbox)} · YouTube ${medDur(o.yt)}${o.app ? ' · apki ' + medDur(o.app) : ''}` : 'jeszcze nic nie przypisano'}</span><em>${t ? medDur(t) : '–'}</em>${MED.manage ? `<button class="mw-x" data-act="medx:${esc(p)}" aria-label="Usuń ${esc(p)}">${ic('x', 16)}</button>` : ''}</div>`; }).join('')}
    ${unassigned ? `<div class="mw dim"><b>Bez przypisania</b><span>${unassigned} ${plural(unassigned, 'sesja', 'sesje', 'sesji')}</span><em>${medDur(unSec)}</em></div>` : ''}
    ${MED.manage ? `<div class="mu-q"><input id="med-new" type="text" maxlength="24" enterkeyhint="done" autocomplete="off" placeholder="Dopisz osobę (imię)" aria-label="Nowa osoba"><button class="btn" data-act="meda">${ic('plus', 18)}Dodaj</button></div>` : ''}</section>` : '';
  // lista sesji, najnowsze u góry, pogrupowane po dniach
  MED.list = list.slice().sort((x, y) => y.start - x.start);
  let lastDay = ''; const rows = MED.list.map((s, i) => {
    const dk = medDayKey(s.start); const hd = dk !== lastDay ? `<div class="ms-day">${esc(medDayName(s.start))}</div>` : ''; lastDay = dk;
    const k = MED_KIND[s.kind] || MED_KIND.app;
    const pc = d.people.map((p, pi) => `<button class="mp sm ${(s.who || []).includes(p) ? 'on' : ''}" data-act="medp:${i}.${pi}" aria-pressed="${(s.who || []).includes(p)}">${esc(p)}</button>`).join('');
    return `${hd}<div class="ms k-${s.kind}"><div class="ms-i">${ic(k[1], 18)}</div><div class="ms-m"><div class="ms-t">${esc(s.title)}${s.live ? '<span class="live">teraz</span>' : ''}</div><div class="ms-s">${esc(k[0])}${s.sub ? ' · ' + esc(s.sub) : ''} · ${medHM(s.start)}-${s.live ? 'trwa' : medHM(s.end)}</div>${pc ? `<div class="ms-p">${pc}</div>` : ''}</div><div class="ms-d"><b>${medDur(s.dur)}</b><span>${medHM(s.start)}</span></div></div>`;
  }).join('');
  const sessions = `<section class="card m-list"><div class="w-h">${ic('film', 18)}<span>Sesje</span><span class="sub">${list.length} · razem ${medDur(sumAll)}</span></div>${chips}${rows || empty('Brak sesji.', 'film')}<p class="hint">Dotknij imienia pod sesją, żeby przypisać, kto grał albo oglądał. Można zaznaczyć kilka osób.</p></section>`;
  return `<div class="view media">${head}${tiles}
    <div class="m-grid"><div class="m-col">${chart}<section class="card m-rank"><div class="w-h">${ic('check', 18)}<span>Najczęściej</span><span class="sub">gry i filmy wg czasu</span></div>${rank}</section>${whoCard}</div>
    <div class="m-col">${sessions}</div></div></div>`;
}
function medLegend() { return `<div class="pet-leg"><span><i class="lg-x"></i>Xbox</span><span><i class="lg-y"></i>YouTube</span><span><i class="lg-a"></i>Inne aplikacje</span></div>`; }
function medSub(d) {
  const live = d.sessions.find((s) => s.live);
  return live ? `Teraz: <b>${esc(live.title)}</b> (${esc(MED_KIND[live.kind][0])}) od ${medHM(live.start)}` : (d.tv.length && d.tv[d.tv.length - 1][1] >= d.now - 120 ? 'Telewizor włączony' : 'Telewizor wyłączony');
}
