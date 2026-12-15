// ------------------------------------------------------------------ dotyk: kliknięcia, przytrzymanie, suwaki, przeciąganie arkusza
function onClick(ev) {
  if (Date.now() - S.held < 650) { ev.preventDefault(); ev.stopPropagation(); return; }
  const el = ev.target.closest('[data-act]'); if (!el || el.disabled) return;
  if (el.closest('[data-stop]') && el.hasAttribute('data-stop')) return;
  const a = el.dataset.act; const i = a.indexOf(':');
  const name = i < 0 ? a : a.slice(0, i); const arg = i < 0 ? '' : a.slice(i + 1);
  const f = ACT[name]; if (!f) return;
  ev.preventDefault(); ev.stopPropagation();
  SFX.play(name === 'go' ? 'nav' : 'tap');
  f(arg, el, ev);
}
let holdT = 0; let holdStart = null;
function onDown(ev) {
  S.lastInput = Date.now();
  const sl = ev.target.closest('[data-slider]');
  if (sl) { startSlider(sl, ev); return; }
  const gr = ev.target.closest('[data-grab]');
  if (gr && !ev.target.closest('button') && !document.documentElement.classList.contains('wide')) { startSheetDrag(gr, ev); return; }
  const h = ev.target.closest('[data-hold]');
  if (h && !h.disabled) {
    holdStart = { x: ev.clientX, y: ev.clientY, el: h };
    clearTimeout(holdT);
    holdT = setTimeout(() => { if (!holdStart) return; S.held = Date.now(); h.classList.add('held'); setTimeout(() => h.classList.remove('held'), 300); buzz(18); openSheet(h.dataset.hold, h.dataset.e); holdStart = null; }, 460);
  }
}
function onMove(ev) {
  if (holdStart && Math.hypot(ev.clientX - holdStart.x, ev.clientY - holdStart.y) > 10) { clearTimeout(holdT); holdStart = null; }
  if (S.drag) S.drag.move(ev);
  const ch = ev.target.closest && ev.target.closest('svg[data-chart]');
  if (ch) chartHover(ch, ev);
}
function onUp(ev) {
  clearTimeout(holdT); holdStart = null;
  if (S.drag) { const d = S.drag; S.drag = null; d.up(ev); }
}
function startSlider(el, ev) {
  ev.preventDefault();
  const kind = el.dataset.slider; const e = el.dataset.e;
  try { el.setPointerCapture(ev.pointerId); } catch (x) { /* stary przeglądarka */ }
  const r = el.getBoundingClientRect();
  let last = 0; let val = null; let moved = false;
  if (kind === 'bri') {
    const set = (cy) => { val = clamp(Math.round((r.bottom - cy) / r.height * 100), 0, 100); el.style.setProperty('--v', val + '%'); el.classList.toggle('on', val > 0); const l = el.querySelector('.vl'); if (l) l.textContent = val ? val + '%' : 'Wył.'; el.setAttribute('aria-valuenow', val); };
    set(ev.clientY);
    S.drag = { el, move(m) { moved = true; set(m.clientY); if (Date.now() - last > 320) { last = Date.now(); setBriQuiet(e, val); } }, up() { setBri(e, val); buzz(6); } };
  } else if (kind === 'ct') {
    const mn = +el.dataset.min; const mx = +el.dataset.max;
    const set = (cx) => { const f = clamp((cx - r.left) / r.width, 0, 1); val = Math.round((mn + f * (mx - mn)) / 50) * 50; el.style.setProperty('--v', (f * 100).toFixed(1) + '%'); const l = el.closest('.ctl').querySelector('[data-ctv]'); if (l) l.textContent = val + ' K'; };
    set(ev.clientX);
    S.drag = { el, move(m) { set(m.clientX); }, up() { optimistic(e, 'on', { color_temp_kelvin: val }); call('light', 'turn_on', { entity_id: e, color_temp_kelvin: val }); buzz(6); schedule(); } };
  } else if (kind === 'dial') {
    const t = heatTarget(); if (!t) return;
    const wrap = el.closest('.dial-wrap');
    const set = (cx, cy) => {
      const rr = el.getBoundingClientRect(); const x = cx - (rr.left + rr.width / 2); const y = cy - (rr.top + rr.height / 2);
      let a = Math.atan2(y, x) * 180 / Math.PI; let rel2 = (a - 135 + 720) % 360; if (rel2 > 270) rel2 = rel2 > 315 ? 0 : 270;
      const v = clamp(Math.round((t.min + rel2 / 270 * (t.max - t.min)) / t.step) * t.step, t.min, t.max);
      if (v === val) return; val = v; buzz(4);
      if (t.kind === 'input') S.states[t.eid] = { ...S.states[t.eid], state: String(v) }; else S.states[t.eid] = { ...S.states[t.eid], attributes: { ...S.states[t.eid].attributes, temperature: v } };
      TPL.innerHTML = dial({ ...t, val: v }, houseTemp().t, parseInt(wrap.style.getPropertyValue('--size'), 10) || 300);
      const nw = TPL.content.firstElementChild; S.bypass = true; morph(wrap, nw); S.bypass = false;
    };
    set(ev.clientX, ev.clientY);
    S.drag = { el, move(m) { moved = true; set(m.clientX, m.clientY); }, up() { if (val !== null) setTarget(val, true); } };
  } else if (kind === 'slide') {
    const track = el.parentElement; const tr = track.getBoundingClientRect(); const kr = el.getBoundingClientRect();
    const max = tr.width - kr.width - 8; const x0 = ev.clientX; let off = 0;
    const fill = track.querySelector('.slide-fill');
    el.style.transition = 'none'; if (fill) fill.style.transition = 'none';
    const k = S.scale || 1; const max2 = max / k;
    const set = (cx) => { off = clamp((cx - x0) / k, 0, max2); el.style.transform = `translateX(${off}px)`; if (fill) fill.style.width = (off + kr.width + 4) + 'px'; track.style.setProperty('--p', (off / max2).toFixed(2)); };
    S.drag = {
      el, move(m) { moved = true; set(m.clientX); },
      up(u) {
        el.style.transition = ''; if (fill) fill.style.transition = '';
        if (off > max2 * 0.86) {
          el.style.transform = `translateX(${max2}px)`; S.held = Date.now();
          coverDo(e, el.dataset.do);
          setTimeout(() => { el.style.transform = ''; if (fill) fill.style.width = ''; track.style.setProperty('--p', 0); }, 1400);
        } else {
          el.style.transform = ''; if (fill) fill.style.width = ''; track.style.setProperty('--p', 0);
          if (!moved || off < 6) { track.classList.remove('nudge'); void track.offsetWidth; track.classList.add('nudge'); }
        }
      },
    };
  }
}
let briQuietT = 0;
function setBriQuiet(e, pct) {
  clearTimeout(briQuietT);
  if (pct > 0) call('light', 'turn_on', { entity_id: e, brightness_pct: pct }, true);
}
function startSheetDrag(gr, ev) {
  const sh = gr.closest('.sheet'); if (!sh) return;
  const y0 = ev.clientY; let dy = 0; const t0 = Date.now();
  sh.style.transition = 'none';
  S.drag = {
    el: sh,
    move(m) { dy = Math.max(0, (m.clientY - y0) / (S.scale || 1)); sh.style.transform = `translateY(${dy}px)`; },
    up() { sh.style.transition = ''; const fast = dy > 40 && Date.now() - t0 < 250; if (dy > 120 || fast) { sh.style.transform = 'translateY(100%)'; closeSheet(); } else sh.style.transform = ''; },
  };
}
function onKey(ev) {
  S.lastInput = Date.now();
  if (Saver.on) { Saver.hide(); ev.preventDefault(); return; }
  if (Viewer.el) { Viewer.key(ev); return; }
  if (ev.key === 'Escape' && S.sheet) { closeSheet(); return; }
  const t = ev.target;
  if (t && t.getAttribute && t.getAttribute('role') === 'slider' && t.dataset.slider === 'dial' && (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft')) {
    ev.preventDefault(); ACT.tgt(ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 1 : -1);
  }
  if (t && t.dataset && t.dataset.slider === 'bri' && /Arrow/.test(ev.key)) { ev.preventDefault(); const e = t.dataset.e; setBri(e, clamp(brightness(e) + (ev.key === 'ArrowUp' || ev.key === 'ArrowRight' ? 10 : -10), 0, 100)); }
}
