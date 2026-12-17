// Maintenance work orders (with photos and recurring items) and the tappable building map.
import { esc, money, fmtDate, todayISO, addDaysISO, toast, sheet, closeSheet, busy, formData } from './ui.js';
import { PLACEHOLDER_ROOMS } from './rooms.js';

const PRI = { urgent: ['Urgent', 'red'], normal: ['Normal', ''], low: ['Low', 'blue'] };
const STATUSES = ['open', 'in progress', 'done'];
const REPEAT = { '': 'One time', monthly: 'Every month', quarterly: 'Every 3 months', yearly: 'Every year' };
const REPEAT_DAYS = { monthly: 30, quarterly: 91, yearly: 365 };
const ui = { filter: 'open', when: 'today', editing: false, sel: '' };
const priRank = (w) => ({ urgent: 0, normal: 1, low: 2 }[w.priority] ?? 1);

// ---------- Maintenance ----------
export function maint(ctx) {
  const { store, param } = ctx;
  const all = store.list('workorders');
  const rooms = Object.fromEntries(store.list('rooms').map((r) => [r.id, r]));
  const f = ui.filter;
  const rows = all.filter((w) => f === 'all' || (f === 'recurring' ? !!w.recurring : f === 'open' ? w.status !== 'done' : w.status === f))
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || priRank(a) - priRank(b) || (a.due || '9').localeCompare(b.due || '9'));
  const open = all.filter((w) => w.status !== 'done'), t = todayISO();
  const canOffice = store.canWrite('workorders');
  const html = `<div class="pagehead"><div><h1>Maintenance</h1><p>${open.length} open${open.length ? ` · ${money(open.reduce((s, w) => s + (Number(w.cost) || 0), 0))} estimated` : ''}</p></div>
    <div class="actions"><button class="btn small primary" type="button" id="newwo">${canOffice ? 'New work order' : 'Report a problem'}</button></div></div>
    ${all.length ? `<div class="chips" role="group" aria-label="Filter">${[['open', 'Open'], ['in progress', 'In progress'], ['done', 'Done'], ['recurring', 'Recurring'], ['all', 'All']].map(([k, l]) => `<button type="button" class="chipbtn" data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
    <div class="card" style="padding:4px 12px"><ul class="list">${rows.map((w) => `<li><button class="row" type="button" data-wo="${esc(w.id)}"><span class="main"><b>${esc(w.title)}</b>
      <small>${esc([rooms[w.roomId] && rooms[w.roomId].name, w.who, w.due && (w.status !== 'done' && w.due < t ? 'overdue ' : 'due ') + fmtDate(w.due, { month: 'short', day: 'numeric' }), w.recurring && '↻ ' + REPEAT[w.recurring]].filter(Boolean).join(' · '))}</small></span>
      <span class="end">${w.status === 'done' ? '<span class="chip green">Done</span>' : `<span class="chip ${PRI[w.priority] ? PRI[w.priority][1] : ''}">${w.status === 'in progress' ? 'In progress' : (PRI[w.priority] || PRI.normal)[0]}</span>`}${w.cost ? `<br>${money(w.cost)}` : ''}</span></button></li>`).join('') || '<li class="empty"><p>Nothing here.</p></li>'}</ul></div>`
    : `<div class="card empty"><div class="art" aria-hidden="true">🔧</div><h3>No work orders yet</h3><p>Track repairs and upkeep: what, where, who's on it, priority, status and cost, with photos. Add recurring items like HVAC filters, the boiler and gutters so they come back around on their own.</p>
      <div class="btns"><button class="btn primary" type="button" id="newwo2">${canOffice ? 'Add the first one' : 'Report a problem'}</button>${canOffice ? '<button class="btn" type="button" id="starter">Add common recurring items</button>' : ''}</div></div>`}`;
  return { html, mount(root) {
    root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { ui.filter = b.dataset.f; ctx.render(); });
    root.querySelectorAll('#newwo, #newwo2').forEach((b) => b.onclick = () => woSheet(ctx, null));
    root.querySelectorAll('[data-wo]').forEach((b) => b.onclick = () => woSheet(ctx, store.get('workorders', b.dataset.wo)));
    const st = root.querySelector('#starter');
    if (st) st.onclick = (e) => busy(e.target, async () => {
      for (const [title, recurring] of [['Replace HVAC filters', 'quarterly'], ['Boiler inspection', 'yearly'], ['Clean gutters', 'yearly'], ['Test fire extinguishers', 'yearly'], ['Check smoke detectors', 'yearly']])
        await store.add('workorders', { title, recurring, priority: 'normal', status: 'open', due: addDaysISO(todayISO(), 14), created: todayISO(), roomId: '', who: '', cost: null, notes: '' });
      toast('Added 5 recurring items. Set who and when on each.');
    });
    if (param && store.get('workorders', param)) { const w = store.get('workorders', param); history.replaceState(null, '', '#/maint'); woSheet(ctx, w); }
  } };
}

export function woSheet(ctx, w, preset = {}) {
  const { store } = ctx;
  const isNew = !w; w = w || Object.assign({ status: 'open', priority: 'normal', created: todayISO(), recurring: '' }, preset);
  const office = store.canWrite('workorders');
  const ro = !isNew && !office ? 'disabled' : '';
  const rooms = store.list('rooms').sort((a, b) => a.name.localeCompare(b.name));
  sheet(isNew ? (office ? 'New work order' : 'Report a problem') : w.title, `<form id="wf">
    <label class="fld"><span>What needs doing</span><input name="title" value="${esc(w.title)}" required ${ro} placeholder="e.g. Leak over back pew"></label>
    <label class="fld"><span>Where</span><select name="roomId" ${ro}><option value="">—</option>${rooms.map((r) => `<option value="${esc(r.id)}" ${r.id === w.roomId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    ${office ? `<div class="cols2"><label class="fld"><span>Who's on it</span><input name="who" value="${esc(w.who)}" ${ro}></label>
    <label class="fld"><span>Priority</span><select name="priority" ${ro}>${Object.entries(PRI).map(([k, [l]]) => `<option value="${k}" ${w.priority === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld"><span>Status</span><select name="status" ${ro}>${STATUSES.map((s) => `<option ${w.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="fld"><span>Cost ($)</span><input name="cost" data-num inputmode="decimal" value="${esc(w.cost ?? '')}" ${ro}></label>
    <label class="fld"><span>Due</span><input name="due" type="date" value="${esc(w.due)}" ${ro}></label>
    <label class="fld"><span>Repeats</span><select name="recurring" ${ro}>${Object.entries(REPEAT).map(([k, l]) => `<option value="${k}" ${(w.recurring || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>`
    : `<label class="fld"><span>Priority</span><select name="priority" ${ro}>${Object.entries(PRI).map(([k, [l]]) => `<option value="${k}" ${w.priority === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
       ${!isNew ? `<p><span class="chip">${esc(w.status)}</span>${w.who ? ' ' + esc(w.who) + ' is on it.' : ''}</p>` : ''}`}
    <label class="fld"><span>Notes</span><textarea name="notes" ${ro}>${esc(w.notes)}</textarea></label>
    ${!isNew ? `<div class="fld"><span class="muted" style="font-size:13px">Photos</span><div class="photos" id="ph"><div class="skel" style="width:96px;height:96px"></div></div>
      ${office ? '<label class="btn small" style="margin-top:8px">Add photo<input type="file" accept="image/*" id="phin" class="sr"></label>' : ''}</div>` : ''}
    ${isNew || office ? `<div class="sheet-foot">${!isNew && office ? '<button class="btn danger" type="button" id="wdel">Delete</button>' : ''}<button class="btn primary" type="submit">${isNew ? (office ? 'Add work order' : 'Send to the office') : 'Save'}</button></div>` : ''}</form>`, (d) => {
    const f = d.querySelector('#wf');
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      busy(f.querySelector('[type=submit]'), async () => {
        const row = Object.assign({}, w, x);
        if (row.status === 'done' && w.status !== 'done') row.doneAt = todayISO();
        if (row.status !== 'done') delete row.doneAt;
        if (isNew) { row.created = todayISO(); await store.add('workorders', row); }
        else {
          await store.set('workorders', w.id, row);
          if (row.recurring && row.status === 'done' && w.status !== 'done') {
            const next = addDaysISO(row.due || todayISO(), REPEAT_DAYS[row.recurring]);
            await store.add('workorders', Object.assign({}, row, { id: undefined, status: 'open', due: next, created: todayISO(), cost: row.cost }));
            toast(`Done. Next one scheduled for ${fmtDate(next)}`); closeSheet(); return;
          }
        }
        closeSheet(); toast(isNew ? (office ? 'Work order added' : 'Sent. The office will take it from here.') : 'Saved');
      });
    };
    const del = d.querySelector('#wdel');
    if (del) del.onclick = async () => { await store.remove('workorders', w.id); closeSheet(); toast('Work order deleted', () => store.set('workorders', w.id, w)); };
    if (!isNew) {
      const drawPhotos = async () => {
        const ph = d.querySelector('#ph'); if (!ph) return;
        try {
          const list = await store.photos(w.id);
          ph.innerHTML = list.map((p) => `<figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="Photo of ${esc(w.title)}"></a>${office ? `<button type="button" data-pdel="${esc(p.id)}" aria-label="Remove photo">✕</button>` : ''}</figure>`).join('') || '<span class="muted" style="font-size:14px">No photos.</span>';
          ph.querySelectorAll('[data-pdel]').forEach((b) => b.onclick = async () => { const p = list.find((x) => x.id === b.dataset.pdel); await store.removePhoto(w.id, p.id); drawPhotos(); toast('Photo removed', async () => { await store.addPhoto(w.id, p.url); drawPhotos(); }); });
        } catch { ph.innerHTML = '<span class="muted">Couldn\'t load photos.</span>'; }
      };
      drawPhotos();
      const pin = d.querySelector('#phin');
      if (pin) pin.onchange = async () => { const file = pin.files[0]; if (!file) return; toast('Adding photo…');
        try { await store.addPhoto(w.id, await shrink(file)); drawPhotos(); toast('Photo added'); } catch { toast("That photo didn't upload. Try a smaller one."); } };
    }
  });
}

// Photos are stored small (≤1000px JPEG) so they fit in the database on the free plan.
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.72, url = c.toDataURL('image/jpeg', q);
      while (url.length > 700000 && q > 0.3) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
      URL.revokeObjectURL(img.src); url.length > 900000 ? rej(new Error('too big')) : res(url);
    };
    img.onerror = rej; img.src = URL.createObjectURL(file);
  });
}

// ---------- Building map ----------
function occurrences(bookings, from, to) {
  const out = [];
  for (const b of bookings) {
    if (!b.date) continue;
    if (b.repeat === 'weekly') {
      let d = b.date; while (d < from) d = addDaysISO(d, 7);
      for (; d <= to; d = addDaysISO(d, 7)) out.push(Object.assign({}, b, { on: d }));
    } else if (b.date >= from && b.date <= to) out.push(Object.assign({}, b, { on: b.date }));
  }
  return out.sort((a, b) => (a.on + a.start < b.on + b.start ? -1 : 1));
}

export function map(ctx) {
  const { store } = ctx;
  const rooms = store.list('rooms');
  const office = store.canWrite('rooms');
  if (!rooms.length) return { html: `<div class="pagehead"><div><h1>Building</h1><p>What's happening in each room of the church and school.</p></div></div>
    <div class="card empty"><div class="art" aria-hidden="true">🏛️</div><h3>No floor plan yet</h3><p>Start with a placeholder layout (sanctuary, fellowship hall, classrooms, gym…) and drag the rooms into place once you have the real plan.</p>
    ${office ? '<div class="btns"><button class="btn primary" type="button" id="seedRooms">Start with placeholder rooms</button></div>' : '<p class="lock">The office sets up the floor plan.</p>'}</div>`,
  mount: (r) => { const b = r.querySelector('#seedRooms'); if (b) b.onclick = (e) => busy(e.target, async () => { for (const x of PLACEHOLDER_ROOMS) await store.set('rooms', x.id, x); toast('Placeholder rooms added. Tap Edit layout to move them.'); }); } };

  const t = todayISO(), to = ui.when === 'today' ? t : addDaysISO(t, 6);
  const occ = occurrences(store.list('bookings'), t, to);
  const open = store.list('workorders').filter((w) => w.status !== 'done');
  const html = `<div class="pagehead"><div><h1>Building</h1><p>${ui.editing ? 'Drag rooms to move them; drag the gold corner to resize. Tap a room to rename it.' : 'Tap a room to see what’s booked and what needs fixing.'}</p></div>
    <div class="actions">${office ? `<button class="btn small ${ui.editing ? 'primary' : ''}" type="button" id="edit">${ui.editing ? 'Done editing' : 'Edit layout'}</button>` : ''}${office && ui.editing ? '<button class="btn small" type="button" id="addRoom">Add room</button>' : ''}${office && !ui.editing ? '<button class="btn small primary" type="button" id="book">Book a room</button>' : ''}</div></div>
    ${ui.editing ? '' : `<div class="chips" role="group" aria-label="When">${[['today', 'Today'], ['week', 'This week']].map(([k, l]) => `<button type="button" class="chipbtn" data-when="${k}" aria-pressed="${ui.when === k}">${l}</button>`).join('')}</div>`}
    <div class="mapwrap"><div class="map ${ui.editing ? 'editing' : ''}" id="map">${rooms.map((r) => {
      const rb = occ.filter((o) => o.roomId === r.id), rw = open.filter((w) => w.roomId === r.id);
      const [x, y, w, h] = [r.x, r.y, r.w, r.h].map((v) => Number(v) || 0);
      return `<button type="button" class="room ${rb.length ? 'busy' : ''} ${rw.length ? 'fix' : ''} ${ui.sel === r.id ? 'sel' : ''}" data-room="${esc(r.id)}"
        style="left:${x}%;top:${(y / 60) * 100}%;width:${w}%;height:${(h / 60) * 100}%" aria-label="${esc(r.name)}${rb.length ? `, ${rb.length} booked` : ''}${rw.length ? `, ${rw.length} repairs` : ''}">
        <b>${esc(r.name)}</b>${!ui.editing ? `<span class="tags">${rb.length ? `📅${rb.length}` : ''} ${rw.length ? `🔧${rw.length}` : ''}</span>` : '<i class="handle" aria-hidden="true"></i>'}</button>`;
    }).join('')}</div></div>
    <div class="legend"><span><i style="background:var(--green-bg);border:1px solid var(--good)"></i>Booked ${ui.when === 'today' ? 'today' : 'this week'}</span><span><i style="background:var(--warn)"></i>Open repair</span></div>
    ${!ui.editing ? `<div class="card" style="margin-top:14px"><h2>${ui.when === 'today' ? 'Today' : 'This week'}</h2>${occ.length ? `<ul class="list">${occ.map((o) => `<li><button class="row" type="button" data-bk="${esc(o.id)}"><span class="main"><b>${esc(o.title)}</b><small>${esc((rooms.find((r) => r.id === o.roomId) || {}).name || '')}${o.repeat === 'weekly' ? ' · weekly' : ''}</small></span><span class="end">${ui.when === 'today' ? '' : fmtDate(o.on, { weekday: 'short' }) + ' '}${esc(o.start)}–${esc(o.end)}</span></button></li>`).join('')}</ul>` : `<p class="muted">Nothing booked ${ui.when === 'today' ? 'today' : 'this week'}.</p>`}</div>` : ''}`;
  return { html, mount(root) {
    root.querySelectorAll('[data-when]').forEach((b) => b.onclick = () => { ui.when = b.dataset.when; ctx.render(); });
    const e = root.querySelector('#edit'); if (e) e.onclick = () => { ui.editing = !ui.editing; ctx.render(); };
    const bk = root.querySelector('#book'); if (bk) bk.onclick = () => bookSheet(ctx, null);
    root.querySelectorAll('[data-bk]').forEach((b) => b.onclick = () => bookSheet(ctx, store.get('bookings', b.dataset.bk)));
    const ar = root.querySelector('#addRoom');
    if (ar) ar.onclick = async () => { const id = await store.add('rooms', { name: 'New room', building: 'Church', x: 40, y: 24, w: 14, h: 10 }); ui.sel = id; roomEdit(ctx, store.get('rooms', id)); };
    const mapEl = root.querySelector('#map');
    if (ui.editing) dragRooms(ctx, mapEl);
    else root.querySelectorAll('[data-room]').forEach((b) => b.onclick = () => { ui.sel = b.dataset.room; roomSheet(ctx, store.get('rooms', b.dataset.room), occ, open); });
  } };
}

function dragRooms(ctx, mapEl) {
  const { store } = ctx;
  let drag = null;
  mapEl.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-room]'); if (!el) return;
    const r = store.get('rooms', el.dataset.room);
    drag = { el, r, resize: e.target.classList.contains('handle'), sx: e.clientX, sy: e.clientY, moved: false, rect: mapEl.getBoundingClientRect(), now: Object.assign({}, r) };
    el.setPointerCapture(e.pointerId);
  });
  mapEl.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.sx) / drag.rect.width) * 100, dy = ((e.clientY - drag.sy) / drag.rect.height) * 60;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) return;
    drag.moved = true;
    const n = drag.now, r = drag.r, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
    if (drag.resize) { n.w = clamp(r.w + dx, 4, 100 - r.x); n.h = clamp(r.h + dy, 4, 60 - r.y); }
    else { n.x = clamp(r.x + dx, 0, 100 - r.w); n.y = clamp(r.y + dy, 0, 60 - r.h); }
    Object.assign(drag.el.style, { left: n.x + '%', top: (n.y / 60) * 100 + '%', width: n.w + '%', height: (n.h / 60) * 100 + '%' });
  });
  const end = async () => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved) await store.set('rooms', d.r.id, d.now).catch(() => toast("Couldn't save that move."));
    else roomEdit(ctx, d.r);
  };
  mapEl.addEventListener('pointerup', end); mapEl.addEventListener('pointercancel', () => { drag = null; ctx.render(); });
}

function roomEdit(ctx, r) {
  const { store } = ctx;
  sheet('Edit room', `<form id="rf"><label class="fld"><span>Name</span><input name="name" value="${esc(r.name)}" required></label>
    <label class="fld"><span>Building</span><input name="building" list="blist" value="${esc(r.building)}"><datalist id="blist"><option value="Church"><option value="School"><option value="Grounds"></datalist></label>
    <div class="sheet-foot"><button class="btn danger" type="button" id="rdel">Remove room</button><button class="btn primary" type="submit">Save</button></div></form>`, (d) => {
    const f = d.querySelector('#rf');
    f.onsubmit = (e) => { e.preventDefault(); busy(f.querySelector('[type=submit]'), async () => { await store.set('rooms', r.id, Object.assign({}, r, formData(f))); closeSheet(); toast('Room saved'); }); };
    d.querySelector('#rdel').onclick = async () => { await store.remove('rooms', r.id); closeSheet(); toast(`Removed ${r.name}`, () => store.set('rooms', r.id, r)); };
  });
}

function roomSheet(ctx, r, occ, open) {
  const { store } = ctx;
  const rb = occ.filter((o) => o.roomId === r.id), rw = open.filter((w) => w.roomId === r.id);
  const office = store.canWrite('bookings');
  sheet(r.name, `<p class="muted" style="margin-top:0">${esc(r.building || '')}</p>
    <h3 style="font-size:16px;margin:8px 0 4px">${ui.when === 'today' ? 'Today' : 'This week'}</h3>
    ${rb.length ? `<ul class="list">${rb.map((o) => `<li><div class="row"><span class="main"><b>${esc(o.title)}</b><small>${fmtDate(o.on, { weekday: 'long', month: 'short', day: 'numeric' })}</small></span><span class="end">${esc(o.start)}–${esc(o.end)}</span></div></li>`).join('')}</ul>` : '<p class="muted">Nothing booked.</p>'}
    <h3 style="font-size:16px;margin:14px 0 4px">Repairs</h3>
    ${rw.length ? `<ul class="list">${rw.map((w) => `<li><button class="row" type="button" data-wo="${esc(w.id)}"><span class="main"><b>${esc(w.title)}</b><small>${esc(w.status)}${w.who ? ' · ' + esc(w.who) : ''}</small></span><span class="end">›</span></button></li>`).join('')}</ul>` : '<p class="muted">No open repairs.</p>'}
    <div class="sheet-foot">${office ? '<button class="btn" type="button" id="rbook">Book this room</button>' : ''}<button class="btn primary" type="button" id="rfix">Report a problem here</button></div>`, (d) => {
    d.querySelectorAll('[data-wo]').forEach((b) => b.onclick = () => woSheet(ctx, store.get('workorders', b.dataset.wo)));
    const bb = d.querySelector('#rbook'); if (bb) bb.onclick = () => bookSheet(ctx, null, r.id);
    d.querySelector('#rfix').onclick = () => woSheet(ctx, null, { roomId: r.id });
  });
}

function bookSheet(ctx, b, roomId) {
  const { store } = ctx;
  const isNew = !b; b = b || { roomId: roomId || '', date: todayISO(), start: '09:00', end: '10:00', repeat: '' };
  const office = store.canWrite('bookings');
  const dis = office ? '' : 'disabled';
  const rooms = store.list('rooms').sort((a, c) => a.name.localeCompare(c.name));
  sheet(isNew ? 'Book a room' : b.title, `<form id="bf">
    <label class="fld"><span>What</span><input name="title" value="${esc(b.title)}" required ${dis} placeholder="e.g. Bible study"></label>
    <label class="fld"><span>Room</span><select name="roomId" required ${dis}>${rooms.map((r) => `<option value="${esc(r.id)}" ${r.id === b.roomId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
    <div class="cols2"><label class="fld"><span>Date</span><input type="date" name="date" value="${esc(b.date)}" required ${dis}></label>
    <label class="fld"><span>Repeats</span><select name="repeat" ${dis}><option value="">One time</option><option value="weekly" ${b.repeat === 'weekly' ? 'selected' : ''}>Every week</option></select></label>
    <label class="fld"><span>Start</span><input type="time" name="start" value="${esc(b.start)}" required ${dis}></label>
    <label class="fld"><span>End</span><input type="time" name="end" value="${esc(b.end)}" required ${dis}></label></div>
    <p id="clash" class="warn" style="font-size:14px"></p>
    ${office ? `<div class="sheet-foot">${isNew ? '' : '<button class="btn danger" type="button" id="bdel">Delete</button>'}<button class="btn primary" type="submit">${isNew ? 'Book it' : 'Save'}</button></div>` : ''}</form>`, (d) => {
    const f = d.querySelector('#bf');
    const check = () => {
      const x = formData(f);
      const hits = occurrences(store.list('bookings').filter((o) => o.id !== b.id && o.roomId === x.roomId), x.date, x.date).filter((o) => o.start < x.end && x.start < o.end);
      d.querySelector('#clash').textContent = hits.length ? `Heads up: ${hits.map((h) => `${h.title} (${h.start}–${h.end})`).join(', ')} is already in this room then.` : '';
    };
    f.addEventListener('change', check); check();
    if (!office) return;
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      if (x.end <= x.start) { d.querySelector('#clash').textContent = 'End time needs to be after the start time.'; return; }
      busy(f.querySelector('[type=submit]'), async () => { if (isNew) await store.add('bookings', x); else await store.set('bookings', b.id, Object.assign({}, b, x)); closeSheet(); toast(isNew ? 'Booked' : 'Saved'); });
    };
    const del = d.querySelector('#bdel');
    if (del) del.onclick = async () => { await store.remove('bookings', b.id); closeSheet(); toast('Booking deleted', () => store.set('bookings', b.id, b)); };
  });
}
