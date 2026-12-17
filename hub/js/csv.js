// CSV in and out. Import accepts loose headers ("First Name", "first", "Given name"...).
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const clean = rows.filter((r) => r.some((c) => c.trim()));
  if (!clean.length) return [];
  const head = clean[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  return clean.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}

export function toCSV(rows, cols) {
  const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  // Keep spreadsheet apps from running cells as formulas
  const safe = (v) => { const s = v == null ? '' : String(v); return /^[=+\-@]/.test(s) && isNaN(Number(s)) ? "'" + s : s; };
  return [cols.map((c) => esc(c[0])).join(','), ...rows.map((r) => cols.map((c) => esc(safe(c[1](r)))).join(','))].join('\n');
}

export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const pick = (r, ...names) => { for (const n of names) if (r[n]) return r[n]; return ''; };
export function normDate(s) {
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) { let y = +m[3]; if (y < 100) y += y > 40 ? 1900 : 2000; return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; }
  const d = new Date(s); return isNaN(d) ? '' : d.toISOString().slice(0, 10);
}

const STATUS = { communicant: 'communicant', 'communicant member': 'communicant', baptized: 'baptized', 'baptized member': 'baptized',
  visitor: 'visitor', guest: 'visitor', inactive: 'inactive', former: 'former' };

// Members CSV → { households, members }. Households group by a "household" column, else last name + address.
export function membersFromCSV(rows) {
  const hh = new Map(); const members = [];
  for (const r of rows) {
    const first = pick(r, 'first name', 'first', 'given name', 'firstname');
    const last = pick(r, 'last name', 'last', 'surname', 'family name', 'lastname');
    if (!first && !last) continue;
    const address = pick(r, 'address', 'street', 'home address');
    const key = (pick(r, 'household', 'household id', 'family', 'family id') || `${last}|${address}`).toLowerCase();
    if (!hh.has(key)) hh.set(key, { id: 'h' + hh.size + '-' + Date.now().toString(36), name: pick(r, 'household name', 'family name') || last, address, phone: pick(r, 'home phone', 'phone') });
    const roles = pick(r, 'roles', 'role', 'groups', 'ministries').split(/[;,/]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    members.push({ householdId: hh.get(key).id, first, last,
      email: pick(r, 'email', 'e mail', 'email address').toLowerCase(), phone: pick(r, 'cell', 'cell phone', 'mobile', 'phone'),
      birthday: normDate(pick(r, 'birthday', 'birth date', 'date of birth', 'dob')),
      anniversary: normDate(pick(r, 'anniversary', 'wedding date', 'marriage date')),
      baptismDate: normDate(pick(r, 'baptism', 'baptism date', 'baptized')),
      confirmationDate: normDate(pick(r, 'confirmation', 'confirmation date', 'confirmed')),
      status: STATUS[pick(r, 'status', 'membership', 'member status').toLowerCase()] || 'communicant',
      rel: pick(r, 'relationship', 'rel').toLowerCase() || '', roles });
  }
  return { households: [...hh.values()], members };
}

// Giving CSV → gifts. Needs date + amount; name and fund optional.
export function giftsFromCSV(rows) {
  return rows.map((r) => ({
    date: normDate(pick(r, 'date', 'gift date', 'contribution date', 'received')),
    name: pick(r, 'name', 'giver', 'donor', 'household', 'family'),
    amount: Number(pick(r, 'amount', 'total', 'gift amount').replace(/[$,]/g, '')),
    fund: pick(r, 'fund', 'designation', 'category') || 'General',
  })).filter((g) => g.date && g.amount > 0);
}
