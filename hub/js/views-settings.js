// Settings: who has access (and what they see), links to the planner and website, backup, sign out.
import { esc, toast, sheet, closeSheet, busy, formData, todayISO } from './ui.js';
import { ROLES, ASSIGNABLE, PASTORS, ADMINS } from './perms.js';
import { download } from './csv.js';

const SEES = {
  pastor: 'Everything, including visit notes and individual giving.',
  admin: 'Sets up people and data. No visit notes or individual giving.',
  staff: 'People, visitors, numbers entry, maintenance, building, reports.',
  board: 'Board view and reports (totals only), maintenance, building.',
  elder: 'People, visitors, board view and reports, maintenance, building.',
  volunteer: 'Building map and reporting maintenance problems.',
};

export function settings(ctx) {
  const { store } = ctx;
  const manage = store.canWrite('users');
  const users = store.list('users').sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
  const html = `<div class="pagehead"><div><h1>Settings</h1></div></div>
  <div class="grid two">
    <div class="card"><h2>You</h2><p>${store.mode === 'demo' ? 'This is the demo. Nothing you change here is saved; reload to start over.' : `Signed in as <b>${esc(store.user.email)}</b>`}</p>
      <p class="muted" style="font-size:14px">${esc(ROLES[store.who.role])}${store.who.finance && store.who.role !== 'pastor' ? ' + finance' : ''}: ${esc(SEES[store.who.role])}${store.who.finance && store.who.role !== 'pastor' ? ' Also individual giving.' : ''}</p>
      ${store.mode === 'live' ? '<button class="btn" type="button" id="out">Sign out</button>' : ''}</div>
    <div class="card"><h2>Mount Calvary's other tools</h2><ul class="list">
      <li><a class="row" href="../planner/"><span class="avatar" aria-hidden="true">🎼</span><span class="main"><b>Worship planner</b><small>Services, hymns, readings, volunteers</small></span><span class="end">↗</span></a></li>
      <li><a class="row" href="../"><span class="avatar" aria-hidden="true">⛪</span><span class="main"><b>Church website</b><small>mtcfw.org</small></span><span class="end">↗</span></a></li></ul></div>
    ${manage ? `<div class="card" style="grid-column:1/-1"><h2>People with access <button class="btn small primary more" type="button" id="addU">Add someone</button></h2>
      <p class="muted" style="font-size:14px;margin-top:0">They sign in with Google using this exact email. Finance lets someone see individual giving (for the treasurer or financial secretary).</p>
      <ul class="list">
        ${(store.mode === 'demo' ? [['pastor@example.org', 'pastor'], ['admin@example.org', 'admin']] : [...PASTORS.map((e) => [e, 'pastor']), ...ADMINS.map((e) => [e, 'admin'])]).map(([e, r]) => `<li><div class="row"><span class="main"><b>${esc(e)}</b><small>${ROLES[r]} · fixed in the security rules</small></span></div></li>`).join('')}
        ${users.map((u) => `<li><button class="row" type="button" data-u="${esc(u.id)}"><span class="main"><b>${esc(u.name || u.id)}</b><small>${esc(u.id)}</small></span><span class="end"><span class="chip">${esc(ROLES[u.role] || u.role)}</span>${u.finance ? '<span class="chip red">Finance</span>' : ''}</span></button></li>`).join('')}
      </ul>${users.length ? '' : '<p class="muted">No one else yet. Add Dianne, Jordan, council members, elders and volunteers here.</p>'}
      <details style="margin-top:8px"><summary class="muted">What each role sees</summary><table class="tbl">${Object.entries(SEES).map(([k, v]) => `<tr><td><b>${ROLES[k]}</b></td><td>${v}</td></tr>`).join('')}</table></details></div>` : ''}
    <div class="card"><h2>Backup</h2><p class="muted" style="font-size:14px;margin-top:0">Download everything you can see as one file. Keep it somewhere safe; it has member info in it.</p>
      <button class="btn" type="button" id="bk">Download backup</button></div>
  </div>`;
  return { html, mount(root) {
    const o = root.querySelector('#out'); if (o) o.onclick = () => store.signOut();
    const a = root.querySelector('#addU'); if (a) a.onclick = () => userSheet(store, null);
    root.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => userSheet(store, store.get('users', b.dataset.u)));
    root.querySelector('#bk').onclick = () => {
      const cols = ['households', 'members', 'changes', 'visitors', 'visits', 'gifts', 'monthly', 'attendance', 'settings', 'workorders', 'rooms', 'bookings', 'users'];
      const out = Object.fromEntries(cols.filter((c) => store.canRead(c)).map((c) => [c, store.list(c)]));
      download(`mount-calvary-hub-backup-${todayISO()}.json`, JSON.stringify(out, null, 1), 'application/json');
    };
  } };
}

function userSheet(store, u) {
  const isNew = !u; u = u || { role: 'board', finance: false };
  sheet(isNew ? 'Add someone' : (u.name || u.id), `<form id="uf">
    <label class="fld"><span>Google email they sign in with</span><input name="email" type="email" inputmode="email" autocapitalize="off" spellcheck="false" value="${esc(u.id || '')}" ${isNew ? '' : 'disabled'} required></label>
    <label class="fld"><span>Name</span><input name="name" value="${esc(u.name)}" autocapitalize="words"></label>
    <label class="fld"><span>Role</span><select name="role">${ASSIGNABLE.map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${ROLES[r]}</option>`).join('')}</select></label>
    <p class="muted" id="sees" style="font-size:14px"></p>
    <label class="fld"><input type="checkbox" name="finance" ${u.finance ? 'checked' : ''}> Handles finances (can see individual giving)</label>
    <div class="sheet-foot">${isNew ? '' : '<button class="btn danger" type="button" id="udel">Remove access</button>'}<button class="btn primary" type="submit">${isNew ? 'Give access' : 'Save'}</button></div></form>`, (d) => {
    const f = d.querySelector('#uf');
    const sees = () => { d.querySelector('#sees').textContent = SEES[f.role.value]; }; f.role.onchange = sees; sees();
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      const id = isNew ? x.email.toLowerCase() : u.id;
      if (PASTORS.includes(id) || ADMINS.includes(id)) { toast('That account already has access.'); return; }
      busy(f.querySelector('[type=submit]'), async () => { await store.set('users', id, { name: x.name, role: x.role, finance: !!x.finance }); closeSheet(); toast(isNew ? `${x.name || id} can sign in now` : 'Saved'); });
    };
    const del = d.querySelector('#udel');
    if (del) del.onclick = async () => { await store.remove('users', u.id); closeSheet(); toast(`Removed ${u.name || u.id}`, () => store.set('users', u.id, { name: u.name, role: u.role, finance: !!u.finance })); };
  });
}
