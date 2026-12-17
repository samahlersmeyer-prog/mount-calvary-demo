// Congregation report: a two-page, letter-size handout for members (month, quarter or year).
// Same look as the voters' meeting handouts: window emblem, navy + blue, Instrument Serif + Public Sans.
// Only totals and counts by default. Names appear only for joyful/milestone events, and only when turned on.
import { esc, money, num, fmtDate, todayISO, toast } from './ui.js';
import { church } from './views-board.js';

const ui = { kind: 'quarter', key: '', names: false };
const sum = (a, f) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

// A period → { label, from, to (ISO dates), months: ['YYYY-MM', ...] }
export function period(kind, key) {
  const y = +key.slice(0, 4);
  let m0, m1, label;
  if (kind === 'month') { m0 = m1 = +key.slice(5, 7); label = `${MONTHS[m0 - 1]} ${y}`; }
  else if (kind === 'quarter') { const q = +key.slice(6); m0 = q * 3 - 2; m1 = q * 3; label = `${MONTHS[m0 - 1]}–${MONTHS[m1 - 1]} ${y}`; }
  else { m0 = 1; m1 = 12; label = `${y}`; }
  const months = []; for (let m = m0; m <= m1; m++) months.push(`${y}-${String(m).padStart(2, '0')}`);
  return { label, from: `${months[0]}-01`, to: `${months[months.length - 1]}-${lastDay(y, m1)}`, months, short: kind === 'quarter' ? `Q${key.slice(6)} ${y}` : label };
}

function options(kind) {
  const t = todayISO(), y = +t.slice(0, 4), m = +t.slice(5, 7), out = [];
  if (kind === 'month') for (let i = 0; i < 18; i++) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); out.push(d.toISOString().slice(0, 7)); }
  if (kind === 'quarter') { let q = Math.ceil(m / 3), yy = y; for (let i = 0; i < 8; i++) { out.push(`${yy}-Q${q}`); if (--q === 0) { q = 4; yy--; } } }
  if (kind === 'year') for (let i = 0; i < 5; i++) out.push(String(y - i));
  return out;
}

const NAMED = { baptism: 'Baptized into Christ', adultBaptism: 'Baptized into Christ', confirmation: 'Confirmed', adultConfirmation: 'Confirmed',
  transferIn: 'Welcomed as members', profession: 'Welcomed as members', death: 'Called to glory' };
const GAIN = ['baptism', 'adultBaptism', 'confirmation', 'adultConfirmation', 'transferIn', 'profession'];

function gather(store, P) {
  const inP = (d) => d && d >= P.from && d <= P.to;
  const prevYear = (d) => d && d >= `${+P.from.slice(0, 4) - 1}${P.from.slice(4)}` && d <= `${+P.to.slice(0, 4) - 1}${P.to.slice(4)}`;
  const att = store.list('attendance').filter((a) => inP(a.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const attPrev = store.list('attendance').filter((a) => prevYear(a.date));
  const monthly = store.list('monthly').filter((m) => P.months.includes(m.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const budgetYear = Number(church(store).givingBudget) || 0;
  const budget = budgetYear ? (budgetYear / 12) * monthly.filter((m) => m.giving != null).length : 0;
  const allMonthly = store.list('monthly').filter((m) => m.id <= P.months[P.months.length - 1]).sort((a, b) => (a.id < b.id ? -1 : 1));
  const endRow = allMonthly[allMonthly.length - 1];
  const startRow = store.list('monthly').filter((m) => m.id < P.months[0]).sort((a, b) => (a.id < b.id ? -1 : 1)).pop();
  const changes = store.canRead('changes') ? store.list('changes').filter((c) => inP(c.date)) : null;
  const visits = store.canRead('visits') ? store.list('visits').filter((v) => inP(v.date)) : null;
  const visitors = store.canRead('visitors') ? store.list('visitors').filter((v) => inP(v.firstVisit)) : null;
  const done = store.list('workorders').filter((w) => w.status === 'done' && inP(w.doneAt || (w.updatedAt || '').slice(0, 10)));
  const open = store.list('workorders').filter((w) => w.status !== 'done');
  const byMonth = P.months.map((k) => { const a = att.filter((x) => x.date.startsWith(k)); return { k, avg: a.length ? sum(a, (x) => x.count) / a.length : null }; });
  const high = att.reduce((h, a) => (!h || a.count > h.count ? a : h), null);
  return { att, attPrev, monthly, budget, endRow, startRow, changes, visits, visitors, done, open, byMonth, high,
    avg: att.length ? sum(att, (a) => a.count) / att.length : null, avgPrev: attPrev.length ? sum(attPrev, (a) => a.count) / attPrev.length : null,
    giving: monthly.length ? sum(monthly, (m) => m.giving) : null, expenses: monthly.some((m) => m.expenses != null) ? sum(monthly, (m) => m.expenses) : null };
}

const noteKey = (kind, key) => `bh-note-${kind}-${key}`;
function readNote(kind, key) { try { return localStorage.getItem(noteKey(kind, key)) || ''; } catch { return ''; } }
function saveNote(kind, key, v) { try { if (v) localStorage.setItem(noteKey(kind, key), v); else localStorage.removeItem(noteKey(kind, key)); } catch { /* private mode */ } }

export function congregationReport(ctx) {
  const { store } = ctx;
  const opts = options(ui.kind);
  if (!opts.includes(ui.key)) ui.key = ui.kind === 'year' ? opts[0] : opts[ui.kind === 'month' ? 1 : 0];
  const P = period(ui.kind, ui.key);
  const D = gather(store, P);
  const canNames = store.canRead('changes');
  const note = readNote(ui.kind, ui.key);
  const empty = !D.att.length && !D.monthly.length && !(D.changes || []).length && !D.done.length;

  const html = `<div class="noprint"><p><a href="#/reports">‹ Reports</a></p>
    <div class="pagehead"><div><h1>Congregation report</h1><p>A two-page handout for members. It shows totals and counts, never anyone's giving or visit notes.</p></div>
      <div class="actions"><button class="btn small primary" type="button" data-print>Print / Save PDF</button></div></div>
    <div class="card"><div class="chips" role="group" aria-label="Report length">${[['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Year-end']].map(([k, l]) => `<button type="button" class="chipbtn" data-kind="${k}" aria-pressed="${ui.kind === k}">${l}</button>`).join('')}</div>
      <div class="cols2"><label class="fld"><span>Period</span><select id="rkey">${opts.map((k) => `<option value="${k}" ${k === ui.key ? 'selected' : ''}>${esc(period(ui.kind, k).label)}${ui.kind === 'quarter' ? ` (${period(ui.kind, k).short.split(' ')[0]})` : ''}</option>`).join('')}</select></label>
      ${canNames ? `<label class="fld" style="align-self:end"><input type="checkbox" id="rnames" ${ui.names ? 'checked' : ''}> Include names of baptisms, confirmations, new members and those called to glory</label>` : '<span></span>'}</div>
      <label class="fld"><span>A word from Pastor (optional, prints at the top)</span><textarea id="rnote" placeholder="e.g. Thank you for a year of faithful worship and giving…" maxlength="700">${esc(note)}</textarea></label>
      ${empty ? '<p class="lock">There are no numbers for this period yet. The report fills in from Sunday attendance, monthly numbers, the membership record and maintenance.</p>' : ''}
    </div></div>
    <div class="sheets" id="sheets">${pages(store, P, D, note)}</div>`;

  return { html, mount(root) {
    root.querySelectorAll('[data-kind]').forEach((b) => b.onclick = () => { ui.kind = b.dataset.kind; ui.key = ''; ctx.render(); });
    root.querySelector('#rkey').onchange = (e) => { ui.key = e.target.value; ctx.render(); };
    const n = root.querySelector('#rnames'); if (n) n.onchange = () => { ui.names = n.checked; ctx.render(); };
    const t = root.querySelector('#rnote');
    let timer;
    t.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { saveNote(ui.kind, ui.key, t.value.trim()); root.querySelector('#sheets').innerHTML = pages(store, P, D, t.value.trim()); fit(root); }, 300); };
    fit(root);
    window.addEventListener('resize', () => fit(root), { once: true });
    if (!store.list('attendance').length && !store.list('monthly').length) toast('Add Sunday attendance and monthly numbers to fill the report.');
  } };
}

// Scale the letter pages down to fit a phone screen (print is always full size).
function fit(root) {
  const s = root.querySelector('#sheets'); if (!s) return;
  const k = Math.min(1, (s.clientWidth - 2) / 816);
  s.style.setProperty('--k', k.toFixed(3));
}

// Year-end groups the months into quarters so the front page stays one page.
function rowsFor(monthly) {
  if (ui.kind !== 'year') return monthly.map((m) => ({ label: MONTHS[+m.id.slice(5) - 1], giving: m.giving, expenses: m.expenses, n: 1 }));
  const q = {};
  for (const m of monthly) { const k = Math.ceil(+m.id.slice(5) / 3); const r = q[k] = q[k] || { label: `${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][k - 1]}`, giving: 0, expenses: 0, n: 0 }; r.giving += Number(m.giving) || 0; r.expenses += Number(m.expenses) || 0; r.n++; }
  return Object.keys(q).sort().map((k) => q[k]);
}

function pages(store, P, D, note) {
  const pct = D.budget && D.giving != null ? D.giving / D.budget : null;
  const attDelta = D.avg && D.avgPrev ? D.avg - D.avgPrev : null;
  const commEnd = D.endRow && D.endRow.communicant, commStart = D.startRow && D.startRow.communicant;
  const gains = D.changes ? D.changes.filter((c) => GAIN.includes(c.type)).length : null;
  const maxAvg = Math.max(1, ...D.byMonth.map((b) => b.avg || 0));
  const head = (h1, sub, emblem) => `<header class="rp-head">${emblem ? '<img src="favicon.svg" alt="" class="rp-emblem">' : ''}<div><div class="rp-eyebrow">Mount Calvary Lutheran Church · Fort Wayne</div><h1>${h1}</h1><div class="rp-sub">${esc(sub)}</div></div></header>`;
  const stat = (label, value, sub) => `<div class="rp-stat"><small>${label}</small><b>${value}</b><span>${sub || '&nbsp;'}</span></div>`;

  const named = {};
  if (ui.names && D.changes) for (const c of D.changes) if (NAMED[c.type]) (named[NAMED[c.type]] = named[NAMED[c.type]] || []).push(c);
  const countBy = (types) => (D.changes || []).filter((c) => types.includes(c.type)).length;

  const front = `<section class="rp-page">
    ${head('Congregation Report', P.label, true)}
    ${note ? `<blockquote class="rp-note">${esc(note).replace(/\n/g, '<br>')}<cite>— Pastor Tom Ahlersmeyer</cite></blockquote>` : ''}
    <div class="rp-stats">
      ${stat('Average Sunday worship', num(D.avg), attDelta != null ? `${attDelta >= 0 ? '▲' : '▼'} ${num(Math.abs(attDelta))} from a year ago` : D.att.length ? `${D.att.length} Sundays` : 'not yet counted')}
      ${stat('Offerings received', money(D.giving), pct != null ? `${Math.round(pct * 100)}% of budget (${money(D.budget)})` : '')}
      ${stat('Communicant members', num(commEnd), commEnd != null && commStart != null ? `${commEnd - commStart >= 0 ? '+' : ''}${commEnd - commStart} this period` : '')}
      ${stat('New in the family', gains != null ? num(gains) : '—', gains != null ? 'baptized, confirmed or received' : '')}
    </div>
    <h2>Worship</h2>
    ${D.att.length ? `<div class="rp-bars">${D.byMonth.map((b) => `<div><small>${b.avg ? num(b.avg) : '—'}</small><i><span style="height:${b.avg ? (b.avg / maxAvg) * 100 : 0}%"></span></i><em>${MONTHS[+b.k.slice(5) - 1].slice(0, 3)}</em></div>`).join('')}</div>
      <p class="rp-p">We gathered for worship ${D.att.length} Sundays, averaging ${num(D.avg)} people.${D.high ? ` The fullest Sunday was ${fmtDate(D.high.date, { month: 'long', day: 'numeric' })} with ${num(D.high.count)}.` : ''}</p>` : '<p class="rp-p rp-muted">Attendance for this period has not been entered yet.</p>'}
    <h2>Stewardship</h2>
    ${D.monthly.length ? `<table class="rp-table"><thead><tr><th>${ui.kind === 'year' ? 'Quarter' : 'Month'}</th><th class="n">Offerings</th>${D.budget ? '<th class="n">Budget</th>' : ''}${D.expenses != null ? '<th class="n">Expenses</th>' : ''}</tr></thead><tbody>
      ${rowsFor(D.monthly).map((r) => `<tr><td>${r.label}</td><td class="n">${money(r.giving)}</td>${D.budget ? `<td class="n">${money((Number(church(store).givingBudget) / 12) * r.n)}</td>` : ''}${D.expenses != null ? `<td class="n">${money(r.expenses)}</td>` : ''}</tr>`).join('')}
      <tr class="rp-total"><td>Total</td><td class="n">${money(D.giving)}</td>${D.budget ? `<td class="n">${money(D.budget)}</td>` : ''}${D.expenses != null ? `<td class="n">${money(D.expenses)}</td>` : ''}</tr></tbody></table>
      ${D.endRow && D.endRow.cash != null ? `<p class="rp-p">Cash on hand at the end of ${fmtDate(D.endRow.id, { month: 'long', year: 'numeric' })}: <b>${money(D.endRow.cash)}</b>.</p>` : ''}` : '<p class="rp-p rp-muted">Monthly offerings for this period have not been entered yet.</p>'}
    <footer class="rp-foot"><span>Thank you for your faithful gifts and your prayers.</span><b>Over → membership, care and our building</b></footer>
  </section>`;

  const done = D.done.sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1));
  const doneCost = sum(done, (w) => w.cost);
  const urgent = D.open.filter((w) => w.priority === 'urgent');
  const back = `<section class="rp-page">
    ${head('Our Life Together', P.label, false)}
    <div class="rp-cols">
      <div>
        <h2>Membership</h2>
        ${D.changes ? `<table class="rp-table"><tbody>
          <tr><td>Baptized</td><td class="n">${countBy(['baptism', 'adultBaptism'])}</td></tr>
          <tr><td>Confirmed</td><td class="n">${countBy(['confirmation', 'adultConfirmation'])}</td></tr>
          <tr><td>Received by transfer or profession of faith</td><td class="n">${countBy(['transferIn', 'profession'])}</td></tr>
          <tr><td>Called to glory</td><td class="n">${countBy(['death'])}</td></tr>
          <tr><td>Transferred or released</td><td class="n">${countBy(['transferOut', 'released', 'removed'])}</td></tr></tbody></table>
          ${Object.keys(named).length ? Object.entries(named).map(([h, list]) => `<h3>${h}</h3><p class="rp-names">${list.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 24).map((c) => esc(c.name)).join(' · ')}${list.length > 24 ? ` · and ${list.length - 24} more` : ''}</p>`).join('') : ''}`
          : `<p class="rp-p">${commEnd != null ? `${num(commEnd)} communicant and ${num(D.endRow.baptized)} baptized members.` : 'Membership counts have not been entered yet.'}</p>`}
        <h2>Care and outreach</h2>
        <ul class="rp-list">
          ${D.visits ? `<li><b>${num(D.visits.length)}</b> pastoral visits${D.visits.length ? `, including ${num(D.visits.filter((v) => v.type === 'shutin').length)} to shut-ins and ${num(D.visits.filter((v) => v.type === 'hospital').length)} in the hospital` : ''}</li>` : ''}
          ${D.visitors ? `<li><b>${num(D.visitors.length)}</b> first-time guests welcomed</li>` : ''}
          <li>If you or someone you love would like a visit, call the church office.</li>
        </ul>
      </div>
      <div>
        <h2>Building and grounds</h2>
        ${done.length ? `<p class="rp-p"><b>${num(done.length)}</b> projects and repairs finished${doneCost ? `, ${money(doneCost)} in all` : ''}:</p>
          <ul class="rp-list">${done.slice(0, 9).map((w) => `<li>${esc(w.title)}</li>`).join('')}${done.length > 9 ? `<li>and ${done.length - 9} more</li>` : ''}</ul>` : '<p class="rp-p rp-muted">No finished projects recorded this period.</p>'}
        ${D.open.length ? `<h3>Still to do</h3><ul class="rp-list">${(urgent.length ? urgent : D.open).slice(0, 4).map((w) => `<li>${esc(w.title)}</li>`).join('')}</ul>` : ''}
        <div class="rp-box"><b>How to help</b><br>See a repair that's needed? Tell the church office or any council member. Want to serve on the property team, usher or read? Talk with Pastor Tom.</div>
      </div>
    </div>
    <footer class="rp-foot"><span>Mount Calvary Lutheran Church · mtcfw.org · Prepared ${fmtDate(todayISO())}</span><b>Questions? Ask Pastor Tom or any council member.</b></footer>
  </section>`;
  return front + back;
}
