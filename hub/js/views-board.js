// Board view (one-screen health), Reports (with LCMS stats), Numbers (monthly entry + attendance).
import { esc, money, num, fmtDate, monthName, todayISO, addDaysISO, barChart, lineChart, toast, busy, formData, sheet, closeSheet } from './ui.js';
import { toCSV, download } from './csv.js';

const byId = (a, b) => (a.id < b.id ? -1 : 1);
const sum = (a, f) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const thisMonth = () => todayISO().slice(0, 7);
export function church(store) { return store.get('settings', 'church') || {}; }

function avgAttendance(store, weeks, endISO = todayISO()) {
  const from = addDaysISO(endISO, -7 * weeks);
  const rows = store.list('attendance').filter((a) => a.date > from && a.date <= endISO);
  return rows.length ? sum(rows, (r) => r.count) / rows.length : null;
}

export function board({ store }) {
  const months = store.list('monthly').sort(byId);
  const year = String(new Date().getFullYear());
  const ytd = months.filter((m) => m.id.startsWith(year));
  const budget = Number(church(store).givingBudget) || 0;
  const givingYTD = sum(ytd, (m) => m.giving);
  const budgetYTD = budget ? (budget / 12) * ytd.length : 0;
  const pct = budgetYTD ? givingYTD / budgetYTD : null;
  const latest = months[months.length - 1];
  const yearAgo = months.find((m) => latest && m.id === `${+latest.id.slice(0, 4) - 1}${latest.id.slice(4)}`) || months[0];
  const att = avgAttendance(store, 8), attPrev = avgAttendance(store, 8, addDaysISO(todayISO(), -364));
  const wos = store.list('workorders').filter((w) => w.status !== 'done');
  const urgent = wos.filter((w) => w.priority === 'urgent').length;
  const canEnter = store.canWrite('monthly');

  if (!months.length && !store.list('attendance').length) {
    return { html: `<div class="pagehead"><div><h1>Board view</h1><p>Giving, cash, attendance and membership on one screen.</p></div></div>
      <div class="card empty"><div class="art" aria-hidden="true">📊</div><h3>No numbers yet</h3>
      <p>Each month, the office or treasurer enters giving, expenses, cash on hand and membership counts. Sunday attendance goes in weekly. This page fills in from those.</p>
      <div class="btns">${canEnter ? '<a class="btn primary" href="#/numbers">Enter this month’s numbers</a>' : '<span class="lock">Dianne or the treasurer enters these numbers each month.</span>'}</div></div>
      ${maintCard(wos)}` };
  }

  const last12 = months.slice(-12);
  const statHTML = `<div class="stats">
    <div class="stat"><small>Giving ${year} to date</small><b>${money(givingYTD)}</b>
      <div class="sub ${pct == null ? 'muted' : pct >= 1 ? 'good' : pct >= 0.93 ? 'warn' : 'bad'}">${budget ? `${Math.round((pct || 0) * 100)}% of budget to date (${money(budgetYTD)})` : 'Set a yearly budget in Numbers'}</div>
      ${budget ? `<div class="meter" aria-hidden="true"><span style="width:${Math.min(100, Math.round((pct || 0) * 100))}%"></span></div>` : ''}</div>
    <div class="stat"><small>Cash on hand</small><b>${money(latest && latest.cash)}</b><div class="sub muted">${latest ? 'as of ' + monthName(latest.id) : 'not entered'}</div></div>
    <div class="stat"><small>Avg Sunday attendance</small><b>${num(att)}</b><div class="sub ${att && attPrev ? (att >= attPrev ? 'good' : 'warn') : 'muted'}">${att && attPrev ? `${att >= attPrev ? '▲' : '▼'} ${num(Math.abs(att - attPrev))} vs. a year ago` : 'last 8 Sundays'}</div></div>
    <div class="stat"><small>Communicant members</small><b>${num(latest && latest.communicant)}</b><div class="sub muted">${latest && yearAgo && yearAgo !== latest && yearAgo.communicant ? `${latest.communicant - yearAgo.communicant >= 0 ? '+' : ''}${latest.communicant - yearAgo.communicant} in 12 months` : 'from monthly count'}</div></div>
  </div>`;
  const att26 = store.list('attendance').sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-26);
  return { html: `<div class="pagehead"><div><h1>Board view</h1><p>${latest ? 'Numbers through ' + fmtDate(latest.id, { month: 'long', year: 'numeric' }) : ''}</p></div>
      <div class="actions"><button class="btn small" type="button" data-print>Print / PDF</button>${canEnter ? '<a class="btn small primary" href="#/numbers">Enter numbers</a>' : ''}</div></div>
    ${statHTML}
    <div class="grid two">
      <div class="card"><h2>Giving by month</h2>${last12.length ? barChart(last12.map((m) => ({ label: monthName(m.id).split(' ')[0], value: m.giving, value2: budget ? budget / 12 : 0 })), { fmt: money })
        + `<div class="legend"><span><i style="background:var(--good)"></i>At or over budget</span><span><i style="background:var(--gold)"></i>Under budget</span>${budget ? '<span>- - monthly budget</span>' : ''}</div>` : '<p class="muted">No monthly giving entered yet.</p>'}</div>
      <div class="card"><h2>Sunday attendance</h2>${att26.length > 1 ? lineChart(att26.map((a) => ({ label: fmtDate(a.date, { month: 'short', day: 'numeric' }), value: a.count }))) : '<p class="muted">Enter a few Sundays to see the trend.</p>'}</div>
      <div class="card"><h2>Membership</h2>${last12.filter((m) => m.communicant).length > 1 ? lineChart(last12.filter((m) => m.communicant).map((m) => ({ label: monthName(m.id), value: m.communicant }))) + '<p class="muted" style="font-size:13px;margin:6px 0 0">Communicant members, end of each month.</p>' : '<p class="muted">Membership counts appear once two months are entered.</p>'}</div>
      ${maintCard(wos, urgent)}
    </div>` };
}

function maintCard(wos, urgent = 0) {
  const top = wos.sort((a, b) => (a.priority === 'urgent' ? -1 : 0) - (b.priority === 'urgent' ? -1 : 0)).slice(0, 5);
  return `<div class="card"><h2>Open maintenance <span class="chip ${urgent ? 'red' : ''}">${wos.length} open${urgent ? ` · ${urgent} urgent` : ''}</span><a class="more" href="#/maint">All</a></h2>
    ${top.length ? `<ul class="list">${top.map((w) => `<li><a class="row" href="#/maint/${esc(w.id)}"><span class="main"><b>${esc(w.title)}</b><small>${esc(w.status)}${w.cost ? ' · ' + money(w.cost) : ''}</small></span>${w.priority === 'urgent' ? '<span class="chip red">Urgent</span>' : ''}</a></li>`).join('')}</ul>` : '<p class="muted">Nothing open. 🎉</p>'}</div>`;
}

// ---------- Reports ----------
const CHANGE_TYPES = {
  baptism: ['Children baptized', 'gain'], adultBaptism: ['Adults baptized', 'gain'], confirmation: ['Youth confirmed', 'gain'],
  adultConfirmation: ['Adults confirmed', 'gain'], transferIn: ['Received by transfer', 'gain'], profession: ['Profession of faith / restored', 'gain'],
  death: ['Deaths', 'loss'], transferOut: ['Transferred out', 'loss'], released: ['Released', 'loss'], removed: ['Removed (inactive)', 'loss'],
};
export { CHANGE_TYPES };

function lcms(store, year) {
  const ch = store.list('changes').filter((c) => (c.date || '').startsWith(year));
  const count = (t) => ch.filter((c) => c.type === t).length;
  const active = store.list('members').filter((m) => m.status === 'communicant' || m.status === 'baptized');
  const monthsY = store.list('monthly').filter((m) => m.id.startsWith(year)).sort(byId);
  const endRow = monthsY[monthsY.length - 1];
  const isNow = year === String(new Date().getFullYear());
  const endBapt = isNow ? active.length : endRow && endRow.baptized;
  const endComm = isNow ? active.filter((m) => m.status === 'communicant').length : endRow && endRow.communicant;
  const att = store.list('attendance').filter((a) => a.date.startsWith(year));
  const rows = [
    ['Baptized membership, end of year', endBapt],
    ['Communicant membership, end of year', endComm],
    ...Object.entries(CHANGE_TYPES).map(([t, [label, kind]]) => [`${kind === 'gain' ? 'Gain' : 'Loss'}: ${label}`, count(t)]),
    ['Average weekly worship attendance', att.length ? Math.round(sum(att, (a) => a.count) / att.length) : null],
    ['Sundays counted', att.length],
  ];
  return rows;
}

export function reports({ store, render }) {
  const months = store.list('monthly').sort(byId);
  const years = [...new Set([...months.map((m) => m.id.slice(0, 4)), ...store.list('attendance').map((a) => a.date.slice(0, 4)), String(new Date().getFullYear())])].sort().reverse();
  const year = reports.year && years.includes(reports.year) ? reports.year : years[0];
  const mY = months.filter((m) => m.id.startsWith(year));
  const attY = store.list('attendance').filter((a) => a.date.startsWith(year)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const byMonth = {};
  for (const a of attY) (byMonth[a.date.slice(0, 7)] = byMonth[a.date.slice(0, 7)] || []).push(a.count);
  const canRoster = store.canRead('members');
  const lc = canRoster ? lcms(store, year) : null;
  const changes = canRoster ? store.list('changes').filter((c) => (c.date || '').startsWith(year)).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];

  const html = `<div class="pagehead"><div><h1>Reports</h1><p>Attendance, giving and membership for the year.</p></div>
    <div class="actions"><a class="btn small primary" href="#/report">Congregation report</a><select id="yr" aria-label="Year">${years.map((y) => `<option ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select>
    <button class="btn small" type="button" data-print>Print / PDF</button></div></div>
    ${!mY.length && !attY.length ? `<div class="card empty"><div class="art" aria-hidden="true">📈</div><h3>Nothing to report for ${year} yet</h3><p>Reports build themselves from the monthly numbers and Sunday attendance.</p>${store.canWrite('monthly') ? '<div class="btns"><a class="btn primary" href="#/numbers">Enter numbers</a></div>' : ''}</div>` : ''}
    <div class="grid two">
    <div class="card"><h2>Attendance by month <button class="btn small more noprint" data-csv="att" type="button">CSV</button></h2>
      ${Object.keys(byMonth).length ? `<div class="tblwrap"><table class="tbl"><tr><th>Month</th><th class="n">Sundays</th><th class="n">Average</th><th class="n">High</th></tr>
      ${Object.entries(byMonth).map(([k, v]) => `<tr><td>${monthName(k)}</td><td class="n">${v.length}</td><td class="n">${num(sum(v, (x) => x) / v.length)}</td><td class="n">${num(Math.max(...v))}</td></tr>`).join('')}</table></div>` : '<p class="muted">No attendance entered for this year.</p>'}</div>
    <div class="card"><h2>Giving and expenses <button class="btn small more noprint" data-csv="money" type="button">CSV</button></h2>
      ${mY.length ? `<div class="tblwrap"><table class="tbl"><tr><th>Month</th><th class="n">Giving</th><th class="n">Expenses</th><th class="n">Net</th></tr>
      ${mY.map((m) => `<tr><td>${monthName(m.id)}</td><td class="n">${money(m.giving)}</td><td class="n">${money(m.expenses)}</td><td class="n ${(m.giving || 0) - (m.expenses || 0) < 0 ? 'bad' : ''}">${money((m.giving || 0) - (m.expenses || 0))}</td></tr>`).join('')}
      <tr><th>Total</th><th class="n">${money(sum(mY, (m) => m.giving))}</th><th class="n">${money(sum(mY, (m) => m.expenses))}</th><th class="n">${money(sum(mY, (m) => (m.giving || 0) - (m.expenses || 0)))}</th></tr></table></div>` : '<p class="muted">No monthly numbers for this year.</p>'}</div>
    <div class="card"><h2>Membership changes ${canRoster ? '<button class="btn small more noprint" data-csv="changes" type="button">CSV</button>' : ''}</h2>
      ${canRoster ? (changes.length ? `<ul class="list">${changes.map((c) => `<li><div class="row"><span class="main"><b>${esc(c.name)}</b><small>${esc((CHANGE_TYPES[c.type] || [c.type])[0])}</small></span><span class="end">${fmtDate(c.date)}</span></div></li>`).join('')}</ul>`
        : '<p class="muted">No baptisms, confirmations, transfers or deaths recorded this year. Add them from a person’s page.</p>')
        : `${mY.filter((m) => m.communicant).length ? `<table class="tbl"><tr><th>Month</th><th class="n">Communicant</th><th class="n">Baptized</th></tr>${mY.map((m) => `<tr><td>${monthName(m.id)}</td><td class="n">${num(m.communicant)}</td><td class="n">${num(m.baptized)}</td></tr>`).join('')}</table>` : ''}<p class="lock">Names stay with the pastor and office; you see the counts.</p>`}</div>
    ${lc ? `<div class="card"><h2>LCMS annual statistical report <button class="btn small more noprint" data-csv="lcms" type="button">CSV</button></h2>
      <p class="muted" style="font-size:13.5px;margin-top:0">The numbers the Synod asks for each year, counted from the roster, the change log and attendance. Check them before you file.</p>
      <table class="tbl">${lc.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n"><b>${v == null ? '—' : num(v)}</b></td></tr>`).join('')}</table></div>` : ''}
    </div>`;

  return { html, mount(root) {
    root.querySelector('#yr').onchange = (e) => { reports.year = e.target.value; render(); };
    root.querySelectorAll('[data-csv]').forEach((b) => b.onclick = () => {
      const k = b.dataset.csv;
      if (k === 'att') download(`attendance-${year}.csv`, toCSV(attY, [['Date', (a) => a.date], ['Count', (a) => a.count]]));
      if (k === 'money') download(`giving-expenses-${year}.csv`, toCSV(mY, [['Month', (m) => m.id], ['Giving', (m) => m.giving], ['Expenses', (m) => m.expenses], ['Cash on hand', (m) => m.cash], ['Communicant', (m) => m.communicant], ['Baptized', (m) => m.baptized]]));
      if (k === 'changes') download(`membership-changes-${year}.csv`, toCSV(changes, [['Date', (c) => c.date], ['Name', (c) => c.name], ['Change', (c) => (CHANGE_TYPES[c.type] || [c.type])[0]]]));
      if (k === 'lcms') download(`lcms-statistics-${year}.csv`, toCSV(lc, [['Field', (r) => r[0]], ['Value', (r) => r[1]]]));
    });
  } };
}

// ---------- Numbers (monthly + attendance + budget) ----------
export function numbers({ store }) {
  const months = store.list('monthly').sort(byId).reverse();
  const att = store.list('attendance').sort((a, b) => (a.date < b.date ? 1 : -1));
  const c = church(store);
  const lastSunday = (() => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); })();
  const html = `<div class="pagehead"><div><h1>Numbers</h1><p>Enter once a month (giving, cash, members) and each Sunday (attendance). The board view and reports use these.</p></div></div>
    <div class="grid two">
    ${store.canWrite('attendance') ? `<div class="card"><h2>Sunday attendance</h2>
      <form id="attForm" class="cols2"><label class="fld"><span>Sunday</span><input type="date" name="date" value="${lastSunday}" required></label>
      <label class="fld"><span>People in worship (all services)</span><input type="number" name="count" data-num inputmode="numeric" min="0" max="5000" required></label>
      <button class="btn primary full" type="submit" style="grid-column:1/-1">Save attendance</button></form>
      ${att.length ? `<ul class="list" style="margin-top:8px">${att.slice(0, 6).map((a) => `<li><div class="row"><span class="main"><b>${num(a.count)}</b><small>${fmtDate(a.date)}</small></span><button class="icon" type="button" data-del-att="${esc(a.id)}" aria-label="Delete ${fmtDate(a.date)}">🗑</button></div></li>`).join('')}</ul>` : '<p class="muted">No Sundays entered yet. Start with last Sunday.</p>'}</div>` : ''}
    ${store.canWrite('monthly') ? `<div class="card"><h2>Monthly numbers</h2>
      <p class="muted" style="font-size:14px;margin-top:0">Pick a month, fill in what you have, save. You can come back and change it.</p>
      <button class="btn primary full" type="button" id="newMonth">Enter ${fmtDate(thisMonth(), { month: 'long', year: 'numeric' })}</button>
      ${months.length ? `<ul class="list" style="margin-top:8px">${months.slice(0, 12).map((m) => `<li><button class="row" type="button" data-month="${esc(m.id)}"><span class="main"><b>${fmtDate(m.id, { month: 'long', year: 'numeric' })}</b><small>Giving ${money(m.giving)} · Cash ${money(m.cash)} · ${num(m.communicant)} communicant</small></span><span class="end">Edit ›</span></button></li>`).join('')}</ul>` : ''}</div>` : ''}
    ${store.canWrite('settings') ? `<div class="card"><h2>Budget</h2><form id="budForm" class="cols2">
      <label class="fld"><span>Budget year</span><input name="budgetYear" data-num inputmode="numeric" value="${esc(c.budgetYear || new Date().getFullYear())}"></label>
      <label class="fld"><span>Giving budget for the year ($)</span><input name="givingBudget" data-num inputmode="decimal" value="${esc(c.givingBudget || '')}" placeholder="e.g. 312000"></label>
      <button class="btn full" type="submit" style="grid-column:1/-1">Save budget</button></form></div>` : ''}
    </div>`;
  return { html, mount(root) {
    const f = root.querySelector('#attForm');
    if (f) f.onsubmit = (e) => { e.preventDefault(); const d = formData(f); busy(f.querySelector('button'), async () => { await store.set('attendance', d.date, d); toast(`Saved ${num(d.count)} for ${fmtDate(d.date)}`); }); };
    root.querySelectorAll('[data-del-att]').forEach((b) => b.onclick = async () => {
      const row = store.get('attendance', b.dataset.delAtt); await store.remove('attendance', row.id);
      toast(`Deleted ${fmtDate(row.date)}`, () => store.set('attendance', row.id, row));
    });
    const nm = root.querySelector('#newMonth'); if (nm) nm.onclick = () => monthSheet(store, thisMonth());
    root.querySelectorAll('[data-month]').forEach((b) => b.onclick = () => monthSheet(store, b.dataset.month));
    const bf = root.querySelector('#budForm');
    if (bf) bf.onsubmit = (e) => { e.preventDefault(); busy(bf.querySelector('button'), async () => { await store.set('settings', 'church', Object.assign({}, church(store), formData(bf))); toast('Budget saved'); }); };
  } };
}

function monthSheet(store, key) {
  const m = store.get('monthly', key) || {};
  const canGifts = store.canRead('gifts'), canRoster = store.canRead('members');
  sheet('Monthly numbers', `<form id="mForm">
    <label class="fld"><span>Month</span><input type="month" name="month" value="${esc(key)}" required></label>
    <div class="cols2">
      <label class="fld"><span>Giving received ($)</span><input name="giving" data-num inputmode="decimal" value="${esc(m.giving ?? '')}"></label>
      <label class="fld"><span>Expenses paid ($)</span><input name="expenses" data-num inputmode="decimal" value="${esc(m.expenses ?? '')}"></label>
      <label class="fld"><span>Cash on hand, end of month ($)</span><input name="cash" data-num inputmode="decimal" value="${esc(m.cash ?? '')}"></label>
      <span></span>
      <label class="fld"><span>Communicant members</span><input name="communicant" data-num inputmode="numeric" value="${esc(m.communicant ?? '')}"></label>
      <label class="fld"><span>Baptized members</span><input name="baptized" data-num inputmode="numeric" value="${esc(m.baptized ?? '')}"></label>
    </div>
    <div class="toolbar">${canGifts ? '<button class="btn small" type="button" id="fillG">Fill giving from records</button>' : ''}${canRoster ? '<button class="btn small" type="button" id="fillM">Count members from roster</button>' : ''}</div>
    <div class="sheet-foot"><button class="btn primary" type="submit">Save month</button></div></form>`, (d) => {
    const f = d.querySelector('#mForm');
    const g = d.querySelector('#fillG');
    if (g) g.onclick = () => { const k = f.month.value; f.giving.value = Math.round(sum(store.list('gifts').filter((x) => (x.date || '').startsWith(k)), (x) => x.amount)); };
    const mm = d.querySelector('#fillM');
    if (mm) mm.onclick = () => { const a = store.list('members').filter((x) => x.status === 'communicant' || x.status === 'baptized'); f.communicant.value = a.filter((x) => x.status === 'communicant').length; f.baptized.value = a.length; };
    f.onsubmit = (e) => { e.preventDefault(); const data = formData(f); data.id = data.month; delete data.month; busy(f.querySelector('[type=submit]'), async () => { await store.set('monthly', data.id, data); closeSheet(); toast(`${fmtDate(data.id, { month: 'long', year: 'numeric' })} saved`); }); };
  });
}
