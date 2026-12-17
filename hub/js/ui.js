// Small UI helpers: escaping, formatting, toast with Undo, bottom sheet, charts.
export const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const money = (n) => (n == null || n === '' || isNaN(n) ? '—' : (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'));
export const num = (n) => (n == null || isNaN(n) ? '—' : Math.round(n).toLocaleString('en-US'));
export const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const addDaysISO = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
export function fmtDate(s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!s) return '';
  const d = new Date(s.length === 7 ? s + '-01T12:00:00' : s + 'T12:00:00');
  return isNaN(d) ? esc(s) : d.toLocaleDateString('en-US', opts);
}
export const monthName = (k) => fmtDate(k, { month: 'short', year: 'numeric' });

// ---------- Toast (with optional Undo) ----------
let toastTimer;
export function toast(msg, undo) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" class="link" id="undo">Undo</button>' : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  if (undo) document.getElementById('undo').onclick = () => { el.classList.remove('show'); undo(); };
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 2600);
}

// ---------- Bottom sheet (dialog) ----------
export function sheet(title, body, onMount) {
  const dlg = document.getElementById('sheet');
  dlg.innerHTML = `<div class="sheet-in"><div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon close" aria-label="Close">✕</button></div><div class="sheet-body">${body}</div></div>`;
  dlg.querySelector('.close').onclick = () => closeSheet();
  dlg.onclick = (e) => { if (e.target === dlg) closeSheet(); };
  if (!dlg.open) dlg.showModal();
  onMount && onMount(dlg);
  return dlg;
}
export function closeSheet() { const d = document.getElementById('sheet'); if (d.open) d.close(); }

// Read a <form> into an object (checkboxes → boolean, data-num → number)
export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.dataset.num !== undefined) o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value.trim();
  }
  return o;
}

// Submit button turns into its own progress state
export async function busy(btn, fn) {
  const label = btn.textContent; btn.disabled = true; btn.classList.add('busy'); btn.textContent = 'Saving…';
  try { await fn(); } catch (e) { btn.classList.add('shake'); setTimeout(() => btn.classList.remove('shake'), 300); toast(friendly(e)); throw e; }
  finally { btn.disabled = false; btn.classList.remove('busy'); btn.textContent = label; }
}
export function friendly(e) {
  const c = (e && (e.code || e.message)) || '';
  if (/permission/i.test(c)) return "You don't have access to change that.";
  if (/network|unavailable|offline/i.test(c)) return 'No connection. Check Wi-Fi and try again.';
  return "That didn't save. Try again.";
}

// ---------- Charts (HTML bars + SVG line; text stays crisp at any width) ----------
// bars: [{label, value, value2?}] ; value2 = budget mark
export function barChart(bars, { fmt = num } = {}) {
  if (!bars.length) return '';
  const max = Math.max(1, ...bars.map((b) => Math.max(b.value || 0, b.value2 || 0)));
  return `<div class="bars" role="img" aria-label="Bar chart">${bars.map((b) => `
    <div class="bcol" title="${esc(b.label)}: ${esc(fmt(b.value))}${b.value2 ? ' · budget ' + esc(fmt(b.value2)) : ''}">
      <div class="track">${b.value2 ? `<i class="budget" style="bottom:${(b.value2 / max) * 100}%"></i>` : ''}
        <span class="fill${b.value2 && b.value < b.value2 ? ' under' : ''}" style="height:${((b.value || 0) / max) * 100}%"></span></div>
      <small>${esc(b.label)}</small></div>`).join('')}</div>`;
}
export function lineChart(points, { fmt = num } = {}) {
  if (points.length < 2) return '';
  const vals = points.map((p) => p.value), lo = Math.min(...vals) * 0.92, hi = Math.max(...vals) * 1.04;
  const X = (i) => (i * 100) / (points.length - 1), Y = (v) => 100 - ((v - lo) / (hi - lo || 1)) * 100;
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)},${Y(p.value).toFixed(2)}`).join('');
  const step = Math.ceil(points.length / 5);
  return `<div class="linechart"><div class="lc-top"><b>${esc(fmt(points[points.length - 1].value))}</b> <small class="muted">latest · range ${esc(fmt(Math.min(...vals)))}–${esc(fmt(Math.max(...vals)))}</small></div>
    <svg viewBox="0 -4 100 108" preserveAspectRatio="none" role="img" aria-label="Trend"><path d="${d}" vector-effect="non-scaling-stroke"/></svg>
    <div class="lc-labels">${points.filter((_, i) => i % step === 0).map((p) => `<small>${esc(p.label)}</small>`).join('')}</div></div>`;
}
