// ------------------------------------------------------------------ arkusze (od dołu na telefonie, okno na tablecie)
function openSheet(type, id) { S.sheet = { type, id: id || '' }; buzz(6); hideToast(); schedule(); }
function closeSheet() {
  if (!S.sheet) return;
  const el = $sheet.querySelector('.sheet');
  $sheet.classList.add('closing');
  setTimeout(() => { S.sheet = null; $sheet.classList.remove('closing'); if (el) el.style.transform = ''; schedule(); }, 230);
}
function sheetHtml() {
  if (!S.sheet || !S.loaded) return '';
  const s = S.sheet; let r = null;
  switch (s.type) {
    case 'light': r = shLight(s.id); break;
    case 'floor': r = shFloor(s.id); break;
    case 'gate': r = shGate(); break;
    case 'bell': r = shBell(s.id); break;
    case 'vac': r = shVac(); break;
    case 'xbox': r = shXbox(); break;
    case 'plug': r = shPlug(s.id); break;
    case 'music': r = shMusic(); break;
    case 'open': r = shOpen(); break;
    case 'washer': r = shWasher(); break;
    case 'away': case 'night': case 'film': r = shScene(s.type); break;
    case 'more': r = shMore(); break;
    case 'shot': r = shShot(s.id); break;
    case 'event': r = shEvent(s.id); break;
    default: r = null;
  }
  if (!r) return '';
  return `<div class="sh-back" data-act="closeSheet"></div><section class="sheet ${r.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(r.title)}" data-key="${esc(s.type + ':' + s.id)}">
    <div class="grab" data-grab aria-hidden="true"></div>
    <header class="sh-h" data-grab><div class="sh-tt">${r.icon ? `<span class="sh-ic ${r.iconOn ? 'on' : ''}">${ic(r.icon, 22)}</span>` : ''}<div><h2>${esc(r.title)}</h2>${r.sub ? `<p>${r.sub}</p>` : ''}</div></div><button class="sh-x" data-act="closeSheet" aria-label="Zamknij">${ic('x', 20)}</button></header>
    <div class="sh-b">${r.body}</div></section>`;
}
function areaNameOf(e) { const X = index(); const a = X.areaOf(e); return a && X.areas[a] ? X.areas[a].name : ''; }
function shLight(e) {
  if (!st(e)) return null;
  const on = sv(e) === 'on'; const b = brightness(e); const caps = lightCaps(e); const area = areaNameOf(e);
  let ct = '';
  if (caps.ct) {
    const mn = +(attr(e, 'min_color_temp_kelvin') || 2200); const mx = +(attr(e, 'max_color_temp_kelvin') || 6500); const k = +(attr(e, 'color_temp_kelvin') || (mn + mx) / 2);
    ct = `<div class="ctl"><span class="ctl-l">Barwa <b data-ctv>${Math.round(k / 100) * 100} K</b></span><div class="hslider ct" data-slider="ct" data-e="${esc(e)}" data-min="${mn}" data-max="${mx}" style="--v:${((k - mn) / (mx - mn) * 100).toFixed(1)}%" role="slider" aria-label="Barwa światła" aria-valuenow="${Math.round(k)}" tabindex="0"><i class="knob"></i></div><span class="ctl-e"><span>ciepła</span><span>zimna</span></span></div>`;
  }
  const sw2 = caps.color ? `<div class="ctl"><span class="ctl-l">Kolor</span><div class="swatches">${[[35, 55], [28, 85], [0, 80], [140, 70], [200, 80], [265, 60], [320, 65]].map(([h, sat]) => `<button class="swatch" style="--c:hsl(${h} ${sat}% 58%)" data-act="hs:${esc(e)}:${h},${sat}" aria-label="Kolor ${h}"></button>`).join('')}</div></div>` : '';
  const presets = caps.dim ? `<div class="ctl"><span class="ctl-l">Szybko</span><div class="presets">${[10, 30, 60, 100].map((p) => `<button class="preset ${on && Math.abs(b - p) < 3 ? 'on' : ''}" data-act="bri:${esc(e)}:${p}">${p}%</button>`).join('')}</div></div>` : '';
  const body = `<div class="ls" data-live>
    ${caps.dim ? `<div class="vslider ${on ? 'on' : ''}" data-slider="bri" data-e="${esc(e)}" style="--v:${on ? b : 0}%" role="slider" aria-label="Jasność" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${on ? b : 0}" tabindex="0"><i class="vfill"></i><span class="vl">${on ? b + '%' : 'Wył.'}</span><span class="vi">${ic(lightIcon(e), 30)}</span></div>`
      : `<button class="bigtoggle ${on ? 'on' : ''}" data-act="toggle" data-e="${esc(e)}" aria-pressed="${on}">${ic(lightIcon(e), 44)}<span>${on ? 'Włączone' : 'Wyłączone'}</span></button>`}
    <div class="ls-side">
      <button class="btn ${on ? '' : 'ghost'} wide" data-act="toggle" data-e="${esc(e)}">${ic('power', 18)}${on ? 'Wyłącz' : 'Włącz'}</button>
      ${presets}${ct}${sw2}
      <span class="sub">Ostatnia zmiana ${esc(rel(st(e).last_changed))}</span>
    </div></div>`;
  return { title: shortName(e, area), sub: esc(area || '') + (area ? ' · ' : '') + (ok(e) ? (on ? 'włączone' : 'wyłączone') : 'niedostępne'), icon: lightIcon(e), iconOn: on, body, cls: 'sh-light' };
}
function shFloor(fid) {
  const X = index(); const f = X.floorOf(fid) || { id: null, name: 'Dom' };
  const rooms = X.rooms.filter((r) => (f.id ? r.floor === f.id : true) && r.lights.length);
  const all = rooms.flatMap((r) => r.lights); const on = lightsOn(all);
  const t = floorTemp(f);
  const body = `${on.length ? `<button class="btn wide" data-act="offList:${esc(on.join(','))}">${ic('power', 18)}Wyłącz ${on.length} na piętrze</button>` : ''}
    ${rooms.map((r) => `<div class="sh-room"><div class="room-h"><div><h3>${esc(r.name)}</h3><span class="sub">${Number.isFinite(roomTemp(r)) ? f1(roomTemp(r)) + '°' : ''}</span></div></div><div class="tiles">${r.lights.map((e) => lightTile(e, r.name)).join('')}</div></div>`).join('') || empty('Na tym piętrze nie ma świateł.', 'bulb')}`;
  return { title: f.name, sub: `${on.length ? on.length + ' ' + plural(on.length, 'światło włączone', 'światła włączone', 'świateł włączonych') : 'światła wyłączone'}${Number.isFinite(t) ? ' · ' + f1(t) + '°' : ''}`, icon: 'home', body, cls: 'sh-wide' };
}
function gateCam() { const X = index(); return X.roles.camera || X.cameras[0] || null; }
function slideCtl(g) {
  const doOpen = !g.open || g.s === 'closing';
  return `<div class="slide ${doOpen ? '' : 'close'}" data-live><div class="slide-tr"><i class="slide-fill"></i><span class="slide-t">${doOpen ? 'Przesuń, aby otworzyć' : 'Przesuń, aby zamknąć'}</span></div>
    <button class="slide-k" data-act="slideKey" data-slider="slide" data-e="${esc(g.eid)}" data-do="${doOpen ? 'open' : 'close'}" aria-label="${doOpen ? 'Otwórz bramę' : 'Zamknij bramę'}">${ic(doOpen ? 'up' : 'down', 24)}</button></div>`;
}
function shGate() {
  const g = garage(); if (!g) return null;
  const cam = gateCam();
  const body = `${cam ? camTile(cam, true) : ''}
    <div class="gate-st"><span class="gdot ${g.open ? 'warn' : 'ok'}"></span><div><b>${esc(g.label)}</b><span class="sub">${g.last ? 'zmiana ' + esc(rel(g.last)) : ''}</span></div>
    ${g.moving ? `<button class="btn ghost" data-act="coverStop:${esc(g.eid)}">Zatrzymaj</button>` : ''}</div>
    ${g.okk ? slideCtl(g) : '<p class="muted">Sterowanie bramą jest teraz niedostępne.</p>'}
    ${g.occ ? `<div class="kv gar-kv"><div><span>W garażu</span><b class="${g.present ? 'acc' : ''}">${g.present === null ? 'czujnik nie odpowiada' : g.present ? 'ktoś jest' : 'nikogo'}</b></div>${g.occSince ? `<div><span>${g.present ? 'Od' : 'Pusto od'}</span><b>${esc(rel(g.occSince))}</b></div>` : ''}</div>` : ''}
    ${g.auto ? hSw(g.auto, 'Zamykaj automatycznie', g.mins ? 'Gdy brama jest otwarta, a w garażu nikogo nie ma przez ' + f1(num(g.mins), 0) + ' min - zamyka i daje znać na telefon i głośnik' : '') : ''}
    ${g.mins && g.auto && sv(g.auto) === 'on' ? hStep(g.mins, 'Zamknij po', 'Minuty bez nikogo w garażu', 0) : ''}`;
  return { title: 'Brama garażowa', sub: esc(g.label), icon: 'garage', iconOn: g.open, body, cls: 'sh-gate' };
}
// dzwonek: ostatnie zdjęcie z opisem AI, historia, kamera na żywo, próbny dzwonek
function shBell(sel) {
  const d = doorbell(); if (!d) return null;
  const cam = gateCam();
  const items = d.hist.length ? d.hist : (d.last ? [{ t: d.last, opis: d.opis, foto: d.foto }] : []);
  const cur = items.find((h) => sel && h.foto === sel) || items[0];
  const hero = cur ? `<figure class="bell-hero">${cur.foto ? `<img alt="Zdjęcie spod bramy, ${esc(rel(cur.t))}" src="${esc(cur.foto)}">` : `<div class="bell-nofoto">${ic('bell', 30)}<span>Bez zdjęcia</span></div>`}
      <figcaption><b>${esc(rel(cur.t))}</b><span>${esc(cur.opis && cur.opis !== 'Brak opisu' ? cur.opis : 'Brak opisu')}</span></figcaption></figure>` : '<p class="muted">Nikt jeszcze nie dzwonił.</p>';
  const kv = `<div class="kv"><div><span>Przycisk</span><b>${d.asleep ? 'śpi do naciśnięcia' : 'działa'}</b></div>${Number.isFinite(d.battery) ? `<div><span>Bateria</span><b class="${d.battery < 25 ? 'warnc' : ''}">${f1(d.battery, 0)}%</b></div>` : ''}${d.press ? `<div><span>Naciśnięty</span><b>${esc(rel(d.press))}</b></div>` : ''}</div>`;
  const btns = `<div class="row-btns">${cam ? `<button class="btn" data-act="camLive:${esc(cam)}">${ic('live', 18)}Kamera na żywo</button>` : ''}${d.script ? `<button class="btn ghost" data-act="bellTest">${ic('bell', 18)}${S.bellArm ? 'Na pewno? Zadzwoni w domu' : 'Zadzwoń próbnie'}</button>` : ''}</div>`;
  const list = items.length > 1 ? `<h3 class="sub-h">Historia</h3><div class="bell-list" role="list">${items.slice(0, 15).map((h) => `<button class="bell-h ${h === cur ? 'on' : ''}" role="listitem" data-act="sheet:bell:${esc(h.foto)}" ${h.foto ? '' : 'disabled'}>${h.foto ? `<img alt="" loading="lazy" src="${esc(h.foto)}">` : `<span class="bell-ph">${ic('bell', 18)}</span>`}<span><b>${esc(rel(h.t))}</b><i>${esc(h.opis && h.opis !== 'Brak opisu' ? h.opis : '')}</i></span></button>`).join('')}</div>` : '';
  return { title: d.ringing ? 'Ktoś dzwoni' : 'Dzwonek przy bramie', sub: d.last ? 'ostatnio ' + esc(rel(d.last)) : 'brak historii', icon: 'bell', iconOn: d.ringing, body: hero + kv + btns + list, cls: 'sh-wide sh-bell' };
}
function shOpen() {
  const all = index().contacts || []; if (!all.length) return null;
  const rows = all.map((e) => ({ e, name: contactName(e), on: sv(e) === 'on', bad: sv(e) === 'unavailable', t: st(e) && st(e).last_changed })).sort((a, b) => (b.on - a.on) || a.name.localeCompare(b.name, 'pl'));
  const n = rows.filter((x) => x.on).length;
  const body = `<div class="list">${rows.map((x) => `<div class="li"><span>${esc(x.name)}</span><b class="${x.on ? 'warnc' : x.bad ? 'badc' : ''}">${x.on ? 'otwarte · ' + esc(rel(x.t)) : x.bad ? 'nie odpowiada' : 'zamknięte'}</b></div>`).join('')}</div>`;
  return { title: n ? 'Otwarte: ' + n : 'Wszystko zamknięte', sub: 'drzwi i okna', icon: 'door', iconOn: !!n, body };
}
function shWasher() {
  const w = washer(); if (!w) return null; const hc = washerHC();
  const p = w.running ? (Number.isFinite(w.prog) ? w.prog : 50) : (w.done ? 100 : 0);
  const body = `<div class="wash-big">${ring(p, 150, 10)}<div class="wash-c"><b>${w.running ? (w.left !== null ? dur(w.left) : 'pierze') : esc(w.label)}</b><span class="sub">${w.running && Number.isFinite(w.prog) ? f1(w.prog, 0) + '% programu' : ''}</span></div></div>
    <div class="kv">${w.fin ? `<div><span>Koniec</span><b>${hhmm(w.fin)}</b></div>` : ''}<div><span>Stan</span><b>${esc(w.label)}</b></div>${w.since ? `<div><span>Od</span><b>${esc(rel(w.since))}</b></div>` : ''}${hc.door && ok(hc.door) ? `<div><span>Drzwi</span><b>${esc(DOOR_PL[sv(hc.door)] || sv(hc.door))}</b></div>` : ''}${hc.remote ? `<div><span>Zdalny start</span><b class="${sv(hc.remote) === 'on' ? '' : 'warnc'}">${sv(hc.remote) === 'on' ? 'włączony' : 'wyłączony na pralce'}</b></div>` : ''}</div>
    ${washBtns(w, hc, true)}
    ${hc.prog && ok(hc.prog) && !w.running ? `<h3 class="sub-h">Program</h3><div class="chips wrap">${(attr(hc.prog, 'options') || []).map((o) => `<button class="chip ${o === sv(hc.prog) ? 'on' : ''}" data-act="opt:${esc(hc.prog)}:${esc(o)}" aria-pressed="${o === sv(hc.prog)}">${esc(o)}</button>`).join('')}</div>` : (hc.prog && ok(hc.prog) ? `<p class="muted">Program: ${esc(sv(hc.prog))}</p>` : '')}
    ${hc.lock && ok(hc.lock) ? hRow('Blokada przed dziećmi', '', sw(sv(hc.lock) === 'on', 'tgl:' + hc.lock, 'Blokada przed dziećmi')) : ''}`;
  return { title: 'Pralka', sub: w.running ? 'pierze' : esc(w.label), icon: 'wash', iconOn: w.running, body };
}
function shScene(kind) {
  const X = index(); const [, label, icon, scene] = scenes().find((x) => x[0] === kind);
  const g = garage(); const w = washer();
  const top = X.floors[0];
  const lightsAll = lightsOn();
  const lightsNight = X.floors.length > 1 ? lightsOn(X.floors.slice(1).flatMap((f) => lightsByFloor(f))) : lightsAll;
  const L = kind === 'night' ? lightsNight : lightsAll;
  const rows = [];
  if (kind !== 'film') {
    rows.push(`<div class="chk ${L.length ? '' : 'done'}"><span class="chk-i">${ic(L.length ? 'bulb' : 'check', 20)}</span><div><b>${kind === 'night' && X.floors.length > 1 ? 'Światła na dole' : 'Światła'}</b><span class="sub">${L.length ? L.length + ' ' + plural(L.length, 'włączone', 'włączone', 'włączonych') + ': ' + esc(L.slice(0, 3).map((e) => fname(e)).join(', ')) + (L.length > 3 ? '…' : '') : 'wyłączone'}</span></div>${L.length ? `<button class="btn ghost sm" data-act="offList:${esc(L.join(','))}">Wyłącz</button>` : ''}</div>`);
    if (g) rows.push(`<div class="chk ${g.open ? 'warn' : 'done'}"><span class="chk-i">${ic(g.open ? 'garage' : 'check', 20)}</span><div><b>Brama</b><span class="sub">${esc(g.label.toLowerCase())}</span></div>${g.open ? `<button class="btn ghost sm" data-act="coverClose:${esc(g.eid)}">Zamknij</button>` : ''}</div>`);
    if (w && w.running) rows.push(`<div class="chk info"><span class="chk-i">${ic('wash', 20)}</span><div><b>Pralka pierze</b><span class="sub">${w.fin ? 'skończy o ' + hhmm(w.fin) : esc(w.label)}</span></div></div>`);
  }
  if (kind === 'night') {
    const sc = school(); const tom = new Date(); tom.setDate(tom.getDate() + 1);
    sc.kids.forEach((k) => {
      const d = k.isToday ? null : k.day;
      if (d && d.count) rows.push(`<div class="chk info"><span class="chk-i">${ic('school', 20)}</span><div><b>${esc(k.name)} · ${esc(d.label || 'jutro')} ${esc(d.start)}-${esc(d.end)}</b><span class="sub">${k.exams[0] && k.exams[0].days_left <= 1 ? esc(k.exams[0].title || k.exams[0].kind) + ' · ' : ''}${k.pack.length ? 'spakuj: ' + esc(k.pack.slice(0, 4).join(', ')) + (k.pack.length > 4 ? '…' : '') : ''}</span></div></div>`);
    });
    const t = heatTarget(); if (t) rows.push(`<div class="chk info"><span class="chk-i">${ic('therm', 20)}</span><div><b>Ogrzewanie</b><span class="sub">cel ${f1(t.val)}° · teraz ${f1(houseTemp().t)}°</span></div></div>`);
  }
  const need = (L.length ? 1 : 0) + (g && g.open && kind !== 'film' ? 1 : 0);
  const primary = scene ? `<button class="btn wide" data-act="run:${esc(scene)}">${ic('sparkle', 18)}Uruchom: ${esc(fname(scene))}</button>`
    : kind === 'film' ? '<p class="muted">Brak sceny „Film”. Administrator może ją wskazać w Ustawieniach.</p>'
      : need ? `<button class="btn wide" data-act="doAll:${kind}">${ic('check', 18)}${kind === 'night' ? 'Wyłącz światła i zamknij bramę' : 'Wyłącz wszystko i zamknij bramę'}</button>` : '<p class="okc center">Wszystko gotowe.</p>';
  return { title: label, sub: kind === 'away' ? 'Sprawdź dom przed wyjściem' : kind === 'night' ? 'Dom na noc' : 'Scena', icon, body: `<div class="chks">${rows.join('')}</div>${primary}` };
}
function shMore() {
  const items = VIEWS.filter((v) => !['home', 'cams', 'lights', 'climate'].includes(v[0]) && (!v[3] || S.me.admin));
  return { title: 'Więcej', body: `<div class="menu">${items.map(([v, label, icon]) => `<button class="mi ${S.view === v ? 'on' : ''}" data-act="go:${v}"><span class="mi-i">${ic(icon, 22)}</span><span>${esc(label)}</span>${v === 'school' && school().unread > 0 ? '<i class="badge"></i>' : ''}${ic('right', 18)}</button>`).join('')}</div>` };
}
function shShot(file) {
  const s = (S.shots || []).find((x) => x.file === file); if (!s) return null;
  const url = s.url || API.shotUrl(s.file);
  const body = `${s.video ? `<video class="shot-big" controls playsinline preload="metadata" poster="${esc(s.thumb || '')}" src="${esc(url)}"></video>` : `<img class="shot-big" alt="Zrzut z kamery ${esc(camName('camera.' + s.camera))}" src="${esc(url)}">`}
    <div class="row-btns"><button class="btn" data-act="shareShot:${esc(file)}">${ic('share', 18)}Udostępnij</button><button class="btn ghost" data-act="openShot:${esc(file)}">${ic('expand', 18)}Otwórz</button><button class="btn ghost danger" data-act="delShot:${esc(file)}">${ic('trash', 18)}${S.delArm === file ? 'Na pewno usunąć?' : 'Usuń'}</button></div>`;
  return { title: s.title || camName('camera.' + s.camera), sub: esc(new Date(s.ts * 1000).toLocaleString('pl-PL')) + (s.crop ? ' · przybliżony kadr' : ''), icon: 'images', body, cls: 'sh-wide' };
}
function shEvent(id) {
  const ev = (S.events || []).find((x) => String(x.id) === String(id)); if (!ev) return null;
  const clip = API.eventClip(ev);
  const body = `${clip ? `<video class="shot-big" controls playsinline preload="metadata" poster="${esc(API.eventSnap(ev))}" src="${esc(clip)}"></video>` : `<img class="shot-big" alt="" src="${esc(API.eventSnap(ev))}">`}
    <div class="kv"><div><span>Obiekt</span><b>${esc(OBJ[ev.label] || ev.label)}</b></div><div><span>Pewność</span><b>${Number.isFinite(ev.score) ? Math.round(ev.score * 100) + '%' : '–'}</b></div><div><span>Kiedy</span><b>${esc(rel(ev.start * 1000))}</b></div>${ev.end ? `<div><span>Trwało</span><b>${Math.max(1, Math.round(ev.end - ev.start))} s</b></div>` : ''}</div>
    <button class="btn wide" data-act="camLive:${esc(camOfEvent(ev))}">${ic('live', 18)}Kamera na żywo</button>`;
  return { title: (OBJ[ev.label] || ev.label).replace(/^./, (x) => x.toUpperCase()) + ' · ' + camName(camOfEvent(ev)), sub: esc(new Date(ev.start * 1000).toLocaleString('pl-PL')) + (ev.zones && ev.zones.length ? ' · ' + esc(ev.zones.join(', ')) : ''), icon: 'walk', body, cls: 'sh-wide' };
}

// ------------------------------------------------------------------ akcje
function optimistic(e, state, attrs) {
  const p = S.states[e]; if (!p) return null;
  if (!S.opt[e]) S.opt[e] = { prev: p, t: Date.now() }; else S.opt[e].t = Date.now();
  S.states[e] = { ...p, state, attributes: { ...p.attributes, ...(attrs || {}) }, last_changed: new Date().toISOString() };
  return p;
}
function svcDomain(e) { const d = dom(e); return ['light', 'switch', 'fan', 'input_boolean', 'automation', 'cover', 'scene', 'script'].includes(d) ? d : 'homeassistant'; }
function toggleEntity(e) {
  if (!ok(e)) return;
  const on = sv(e) === 'on'; const prev = optimistic(e, on ? 'off' : 'on');
  buzz(); schedule();
  call(svcDomain(e), on ? 'turn_off' : 'turn_on', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } });
}
function turnOffList(list, msg) {
  list = list.filter((e) => sv(e) === 'on'); if (!list.length) return;
  const prev = list.map((e) => [e, dom(e) === 'light' ? attr(e, 'brightness') : null]);
  list.forEach((e) => optimistic(e, 'off')); buzz(12); schedule();
  const byDom = {}; list.forEach((e) => { const d = svcDomain(e); (byDom[d] = byDom[d] || []).push(e); });
  Object.entries(byDom).forEach(([d, ids]) => call(d, 'turn_off', { entity_id: ids }));
  toast(msg || ('Wyłączono ' + list.length + ' ' + plural(list.length, 'światło', 'światła', 'świateł')), {
    icon: 'bulb',
    undo: () => { prev.forEach(([e, b]) => { optimistic(e, 'on'); if (dom(e) === 'light' && b) call('light', 'turn_on', { entity_id: e, brightness: b }); else call(svcDomain(e), 'turn_on', { entity_id: e }); }); schedule(); toast('Przywrócono'); },
  });
}
function setBri(e, pct) {
  pct = Math.round(pct);
  if (pct <= 0) { optimistic(e, 'off'); call('light', 'turn_off', { entity_id: e }); } else { optimistic(e, 'on', { brightness: Math.round(pct * 2.55) }); call('light', 'turn_on', { entity_id: e, brightness_pct: pct }); }
  schedule();
}
function coverDo(e, what) {
  const prev = optimistic(e, what === 'open' ? 'opening' : 'closing'); schedule(); buzz(25);
  call('cover', what === 'open' ? 'open_cover' : 'close_cover', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } else toast(what === 'open' ? 'Brama się otwiera' : 'Brama się zamyka', { icon: 'garage' }); });
}
async function shareShot(s) {
  if (API.demo) { toast('W podglądzie udostępnianie jest wyłączone. W HA zadziała.', { icon: 'info' }); return; }
  const url = s.url || API.shotUrl(s.file);
  const name = (s.file || 'zrzut.jpg').split('/').pop();
  try {
    const blob = await (await fetch(url)).blob();
    const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Zrzut z kamery' }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    toast('Pobrano ' + name, { icon: 'images' });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    window.open(url, '_blank');
  }
}
const ACT = {
  show: (a) => Show.trigger(a),
  go: (v) => { if (S.sheet) closeSheet(); go(v); },
  closeSheet: () => closeSheet(),
  sheet: (a) => { const [t, ...rest] = a.split(':'); openSheet(t, rest.join(':')); },
  toggle: (_, el) => toggleEntity(el.dataset.e),
  allOff: () => turnOffList(lightsOn()),
  offList: (a) => turnOffList(a.split(',')),
  room: (id) => { const r = index().rooms.find((x) => x.id === id); if (!r) return; const on = lightsOn(r.lights); if (on.length) turnOffList(on); else { r.lights.forEach((e) => optimistic(e, 'on')); const byDom = {}; r.lights.forEach((e) => { const d = svcDomain(e); (byDom[d] = byDom[d] || []).push(e); }); Object.entries(byDom).forEach(([d, ids]) => call(d, 'turn_on', { entity_id: ids })); schedule(); } },
  floor: (id) => openSheet('floor', id),
  gate: () => openSheet('gate'),
  num: (a) => {
    const i = a.lastIndexOf(':'); const e = a.slice(0, i); const d = +a.slice(i + 1); if (!S.states[e]) return;
    const step = +(attr(e, 'step') ?? 1); const mn = +(attr(e, 'min') ?? -1e9); const mx = +(attr(e, 'max') ?? 1e9); const cur = num(e); if (!Number.isFinite(cur)) return;
    const v = +clamp(Math.round((cur + d * step) / step) * step, mn, mx).toFixed(3);
    optimistic(e, String(v)); schedule(); buzz(5);
    S.numT = S.numT || {}; clearTimeout(S.numT[e]); S.numT[e] = setTimeout(() => call(dom(e) === 'number' ? 'number' : 'input_number', 'set_value', { entity_id: e, value: v }), 700);
  },
  opt: (a) => { const i = a.indexOf(':'); const e = a.slice(0, i); const o = a.slice(i + 1); if (!S.states[e]) return; const prev = optimistic(e, o); schedule(); buzz(6);
    call(dom(e) === 'input_select' ? 'input_select' : 'select', 'select_option', { entity_id: e, option: o }).then((r) => { if (r && !r.success && prev) { S.states[e] = prev; schedule(); } }); },
  tgl: (e) => toggleEntity(e),
  press: (e) => { call('button', 'press', { entity_id: e }); buzz(8); toast('Wysłane do urządzenia', { icon: 'check' }); },
  run: (e) => { call('script', 'turn_on', { entity_id: e }); buzz(8); toast('Uruchamiam', { icon: 'play' }); },
  vac: (cmd) => { const e = vacuumMain(); if (!e) return; call('vacuum', cmd, { entity_id: e }); buzz(8); toast({ start: 'Odkurzacz rusza', pause: 'Odkurzacz: pauza', return_to_base: 'Odkurzacz wraca do bazy', locate: 'Odkurzacz daje sygnał' }[cmd] || 'Wysłane', { icon: 'robot' }); },
  tm: (a) => {
    const i = a.lastIndexOf(':'); const e = a.slice(0, i); const d = +a.slice(i + 1); if (!S.states[e]) return;
    const [hh, mm] = String(sv(e)).split(':').map((x) => parseInt(x, 10) || 0);
    const t = (((hh * 60 + mm + d) % 1440) + 1440) % 1440; const v = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + ':00';
    optimistic(e, v); schedule(); buzz(5);
    S.numT = S.numT || {}; clearTimeout(S.numT[e]); S.numT[e] = setTimeout(() => call('input_datetime', 'set_datetime', { entity_id: e, time: v }), 700);
  },
  mp: (svc) => {
    const x = xbox(); if (!x) return; buzz(6);
    if (svc === 'mute') { call('media_player', 'volume_mute', { entity_id: x.mp, is_volume_muted: !x.muted }); optimistic(x.mp, sv(x.mp), { is_volume_muted: !x.muted }); schedule(); return; }
    if (svc === 'turn_on' || svc === 'turn_off') { optimistic(x.mp, svc === 'turn_on' ? 'on' : 'off'); schedule(); toast(svc === 'turn_on' ? 'Włączam Xboxa' : 'Wyłączam Xboxa', { icon: 'game' }); }
    call('media_player', svc, { entity_id: x.mp });
  },
  fan: (s) => { const e = vacuumMain(); if (!e) return; optimistic(e, sv(e), { fan_speed: s }); schedule(); call('vacuum', 'set_fan_speed', { entity_id: e, fan_speed: s }); },
  vol: (v) => {
    const e = 'input_number.glosnosc_glosnika'; if (!S.states[e]) return;
    S.states[e] = { ...S.states[e], state: String(+v) }; schedule();
    call('input_number', 'set_value', { entity_id: e, value: +v });
  },
  volTest: () => { call('script', 'turn_on', { entity_id: 'script.glosnik_test' }); toast('Głośnik mówi komunikat testowy', { icon: 'speaker' }); },
  bellTest: () => {
    const d = doorbell(); if (!d || !d.script) return;
    if (!S.bellArm) { S.bellArm = true; clearTimeout(S.bellArmT); S.bellArmT = setTimeout(() => { S.bellArm = false; schedule(); }, 4000); schedule(); return; }
    S.bellArm = false; clearTimeout(S.bellArmT); call('script', 'turn_on', { entity_id: d.script }); toast('Dzwonię próbnie', { icon: 'bell' });
  },
  washer: () => openSheet('washer'),
  cam: (_, el) => Viewer.open(el.dataset.e),
  camLive: (e) => { closeSheet(); Viewer.open(e); },
  tgt: (d) => { const t = heatTarget(); if (t && Number.isFinite(t.val)) { setTarget(t.val + (+d) * t.step); buzz(5); } },
  mode: (o) => { const e = index().roles.heat_mode; if (!e) return; const prev = optimistic(e, o); schedule(); call('input_select', 'select_option', { entity_id: e, option: o }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } }); },
  lfloor: (f) => { S.lightFloor = f; LS.set('lfloor', f); schedule(); },
  school: (t) => { S.schoolTab = t; LS.set('schoolTab', t); if (S.sheet) closeSheet(); go('school'); },
  mus: (cmd) => musCmd(cmd),
  mustab: (t) => { S.mus.tab = t; LS.set('musTab', t); schedule(); },
  musplay: (a) => musPlay(a),
  musq: () => musSearch(),
  musradio: () => musRadio(),
  musvol: (v) => musVol(+v),
  musout: (e) => musOut(e),
  medr: (v) => { MED.range = v; LS.set('medRange', v); MED.data = null; MED.who = ''; medLoad(true); schedule(); },
  medf: (v) => { MED.who = v; schedule(); },
  medp: (v) => { const [i, p] = v.split('.'); medToggle(+i, +p); },
  medm: () => { MED.manage = !MED.manage; schedule(); },
  meda: () => medAddPerson(),
  medx: (n) => { if (MED.data) medPeople(MED.data.people.filter((p) => p !== n)); },
  petr: (v) => { PET.range = v; LS.set('petRange', v); PET.data = null; petLoad(true); schedule(); },
  ptzpre: (n) => petPtz('preset_' + n),
  musbt: (v) => musBt(v),
  spkunlock: () => { setTimeout(() => { schedule(); toast('Dźwięk na tym ekranie włączony', { icon: 'speaker' }); }, 300); },
  muslast: () => musLastPlay(),
  stab: (t) => { S.schoolTab = t; LS.set('schoolTab', t); schedule(); },
  sday: (d) => { S.schoolDay = d; schedule(); },
  msgt: (id) => { S.msgOpen = S.msgOpen || {}; S.msgOpen[id] = !S.msgOpen[id]; schedule(); },
  autoToggle: (e) => { const on = sv(e) === 'on'; const prev = optimistic(e, on ? 'off' : 'on'); schedule(); call('automation', on ? 'turn_off' : 'turn_on', { entity_id: e }).then((r) => { if (!r.success && prev) { S.states[e] = prev; schedule(); } else toast((on ? 'Wyłączono: ' : 'Włączono: ') + fname(e)); }); },
  theme: (t) => { S.dev.theme = t; LS.set('theme', t); schedule(); },
  dev: (k) => { if (k === 'spk') { S.dev.spk = spkOn() ? '0' : '1'; LS.set('spk', S.dev.spk); if (S.dev.spk === '1') spkStart(true); else spkStop(); schedule(); return; } S.dev[k] = !S.dev[k]; LS.set(k, S.dev[k] ? '1' : '0'); if (k === 'kiosk') { ['saver', 'gate', 'dim'].forEach((x) => { S.dev[x] = S.dev.kiosk; LS.set(x, S.dev.kiosk ? '1' : '0'); }); } schedule(); },
  saverMin: (m) => { S.dev.saverMin = +m; LS.set('saverMin', m); schedule(); },
  saverNow: () => setTimeout(() => Saver.show(), 300),
  gateTest: () => { const c = gateCam(); if (c) Viewer.open(c, { alert: 'Test alertu' }); },
  saveRoles: async () => {
    const map = {}; document.querySelectorAll('select[data-role]').forEach((s) => { if (s.value) map[s.dataset.role] = s.value; });
    try { await API.saveSettings({ map }); toast('Zapisano dla wszystkich ekranów', { icon: 'check' }); } catch (e) { toast('Nie udało się zapisać'); }
  },
  event: (id) => openSheet('event', id),
  shot: (f) => { S.delArm = null; openSheet('shot', f); },
  shareShot: (f) => { const s = (S.shots || []).find((x) => x.file === f); if (s) shareShot(s); },
  openShot: (f) => { if (API.demo) { toast('W podglądzie otwieranie jest wyłączone. W HA zadziała.', { icon: 'info' }); return; } const s = (S.shots || []).find((x) => x.file === f); if (s) window.open(s.url || API.shotUrl(s.file), '_blank'); },
  delShot: async (f) => {
    if (S.delArm !== f) { S.delArm = f; schedule(); setTimeout(() => { if (S.delArm === f) { S.delArm = null; schedule(); } }, 4000); return; }
    try { await API.delShot(f); S.shots = (S.shots || []).filter((x) => x.file !== f); S.delArm = null; closeSheet(); toast('Usunięto zrzut'); } catch (e) { toast('Nie udało się usunąć'); }
  },
  undo: () => { const u = toastUndo; hideToast(); toastUndo = null; if (u) u(); },
  toastAct: () => { const t = document.getElementById('toast'); const f = t.toastAction; hideToast(); if (f) f(); },
  hs: (a) => { const i = a.lastIndexOf(':'); const e = a.slice(0, i); const [h, s2] = a.slice(i + 1).split(',').map(Number); optimistic(e, 'on', { hs_color: [h, s2] }); call('light', 'turn_on', { entity_id: e, hs_color: [h, s2] }); schedule(); buzz(); },
  bri: (a) => { const i = a.lastIndexOf(':'); setBri(a.slice(0, i), +a.slice(i + 1)); buzz(); },
  run: (e) => { call(dom(e), 'turn_on', { entity_id: e }).then((r) => { if (r.success) { toast('Gotowe: ' + fname(e), { icon: 'sparkle' }); closeSheet(); } }); },
  doAll: (kind) => {
    const X = index(); const L = kind === 'night' && X.floors.length > 1 ? lightsOn(X.floors.slice(1).flatMap((f) => lightsByFloor(f))) : lightsOn();
    if (L.length) turnOffList(L); const g = garage(); if (g && g.open) coverDo(g.eid, 'close');
    closeSheet();
  },
  coverClose: (e) => coverDo(e, 'close'),
  slideKey: (_, el, ev) => { if (ev.detail === 0) coverDo(el.dataset.e, el.dataset.do); },
  coverStop: (e) => { call('cover', 'stop_cover', { entity_id: e }); buzz(20); },
};
