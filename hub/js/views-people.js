// Congregation roster: households and members, search, filters, detail, add/edit, CSV import/export.
import { esc, fmtDate, todayISO, toast, sheet, closeSheet, busy, formData } from './ui.js';
import { parseCSV, membersFromCSV, toCSV, download } from './csv.js';
import { CHANGE_TYPES } from './views-board.js';
import { visitSheet, VISIT_TYPES } from './views-care.js';

export const STATUS = { communicant: 'Communicant', baptized: 'Baptized', visitor: 'Visitor', inactive: 'Inactive', former: 'Former' };
const STATUS_CHIP = { communicant: 'green', baptized: 'blue', visitor: 'gold', inactive: '', former: '' };
const ROLE_LIST = ['elder', 'council', 'choir', 'usher', 'altar guild', 'acolyte', 'reader', 'sunday school', 'property', 'food bank'];
const name = (m) => `${m.first || ''} ${m.last || ''}`.trim();
const initials = (m) => ((m.first || ' ')[0] + (m.last || ' ')[0]).toUpperCase();
const sortM = (a, b) => (a.last || '').localeCompare(b.last || '') || (a.first || '').localeCompare(b.first || '');
const state = { q: '', status: 'active', role: '' };

function upcoming(members) {
  const t = todayISO(), md = (s) => (s || '').slice(5);
  const end = new Date(); end.setDate(end.getDate() + 30);
  const endMD = end.toISOString().slice(5, 10), tMD = t.slice(5);
  const inWin = (d) => d && (tMD <= endMD ? md(d) >= tMD && md(d) <= endMD : md(d) >= tMD || md(d) <= endMD);
  const out = [];
  for (const m of members) {
    if (m.status === 'former') continue;
    if (inWin(m.birthday)) out.push([md(m.birthday), m, '🎂 Birthday']);
    if (inWin(m.anniversary)) out.push([md(m.anniversary), m, '💍 Anniversary']);
    if (inWin(m.baptismDate)) out.push([md(m.baptismDate), m, '💧 Baptism birthday']);
  }
  return out.sort((a, b) => ((a[0] < tMD) - (b[0] < tMD)) || (a[0] < b[0] ? -1 : 1));
}

export function people(ctx) {
  const { store, param } = ctx;
  if (param) return detail(ctx, param);
  const all = store.list('members').sort(sortM);
  const canEdit = store.canWrite('members');
  if (!all.length) {
    return { html: `<div class="pagehead"><div><h1>People</h1><p>Households and members of Mount Calvary.</p></div></div>
      <div class="card empty"><div class="art" aria-hidden="true">👥</div><h3>No one here yet</h3>
      <p>The roster holds each household and member: contact info, birthdays, anniversaries, baptism dates, membership status and roles like elder or usher. Bring it in from a spreadsheet or church software export, or add people one at a time.</p>
      ${canEdit ? '<div class="btns"><button class="btn primary" type="button" id="imp">Import from CSV</button><button class="btn" type="button" id="add">Add a person</button></div>' : '<p class="lock">The office adds members here.</p>'}</div>`,
      mount: (r) => mountTop(ctx, r) };
  }
  const soon = upcoming(all).slice(0, 8);
  const roles = [...new Set(all.flatMap((m) => m.roles || []))].sort();
  return { html: `<div class="pagehead"><div><h1>People</h1><p>${store.list('households').length} households · ${all.filter((m) => m.status === 'communicant').length} communicant · ${all.filter((m) => m.status === 'communicant' || m.status === 'baptized').length} baptized</p></div>
      <div class="actions">${canEdit ? '<button class="btn small" type="button" id="imp">Import CSV</button>' : ''}<button class="btn small" type="button" id="exp">Export CSV</button>${canEdit ? '<button class="btn small primary" type="button" id="add">Add person</button>' : ''}</div></div>
    ${soon.length ? `<details class="card"><summary><b>Coming up in the next 30 days</b> <span class="chip">${soon.length}</span></summary>
      <ul class="list">${soon.map(([, m, what]) => `<li><a class="row" href="#/people/${esc(m.id)}"><span class="main"><b>${esc(name(m))}</b><small>${what}</small></span><span class="end">${fmtDate((what.includes('Birthday') ? m.birthday : what.includes('Anniv') ? m.anniversary : m.baptismDate), { month: 'short', day: 'numeric' })}</span></a></li>`).join('')}</ul></details>` : ''}
    <div class="toolbar"><input type="search" id="q" placeholder="Search name, email, phone" value="${esc(state.q)}" enterkeyhint="search" autocomplete="off" aria-label="Search people">
      <select id="role" aria-label="Filter by role"><option value="">Any role</option>${roles.map((r) => `<option ${state.role === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
    <div class="chips" role="group" aria-label="Filter by status">${[['active', 'Members'], ['communicant', 'Communicant'], ['baptized', 'Baptized only'], ['visitor', 'Visitors'], ['inactive', 'Inactive'], ['former', 'Former'], ['all', 'Everyone']]
      .map(([k, l]) => `<button type="button" class="chipbtn" data-st="${k}" aria-pressed="${state.status === k}">${l}</button>`).join('')}</div>
    <div class="card" style="padding:4px 12px"><ul class="list" id="plist"></ul></div>`,
  mount(root) {
    mountTop(ctx, root);
    const draw = () => {
      const q = state.q.toLowerCase();
      const rows = all.filter((m) => (state.status === 'all' || (state.status === 'active' ? (m.status === 'communicant' || m.status === 'baptized') : m.status === state.status))
        && (!state.role || (m.roles || []).includes(state.role))
        && (!q || `${name(m)} ${m.email} ${m.phone}`.toLowerCase().includes(q)));
      root.querySelector('#plist').innerHTML = rows.length ? rows.slice(0, 400).map((m) => `<li><a class="row" href="#/people/${esc(m.id)}"><span class="avatar" aria-hidden="true">${esc(initials(m))}</span>
        <span class="main"><b>${esc(name(m))}</b><small>${esc([m.phone, m.email].filter(Boolean).join(' · ') || (m.rel === 'child' ? 'Child' : ''))}</small></span>
        <span class="end"><span class="chip ${STATUS_CHIP[m.status] || ''}">${esc(STATUS[m.status] || m.status)}</span></span></a></li>`).join('')
        : `<li class="empty"><p>No one matches. <button class="link" type="button" id="clr">Clear filters</button></p></li>`;
      const c = root.querySelector('#clr'); if (c) c.onclick = () => { state.q = ''; state.role = ''; state.status = 'all'; ctx.render(); };
    };
    root.querySelector('#q').oninput = (e) => { state.q = e.target.value; draw(); };
    root.querySelector('#role').onchange = (e) => { state.role = e.target.value; draw(); };
    root.querySelectorAll('[data-st]').forEach((b) => b.onclick = () => { state.status = b.dataset.st; root.querySelectorAll('[data-st]').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); });
    draw();
  } };
}

function mountTop(ctx, root) {
  const { store } = ctx;
  const imp = root.querySelector('#imp'); if (imp) imp.onclick = () => importSheet(store);
  const add = root.querySelector('#add'); if (add) add.onclick = () => personSheet(ctx, null);
  const exp = root.querySelector('#exp');
  if (exp) exp.onclick = () => {
    const H = Object.fromEntries(store.list('households').map((h) => [h.id, h]));
    download('mount-calvary-members.csv', toCSV(store.list('members').sort(sortM), [['Household', (m) => (H[m.householdId] || {}).name], ['First name', (m) => m.first], ['Last name', (m) => m.last],
      ['Email', (m) => m.email], ['Phone', (m) => m.phone], ['Address', (m) => (H[m.householdId] || {}).address], ['Birthday', (m) => m.birthday], ['Anniversary', (m) => m.anniversary],
      ['Baptism date', (m) => m.baptismDate], ['Confirmation date', (m) => m.confirmationDate], ['Status', (m) => m.status], ['Roles', (m) => (m.roles || []).join('; ')]]));
  };
}

function detail(ctx, id) {
  const { store } = ctx;
  const m = store.get('members', id);
  if (!m) return { html: `<div class="card empty"><h3>Person not found</h3><p>They may have been removed.</p><div class="btns"><a class="btn" href="#/people">Back to People</a></div></div>` };
  const hh = store.get('households', m.householdId) || {};
  const fam = store.list('members').filter((x) => x.householdId === m.householdId && x.id !== m.id).sort(sortM);
  const visits = store.canRead('visits') ? store.list('visits').filter((v) => v.memberId === m.id).sort((a, b) => (a.date < b.date ? 1 : -1)) : null;
  const changes = store.list('changes').filter((c) => c.memberId === m.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const canEdit = store.canWrite('members');
  const fld = (k, v) => (v ? `<tr><td class="muted">${k}</td><td>${v}</td></tr>` : '');
  return { html: `<p class="noprint"><a href="#/people">‹ People</a></p>
    <div class="pagehead"><span class="avatar" style="width:52px;height:52px;font-size:19px" aria-hidden="true">${esc(initials(m))}</span><div><h1>${esc(name(m))}</h1>
      <p><span class="chip ${STATUS_CHIP[m.status] || ''}">${esc(STATUS[m.status] || m.status)}</span>${(m.roles || []).map((r) => `<span class="chip">${esc(r)}</span>`).join('')}${m.shutIn ? '<span class="chip gold">Shut-in</span>' : ''}</p></div>
      <div class="actions">${visits ? '<button class="btn small primary" type="button" id="logv">Log visit</button>' : ''}${canEdit ? '<button class="btn small" type="button" id="edit">Edit</button>' : ''}</div></div>
    <div class="grid two">
      <div class="card"><h2>Contact</h2><table class="tbl">
        ${fld('Phone', m.phone ? `<a href="tel:${esc(m.phone.replace(/[^\d+]/g, ''))}">${esc(m.phone)}</a>` : '')}${fld('Email', m.email ? `<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>` : '')}
        ${fld('Address', esc(hh.address))}${fld('Home phone', esc(hh.phone))}</table>${!m.phone && !m.email && !hh.address ? '<p class="muted">No contact info yet.</p>' : ''}</div>
      <div class="card"><h2>Dates</h2><table class="tbl">${fld('Birthday', fmtDate(m.birthday))}${fld('Anniversary', fmtDate(m.anniversary))}${fld('Baptized', fmtDate(m.baptismDate))}${fld('Confirmed', fmtDate(m.confirmationDate))}${fld('Joined', fmtDate(m.joined))}</table></div>
      <div class="card"><h2>Household${hh.name ? ': ' + esc(hh.name) : ''}</h2>${fam.length ? `<ul class="list">${fam.map((f) => `<li><a class="row" href="#/people/${esc(f.id)}"><span class="avatar" aria-hidden="true">${esc(initials(f))}</span><span class="main"><b>${esc(name(f))}</b><small>${esc(STATUS[f.status] || '')}</small></span><span class="end">›</span></a></li>`).join('')}</ul>` : '<p class="muted">No one else in this household.</p>'}</div>
      <div class="card"><h2>Membership record ${canEdit ? '<button class="btn small more" type="button" id="chg">Record a change</button>' : ''}</h2>
        ${changes.length ? `<ul class="list">${changes.map((c) => `<li><div class="row"><span class="main"><b>${esc((CHANGE_TYPES[c.type] || [c.type])[0])}</b></span><span class="end">${fmtDate(c.date)}</span></div></li>`).join('')}</ul>` : '<p class="muted">Baptisms, confirmations, transfers and deaths recorded here count toward the yearly LCMS report.</p>'}</div>
      ${visits ? `<div class="card" style="grid-column:1/-1"><h2>Pastoral visits <span class="chip">Pastor only</span></h2>${visits.length ? `<ul class="list">${visits.map((v) => `<li><button class="row" type="button" data-visit="${esc(v.id)}"><span class="main"><b>${esc(VISIT_TYPES[v.type] || v.type)} · ${fmtDate(v.date)}</b><small>${esc(v.notes)}</small></span><span class="end">›</span></button></li>`).join('')}</ul>` : '<p class="muted">No visits logged yet.</p>'}</div>` : ''}
    </div>`,
  mount(root) {
    const e = root.querySelector('#edit'); if (e) e.onclick = () => personSheet(ctx, m);
    const l = root.querySelector('#logv'); if (l) l.onclick = () => visitSheet(store, { memberId: m.id, name: name(m) });
    root.querySelectorAll('[data-visit]').forEach((b) => b.onclick = () => visitSheet(store, store.get('visits', b.dataset.visit)));
    const c = root.querySelector('#chg');
    if (c) c.onclick = () => sheet('Record a change', `<form id="cf"><label class="fld"><span>What happened</span><select name="type">${Object.entries(CHANGE_TYPES).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      <label class="fld"><span>Date</span><input type="date" name="date" value="${todayISO()}" required></label>
      <label class="fld"><input type="checkbox" name="setStatus" checked> Update their membership status to match</label>
      <div class="sheet-foot"><button class="btn primary" type="submit">Save</button></div></form>`, (d) => {
      const f = d.querySelector('#cf');
      f.onsubmit = (ev) => { ev.preventDefault(); const x = formData(f); busy(f.querySelector('[type=submit]'), async () => {
        await store.add('changes', { type: x.type, date: x.date, memberId: m.id, name: name(m) });
        if (x.setStatus) {
          const st = { baptism: 'baptized', adultBaptism: 'baptized', confirmation: 'communicant', adultConfirmation: 'communicant', transferIn: 'communicant', profession: 'communicant', death: 'former', transferOut: 'former', released: 'former', removed: 'former' }[x.type];
          const patch = { status: st };
          if (x.type === 'baptism' || x.type === 'adultBaptism') patch.baptismDate = x.date;
          if (x.type === 'confirmation' || x.type === 'adultConfirmation') patch.confirmationDate = x.date;
          await store.update('members', m.id, patch);
        }
        closeSheet(); toast('Recorded');
      }); };
    });
  } };
}

export function personSheet(ctx, m) {
  const { store } = ctx;
  const hhs = store.list('households').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const hh = m ? store.get('households', m.householdId) || {} : {};
  const v = m || { status: 'communicant', roles: [] };
  sheet(m ? `Edit ${name(m)}` : 'Add a person', `<form id="pf">
    <div class="cols2"><label class="fld"><span>First name</span><input name="first" value="${esc(v.first)}" autocomplete="off" autocapitalize="words" required></label>
    <label class="fld"><span>Last name</span><input name="last" value="${esc(v.last)}" autocomplete="off" autocapitalize="words" required></label></div>
    <label class="fld"><span>Household</span><select name="householdId"><option value="">New household</option>${hhs.map((h) => `<option value="${esc(h.id)}" ${h.id === v.householdId ? 'selected' : ''}>${esc(h.name)}${h.address ? ' · ' + esc(h.address.split(',')[0]) : ''}</option>`).join('')}</select></label>
    <label class="fld"><span>Address (household)</span><input name="address" value="${esc(hh.address)}" autocomplete="off"></label>
    <div class="cols2"><label class="fld"><span>Cell phone</span><input name="phone" type="tel" inputmode="tel" value="${esc(v.phone)}"></label>
    <label class="fld"><span>Email</span><input name="email" type="email" inputmode="email" autocapitalize="off" spellcheck="false" value="${esc(v.email)}"></label>
    <label class="fld"><span>Birthday</span><input name="birthday" type="date" value="${esc(v.birthday)}"></label>
    <label class="fld"><span>Anniversary</span><input name="anniversary" type="date" value="${esc(v.anniversary)}"></label>
    <label class="fld"><span>Baptism date</span><input name="baptismDate" type="date" value="${esc(v.baptismDate)}"></label>
    <label class="fld"><span>Confirmation date</span><input name="confirmationDate" type="date" value="${esc(v.confirmationDate)}"></label></div>
    <label class="fld"><span>Membership status</span><select name="status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${v.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <fieldset class="fld" style="border:0;padding:0"><legend class="muted" style="font-size:13px;margin-bottom:4px">Roles</legend><div class="chips" style="flex-wrap:wrap">
      ${[...new Set([...ROLE_LIST, ...(v.roles || [])])].map((r) => `<button type="button" class="chipbtn" data-role="${esc(r)}" aria-pressed="${(v.roles || []).includes(r)}">${esc(r)}</button>`).join('')}</div></fieldset>
    <label class="fld"><input type="checkbox" name="shutIn" ${v.shutIn ? 'checked' : ''}> Shut-in (shows on the pastor's visit list)</label>
    <div class="sheet-foot">${m ? '<button class="btn danger" type="button" id="del">Remove</button>' : ''}<button class="btn primary" type="submit">${m ? 'Save' : 'Add person'}</button></div></form>`, (d) => {
    const f = d.querySelector('#pf');
    d.querySelectorAll('[data-role]').forEach((b) => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      x.roles = [...d.querySelectorAll('[data-role][aria-pressed="true"]')].map((b) => b.dataset.role);
      busy(f.querySelector('[type=submit]'), async () => {
        let hid = x.householdId;
        if (!hid) hid = await store.add('households', { name: x.last, address: x.address });
        else if (x.address !== (store.get('households', hid) || {}).address) await store.update('households', hid, { address: x.address });
        const row = Object.assign({}, m || {}, x, { householdId: hid }); delete row.address;
        let id = m && m.id;
        if (m) await store.set('members', m.id, row); else id = await store.add('members', Object.assign(row, { joined: todayISO() }));
        closeSheet(); toast(m ? 'Saved' : `${x.first} added`); if (!m) ctx.go('people/' + id);
      });
    };
    const del = d.querySelector('#del');
    if (del) del.onclick = async () => { await store.remove('members', m.id); closeSheet(); ctx.go('people'); toast(`Removed ${name(m)}`, () => store.set('members', m.id, m)); };
  });
}

function importSheet(store) {
  sheet('Import members from CSV', `<p>Export your member list from Excel, Google Sheets or church software as <b>CSV</b>. Columns it understands (any order, any capitals):</p>
    <p class="muted" style="font-size:14px">First name, Last name, Household, Address, Phone/Cell, Email, Birthday, Anniversary, Baptism date, Confirmation date, Status (communicant, baptized, visitor, inactive), Roles (separated by ; )</p>
    <label class="fld"><span>CSV file</span><input type="file" id="file" accept=".csv,text/csv"></label><div id="prev"></div>`, (d) => {
    d.querySelector('#file').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const { households, members } = membersFromCSV(parseCSV(await file.text()));
      const prev = d.querySelector('#prev');
      if (!members.length) { prev.innerHTML = '<p class="err">No names found. Check the file has "First name" and "Last name" columns.</p>'; return; }
      prev.innerHTML = `<div class="lock">Found <b>${members.length}</b> people in <b>${households.length}</b> households. First few: ${members.slice(0, 4).map((m) => esc(name(m))).join(', ')}…</div>
        <div class="sheet-foot"><button class="btn primary" type="button" id="go">Import ${members.length} people</button></div>`;
      d.querySelector('#go').onclick = (ev) => busy(ev.target, async () => {
        const map = {};
        for (const h of households) map[h.id] = await store.add('households', { name: h.name, address: h.address, phone: h.phone });
        for (const m of members) await store.add('members', Object.assign({}, m, { householdId: map[m.householdId] }));
        closeSheet(); toast(`Imported ${members.length} people`);
      });
    };
  });
}
