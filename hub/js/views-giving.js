// Individual giving: pastor + whoever handles finances only. The board sees totals on the Board view.
import { esc, money, fmtDate, monthName, todayISO, toast, sheet, closeSheet, busy, formData } from './ui.js';
import { parseCSV, giftsFromCSV, toCSV, download } from './csv.js';

const ui = { month: '' };
const sum = (a) => a.reduce((t, g) => t + (Number(g.amount) || 0), 0);

export function giving(ctx) {
  const { store } = ctx;
  const gifts = store.list('gifts').sort((a, b) => (a.date < b.date ? 1 : -1));
  const head = `<div class="pagehead"><div><h1>Giving</h1><p><span class="chip red">Private</span> Only the pastor and the finance person see names. The board sees totals only.</p></div>
    <div class="actions"><button class="btn small" type="button" id="gimp">Import CSV</button>${gifts.length ? '<button class="btn small" type="button" id="gexp">Export CSV</button>' : ''}<button class="btn small primary" type="button" id="gadd">Add gift</button></div></div>`;
  const mount = (root) => {
    root.querySelector('#gimp').onclick = () => importSheet(store);
    root.querySelector('#gadd').onclick = () => giftSheet(store, null);
    const ex = root.querySelector('#gexp');
    if (ex) ex.onclick = () => download('mount-calvary-giving.csv', toCSV(gifts, [['Date', (g) => g.date], ['Name', (g) => g.name], ['Amount', (g) => g.amount], ['Fund', (g) => g.fund]]));
    root.querySelectorAll('[data-gift]').forEach((b) => b.onclick = () => giftSheet(store, store.get('gifts', b.dataset.gift)));
    const ms = root.querySelector('#gm'); if (ms) ms.onchange = () => { ui.month = ms.value; ctx.render(); };
  };
  if (!gifts.length) return { html: head + `<div class="card empty"><div class="art" aria-hidden="true">💵</div><h3>No giving records yet</h3>
    <p>Import last year's contributions from your spreadsheet or church software (columns: Date, Name, Amount, Fund), or add gifts as they come in. Monthly totals for the board can be filled from these.</p>
    <div class="btns"><button class="btn primary" type="button" data-click="gimp">Import from CSV</button></div></div>`, mount };

  const months = [...new Set(gifts.map((g) => g.date.slice(0, 7)))].sort().reverse();
  const month = months.includes(ui.month) ? ui.month : months[0];
  const inM = gifts.filter((g) => g.date.startsWith(month));
  const year = month.slice(0, 4), inY = gifts.filter((g) => g.date.startsWith(year));
  const funds = {}; for (const g of inM) funds[g.fund || 'General'] = (funds[g.fund || 'General'] || 0) + Number(g.amount);
  const givers = {}; for (const g of inY) givers[g.name || '(no name)'] = (givers[g.name || '(no name)'] || 0) + Number(g.amount);
  return { html: head + `<div class="stats">
      <div class="stat"><small>${monthName(month)} total</small><b>${money(sum(inM))}</b><div class="sub muted">${inM.length} gifts</div></div>
      <div class="stat"><small>${year} to date</small><b>${money(sum(inY))}</b></div>
      <div class="stat"><small>Givers in ${year}</small><b>${Object.keys(givers).length}</b></div>
      <div class="stat"><small>Average gift</small><b>${money(sum(inM) / (inM.length || 1))}</b></div></div>
    <div class="grid two">
      <div class="card"><h2>Gifts <select id="gm" aria-label="Month" style="width:auto;margin-left:auto">${months.map((m) => `<option value="${m}" ${m === month ? 'selected' : ''}>${monthName(m)}</option>`).join('')}</select></h2>
        <p>${Object.entries(funds).map(([f, t]) => `<span class="chip">${esc(f)} ${money(t)}</span>`).join('')}</p>
        <ul class="list">${inM.slice(0, 300).map((g) => `<li><button class="row" type="button" data-gift="${esc(g.id)}"><span class="main"><b>${esc(g.name)}</b><small>${fmtDate(g.date)} · ${esc(g.fund || 'General')}</small></span><span class="end"><b>${money(g.amount)}</b></span></button></li>`).join('')}</ul></div>
      <div class="card"><h2>Giving by household, ${year}</h2><ul class="list">${Object.entries(givers).sort((a, b) => b[1] - a[1]).slice(0, 50).map(([n, t]) => `<li><div class="row"><span class="main"><b>${esc(n)}</b></span><span class="end">${money(t)}</span></div></li>`).join('')}</ul></div>
    </div>`, mount };
}

function giftSheet(store, g) {
  const isNew = !g; g = g || { date: todayISO(), fund: 'General' };
  const names = [...new Set(store.list('gifts').map((x) => x.name).filter(Boolean))].sort();
  sheet(isNew ? 'Add a gift' : 'Gift', `<form id="gf">
    <label class="fld"><span>From</span><input name="name" list="glist" value="${esc(g.name)}" autocomplete="off" required><datalist id="glist">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label>
    <div class="cols2"><label class="fld"><span>Amount ($)</span><input name="amount" data-num inputmode="decimal" value="${esc(g.amount ?? '')}" required></label>
    <label class="fld"><span>Date</span><input name="date" type="date" value="${esc(g.date)}" required></label></div>
    <label class="fld"><span>Fund</span><input name="fund" list="flist" value="${esc(g.fund)}"><datalist id="flist"><option value="General"><option value="Building"><option value="Missions"><option value="Food bank"></datalist></label>
    <div class="sheet-foot">${isNew ? '' : '<button class="btn danger" type="button" id="del">Delete</button>'}<button class="btn primary" type="submit">Save</button></div></form>`, (d) => {
    const f = d.querySelector('#gf');
    f.onsubmit = (e) => { e.preventDefault(); const x = formData(f);
      if (!(x.amount > 0)) { toast('Enter an amount above $0'); return; }
      busy(f.querySelector('[type=submit]'), async () => { if (isNew) await store.add('gifts', x); else await store.set('gifts', g.id, Object.assign({}, g, x)); closeSheet(); toast(`${money(x.amount)} saved`); });
    };
    const del = d.querySelector('#del');
    if (del) del.onclick = async () => { await store.remove('gifts', g.id); closeSheet(); toast('Gift deleted', () => store.set('gifts', g.id, g)); };
  });
}

function importSheet(store) {
  sheet('Import giving from CSV', `<p>Save your contributions as a CSV with these columns (any order): <b>Date</b>, <b>Amount</b>, and if you have them <b>Name</b> and <b>Fund</b>.</p>
    <label class="fld"><span>CSV file</span><input type="file" id="file" accept=".csv,text/csv"></label><div id="prev"></div>`, (d) => {
    d.querySelector('#file').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      const gifts = giftsFromCSV(parseCSV(await file.text()));
      const prev = d.querySelector('#prev');
      if (!gifts.length) { prev.innerHTML = '<p class="err">No gifts found. The file needs a Date column and an Amount column.</p>'; return; }
      prev.innerHTML = `<div class="lock">Found <b>${gifts.length}</b> gifts totaling <b>${money(sum(gifts))}</b>, ${fmtDate(gifts.reduce((a, g) => (g.date < a ? g.date : a), gifts[0].date))} to ${fmtDate(gifts.reduce((a, g) => (g.date > a ? g.date : a), gifts[0].date))}.</div>
        <div class="sheet-foot"><button class="btn primary" type="button" id="go">Import ${gifts.length} gifts</button></div>`;
      d.querySelector('#go').onclick = (ev) => busy(ev.target, async () => { for (const g of gifts) await store.add('gifts', g); closeSheet(); toast(`Imported ${gifts.length} gifts`); });
    };
  });
}
