// Pastoral care: visit log (pastor only), reminders, "not seen in 90 days", and the visitor follow-up pipeline.
import { esc, fmtDate, todayISO, addDaysISO, daysBetween, toast, sheet, closeSheet, busy, formData } from './ui.js';

export const VISIT_TYPES = { home: 'Home visit', hospital: 'Hospital', shutin: 'Shut-in / communion', visitor: 'New visitor', office: 'Office / counseling', other: 'Other' };
const STAGES = [['first', 'First visit'], ['followup', 'Follow-up'], ['class', 'Member class'], ['joined', 'Joined']];
const ui = { tab: '' };

export function care(ctx) {
  const { store } = ctx;
  const pastor = store.canRead('visits');
  const tabs = [...(pastor ? [['due', 'To visit'], ['log', 'Visit log']] : []), ...(store.canRead('visitors') ? [['visitors', 'Visitors']] : [])];
  const tab = tabs.find((t) => t[0] === ui.tab) ? ui.tab : tabs[0][0];
  const body = tab === 'due' ? dueTab(store) : tab === 'log' ? logTab(store) : visitorsTab(store);
  return { html: `<div class="pagehead"><div><h1>Care</h1><p>${pastor ? 'Your visits and notes are private to you. ' : ''}${store.canRead('visitors') ? 'New visitors move from first visit to joined.' : ''}</p></div>
      <div class="actions">${pastor ? '<button class="btn small primary" type="button" id="newv">Log visit</button>' : ''}${store.canWrite('visitors') ? '<button class="btn small" type="button" id="newg">Add visitor</button>' : ''}</div></div>
    ${tabs.length > 1 ? `<div class="chips" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="chipbtn" data-tab="${k}" aria-pressed="${k === tab}" aria-selected="${k === tab}">${l}</button>`).join('')}</div>` : ''}
    ${body.html}`,
  mount(root) {
    root.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { ui.tab = b.dataset.tab; ctx.render(); });
    const nv = root.querySelector('#newv'); if (nv) nv.onclick = () => visitSheet(store, null);
    const ng = root.querySelector('#newg'); if (ng) ng.onclick = () => visitorSheet(ctx, null);
    root.querySelectorAll('[data-visit]').forEach((b) => b.onclick = () => visitSheet(store, store.get('visits', b.dataset.visit)));
    root.querySelectorAll('[data-for]').forEach((b) => b.onclick = () => { const m = store.get('members', b.dataset.for); visitSheet(store, { memberId: m.id, name: `${m.first} ${m.last}` }); });
    root.querySelectorAll('[data-guest]').forEach((b) => b.onclick = () => visitorSheet(ctx, store.get('visitors', b.dataset.guest)));
    const all = root.querySelector('#showAll'); if (all) all.onclick = () => { ui.all = true; ctx.render(); };
    body.mount && body.mount(root);
  } };
}

function lastVisits(store) {
  const last = {};
  for (const v of store.list('visits')) if (!last[v.memberId] || last[v.memberId] < v.date) last[v.memberId] = v.date;
  return last;
}

function dueTab(store) {
  const t = todayISO();
  const last = lastVisits(store);
  const visits = store.list('visits');
  const reminders = visits.filter((v) => v.nextDate && v.nextDate <= addDaysISO(t, 7) && !(last[v.memberId] > v.date))
    .sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1));
  const adults = store.list('members').filter((m) => (m.status === 'communicant' || m.shutIn) && m.rel !== 'child');
  // Mount Calvary demo: track shut-ins (monthly home communion), not every member
  const stale = adults.filter((m) => m.shutIn && (!last[m.id] || daysBetween(last[m.id], t) > 30))
    .sort((a, b) => (b.shutIn ? 1 : 0) - (a.shutIn ? 1 : 0) || (last[a.id] || '').localeCompare(last[b.id] || '') || (a.last || '').localeCompare(b.last || ''));
  const shown = ui.all ? stale : stale.slice(0, 25);
  const month = t.slice(0, 7);
  if (!adults.length && !visits.length) return { html: `<div class="card empty"><div class="art" aria-hidden="true">🕊️</div><h3>Nothing to track yet</h3>
    <p>Once the roster is in, this shows who's due for a visit, your reminders, and everyone you haven't seen in 90 days (shut-ins first).</p>
    <div class="btns"><a class="btn" href="#/people">Go to People</a><button class="btn primary" type="button" id="newv2">Log a visit</button></div></div>`,
    mount: (r) => { r.querySelector('#newv2').onclick = () => visitSheet(store, null); } };
  return { html: `<div class="stats">
      <div class="stat"><small>Visits this month</small><b>${visits.filter((v) => v.date.startsWith(month)).length}</b></div>
      <div class="stat"><small>Reminders due</small><b class="${reminders.length ? 'warn' : ''}">${reminders.length}</b></div>
      <div class="stat"><small>Shut-ins due</small><b>${stale.length}</b></div>
      <div class="stat"><small>Shut-ins</small><b>${adults.filter((m) => m.shutIn).length}</b></div></div>
    <div class="grid two">
    <div class="card"><h2>Reminders</h2>${reminders.length ? `<ul class="list">${reminders.map((v) => `<li><button class="row" type="button" data-for="${esc(v.memberId)}"><span class="main"><b>${esc(v.name)}</b><small>Last: ${esc(VISIT_TYPES[v.type] || v.type)} ${fmtDate(v.date, { month: 'short', day: 'numeric' })}</small></span><span class="end ${v.nextDate < t ? 'bad' : 'warn'}">${v.nextDate < t ? 'Overdue' : 'Due'} ${fmtDate(v.nextDate, { month: 'short', day: 'numeric' })}</span></button></li>`).join('')}</ul>` : '<p class="muted">No visits due this week. Set a "next visit" date when you log one and it shows up here.</p>'}</div>
    <div class="card"><h2>Shut-ins due for a visit</h2><p class="muted" style="font-size:13.5px;margin-top:0">Not visited in the last 30 days, longest first. Tap to log a visit.</p>
      <ul class="list">${shown.map((m) => `<li><button class="row" type="button" data-for="${esc(m.id)}"><span class="main"><b>${esc(m.first)} ${esc(m.last)}</b><small>${m.shutIn ? 'Shut-in · ' : ''}${last[m.id] ? 'Last visit ' + fmtDate(last[m.id]) : 'No visit logged'}</small></span><span class="end">＋</span></button></li>`).join('')}</ul>
      ${stale.length > shown.length ? `<button class="btn full" type="button" id="showAll">Show all ${stale.length}</button>` : ''}</div></div>` };
}

function logTab(store) {
  const visits = store.list('visits').sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!visits.length) return { html: `<div class="card empty"><div class="art" aria-hidden="true">📝</div><h3>No visits logged</h3><p>Log home, hospital, shut-in and new-visitor visits with notes and a next-visit date. Only you can see them.</p><div class="btns"><button class="btn primary" type="button" id="nv3">Log a visit</button></div></div>`,
    mount: (r) => { r.querySelector('#nv3').onclick = () => visitSheet(store, null); } };
  return { html: `<div class="toolbar"><input type="search" id="vq" placeholder="Search names and notes" aria-label="Search visits" enterkeyhint="search"></div><div class="card" style="padding:4px 12px"><ul class="list" id="vlist"></ul></div>`,
    mount(root) {
      const draw = () => { const q = root.querySelector('#vq').value.toLowerCase();
        root.querySelector('#vlist').innerHTML = visits.filter((v) => !q || `${v.name} ${v.notes}`.toLowerCase().includes(q)).slice(0, 300).map((v) => `<li><button class="row" type="button" data-visit="${esc(v.id)}"><span class="main"><b>${esc(v.name)}</b><small>${esc(VISIT_TYPES[v.type] || v.type)} · ${esc(v.notes)}</small></span><span class="end">${fmtDate(v.date, { month: 'short', day: 'numeric' })}</span></button></li>`).join('') || '<li class="empty"><p>No visits match.</p></li>';
        root.querySelectorAll('[data-visit]').forEach((b) => b.onclick = () => visitSheet(store, store.get('visits', b.dataset.visit)));
      };
      root.querySelector('#vq').oninput = draw; draw();
    } };
}

function visitorsTab(store) {
  const vs = store.list('visitors');
  if (!vs.length) return { html: `<div class="card empty"><div class="art" aria-hidden="true">👋</div><h3>No visitors yet</h3><p>When someone new signs the guest book, add them here. Move them along: first visit → follow-up → member class → joined.</p>${store.canWrite('visitors') ? '<div class="btns"><button class="btn primary" type="button" id="ng2">Add a visitor</button></div>' : ''}</div>`,
    mount: (r) => { const b = r.querySelector('#ng2'); if (b) b.onclick = () => r.querySelector('#newg').click(); } };
  return { html: `<div class="pipe">${STAGES.map(([k, l]) => { const col = vs.filter((v) => (v.stage || 'first') === k).sort((a, b) => (a.firstVisit < b.firstVisit ? 1 : -1));
    return `<section class="col" aria-label="${l}"><h3>${l} · ${col.length}</h3>${col.map((v) => `<button type="button" class="vcard" data-guest="${esc(v.id)}"><b>${esc(v.name)}</b><small>First came ${fmtDate(v.firstVisit, { month: 'short', day: 'numeric' })}${v.nextStep ? ' · ' + esc(v.nextStep) : ''}</small></button>`).join('') || '<p class="muted" style="font-size:13px;margin:4px">No one here.</p>'}</section>`; }).join('')}</div>` };
}

export function visitSheet(store, v) {
  const isNew = !v || !v.id;
  v = v || {};
  const members = store.list('members').filter((m) => m.status !== 'former').sort((a, b) => (a.last || '').localeCompare(b.last || ''));
  sheet(isNew ? 'Log a visit' : 'Visit', `<form id="vf">
    <label class="fld"><span>Who</span><input name="name" list="mlist" value="${esc(v.name)}" placeholder="Start typing a name" autocomplete="off" required>
      <datalist id="mlist">${members.map((m) => `<option value="${esc(m.first)} ${esc(m.last)}">`).join('')}</datalist></label>
    <div class="cols2"><label class="fld"><span>Kind of visit</span><select name="type">${Object.entries(VISIT_TYPES).map(([k, l]) => `<option value="${k}" ${v.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="fld"><span>Date</span><input type="date" name="date" value="${esc(v.date || todayISO())}" required></label></div>
    <label class="fld"><span>Notes (only you see these)</span><textarea name="notes">${esc(v.notes)}</textarea></label>
    <label class="fld"><span>Next visit (optional, puts it on your reminders)</span><input type="date" name="nextDate" value="${esc(v.nextDate)}"></label>
    <div class="toolbar">${[14, 30, 60, 90].map((n) => `<button type="button" class="chipbtn" data-in="${n}">In ${n} days</button>`).join('')}</div>
    <div class="sheet-foot">${isNew ? '' : '<button class="btn danger" type="button" id="vdel">Delete</button>'}<button class="btn primary" type="submit">Save visit</button></div></form>`, (d) => {
    const f = d.querySelector('#vf');
    d.querySelectorAll('[data-in]').forEach((b) => b.onclick = () => { f.nextDate.value = addDaysISO(f.date.value || todayISO(), +b.dataset.in); });
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      const match = members.find((m) => `${m.first} ${m.last}`.toLowerCase() === x.name.toLowerCase());
      x.memberId = match ? match.id : (v.memberId && v.name === x.name ? v.memberId : '');
      busy(f.querySelector('[type=submit]'), async () => { if (isNew) await store.add('visits', x); else await store.set('visits', v.id, Object.assign({}, v, x)); closeSheet(); toast('Visit saved'); });
    };
    const del = d.querySelector('#vdel');
    if (del) del.onclick = async () => { await store.remove('visits', v.id); closeSheet(); toast('Visit deleted', () => store.set('visits', v.id, v)); };
  });
}

function visitorSheet(ctx, v) {
  const { store } = ctx;
  const isNew = !v; v = v || { stage: 'first', firstVisit: todayISO() };
  const can = store.canWrite('visitors');
  sheet(isNew ? 'Add a visitor' : v.name, `<form id="gf">
    <label class="fld"><span>Name</span><input name="name" value="${esc(v.name)}" autocapitalize="words" required ${can ? '' : 'disabled'}></label>
    <div class="cols2"><label class="fld"><span>Phone</span><input name="phone" type="tel" inputmode="tel" value="${esc(v.phone)}" ${can ? '' : 'disabled'}></label>
    <label class="fld"><span>Email</span><input name="email" type="email" inputmode="email" autocapitalize="off" value="${esc(v.email)}" ${can ? '' : 'disabled'}></label>
    <label class="fld"><span>First visit</span><input name="firstVisit" type="date" value="${esc(v.firstVisit)}" ${can ? '' : 'disabled'}></label>
    <label class="fld"><span>Stage</span><select name="stage" ${can ? '' : 'disabled'}>${STAGES.map(([k, l]) => `<option value="${k}" ${v.stage === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <label class="fld"><span>Next step</span><input name="nextStep" value="${esc(v.nextStep)}" placeholder="e.g. Call this week" ${can ? '' : 'disabled'}></label>
    ${can ? `<div class="sheet-foot">${isNew ? '' : '<button class="btn danger" type="button" id="gdel">Remove</button>'}<button class="btn primary" type="submit">Save</button></div>` : ''}
    ${!isNew && v.stage === 'joined' && store.canWrite('members') ? '<button class="btn full" type="button" id="toRoster" style="margin-top:8px">Add to People as a member</button>' : ''}</form>`, (d) => {
    const f = d.querySelector('#gf');
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f); busy(f.querySelector('[type=submit]'), async () => { if (isNew) await store.add('visitors', x); else await store.set('visitors', v.id, Object.assign({}, v, x)); closeSheet(); toast(isNew ? `${x.name} added` : 'Saved'); }); };
    const del = d.querySelector('#gdel');
    if (del) del.onclick = async () => { await store.remove('visitors', v.id); closeSheet(); toast(`Removed ${v.name}`, () => store.set('visitors', v.id, v)); };
    const tr = d.querySelector('#toRoster');
    if (tr) tr.onclick = (e) => busy(e.target, async () => {
      const [first, ...rest] = v.name.split(' '); const last = rest.join(' ');
      const hid = await store.add('households', { name: last || first, address: '' });
      const id = await store.add('members', { first, last, householdId: hid, email: v.email || '', phone: v.phone || '', status: 'communicant', roles: [], joined: todayISO() });
      closeSheet(); toast(`${v.name} added to People`); ctx.go('people/' + id);
    });
  });
}
