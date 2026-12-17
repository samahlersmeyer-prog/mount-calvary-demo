// Shell: picks Demo or Live, signs in, draws the header/nav and the current view.
import { DemoStore, LiveStore } from './store.js';
import { demoSeed } from './demo-data.js';
import { ROLES } from './perms.js';
import { esc, sheet, closeSheet, toast } from './ui.js';
import { board, reports, numbers } from './views-board.js';
import { people } from './views-people.js';
import { care } from './views-care.js';
import { giving } from './views-giving.js';
import { maint, map } from './views-building.js';
import { settings } from './views-settings.js';
import { congregationReport } from './views-report.js';

const VIEWS = [
  { id: 'board', label: 'Board', ic: '📊', show: (s) => s.canRead('monthly'), render: board },
  { id: 'people', label: 'People', ic: '👥', show: (s) => s.canRead('members'), render: people },
  { id: 'care', label: 'Care', ic: '🕊️', show: (s) => s.canRead('visitors') || s.canRead('visits'), render: care },
  { id: 'map', label: 'Building', ic: '🏛️', show: (s) => s.canRead('rooms'), render: map },
  { id: 'maint', label: 'Maintenance', ic: '🔧', show: (s) => s.canRead('workorders'), render: maint },
  { id: 'giving', label: 'Giving', ic: '💵', show: (s) => s.canRead('gifts'), render: giving },
  { id: 'reports', label: 'Reports', ic: '📈', show: (s) => s.canRead('monthly'), render: reports },
  { id: 'report', label: 'Congregation report', ic: '📄', show: (s) => s.canRead('monthly'), render: congregationReport, hidden: true },
  { id: 'numbers', label: 'Numbers', ic: '🧮', show: (s) => s.canWrite('monthly') || s.canWrite('attendance'), render: numbers },
  { id: 'settings', label: 'Settings', ic: '⚙️', show: () => true, render: settings },
];

const isDemo = true; // Mount Calvary demo build
let store;
const onFirebaseHost = /\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
const DEMO_URL = onFirebaseHost ? 'https://bethlehem-hub-demo.web.app/' : '?demo=1';
const LIVE_URL = onFirebaseHost ? 'https://bethlehem-hub.web.app/' : './';
const THEME = { system: ['<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>', 'Theme: matches your phone'], light: ['<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>', 'Theme: light'], dark: ['<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>', 'Theme: dark'] };
function brand() { return `<a class="brand" href="#/" aria-label="Mount Calvary Church Hub, home"><img src="logo.svg" alt="Mount Calvary Lutheran Church"><span><small>Mount Calvary Lutheran</small>Church Hub</span></a>`; }
function themeBtn() { const t = window.bhTheme ? window.bhTheme.get() : 'system'; return `<button type="button" class="themebtn" id="themeBtn" aria-label="${THEME[t][1]}. Tap to change." title="${THEME[t][1]}">${THEME[t][0]}</button>`; }
function mountTheme() {
  const b = document.getElementById('themeBtn'); if (!b || !window.bhTheme) return;
  b.onclick = () => { const n = window.bhTheme.next(); window.bhTheme.set(n); b.outerHTML = themeBtn(); mountTheme(); toast(THEME[n][1].replace('Theme: ', 'Theme set to ')); };
}
const top = document.getElementById('top'), app = document.getElementById('app'), tabbar = document.getElementById('tabbar');
const scrolls = {};
let current = '';

function route() { const [, v = '', p = ''] = (location.hash || '').split('/'); return { v: decodeURIComponent(v), p: decodeURIComponent(p) }; }
export function go(path) { location.hash = '#/' + path; }

// Mount Calvary demo: keep it to the four screens staff need first
const DEMO_VIEWS = ['board', 'people', 'care', 'maint'];
function visible() { return store.who && store.who.role ? VIEWS.filter((v) => DEMO_VIEWS.includes(v.id) && v.show(store)) : []; }

function drawChrome(active) {
  const vs = visible().filter((v) => !v.hidden);
  if (active === 'report') active = 'reports';
  const banner = store.mode === 'demo' ? `<div class="demo-banner"><b>Demo</b><span class="note">Sample data only, made-up names.</span>
    <label>View as <select id="roleSel" aria-label="View as role">${['pastor', 'admin', 'staff', 'board', 'elder', 'volunteer']
      .map((r) => `<option value="${r}" ${store.who.role === r ? 'selected' : ''}>${ROLES[r]}</option>`).join('')}</select></label></div>` : '';
  const who = store.user ? `<b>${esc(store.user.name || store.user.email)}</b><br><small>${esc(store.who && store.who.role ? ROLES[store.who.role] : '')}${store.who && store.who.finance && store.who.role !== 'pastor' ? ' · Finance' : ''}</small>` : '';
  const demoBtn = store.mode === 'live' ? `<a class="democta" href="${DEMO_URL}" target="_blank" rel="noopener">Demo view</a>` : '';
  top.innerHTML = `${banner}<div class="bar">${brand()}<div class="who">${who}</div>${demoBtn}${themeBtn()}</div>
    <nav class="desk" aria-label="Sections">${vs.map((v) => `<a href="#/${v.id}" ${v.id === active ? 'aria-current="page"' : ''}>${v.label}</a>`).join('')}</nav>`;
  const main = vs.slice(0, vs.length > 5 ? 4 : 5), rest = vs.length > 5 ? vs.slice(4) : [];
  const inRest = rest.some((v) => v.id === active);
  tabbar.innerHTML = main.map((v) => `<a href="#/${v.id}" ${v.id === active ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">${v.ic}</span>${v.label}</a>`).join('')
    + (rest.length ? `<button type="button" id="moreBtn" ${inRest ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">☰</span>More</button>` : '');
  tabbar.hidden = !vs.length;
  const more = document.getElementById('moreBtn');
  if (more) more.onclick = () => sheet('More', `<ul class="list">${rest.map((v) => `<li><a class="row" href="#/${v.id}"><span class="avatar" aria-hidden="true">${v.ic}</span><span class="main"><b>${v.label}</b></span><span class="end">›</span></a></li>`).join('')}</ul>`,
    (d) => d.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeSheet)));
  mountTheme();
  const sel = document.getElementById('roleSel');
  if (sel) sel.onchange = () => { store.setRole(sel.value); toast(`Viewing as ${ROLES[sel.value]}`); render(true); };
}

function render(force) {
  if (!store) return;
  if (store.mode === 'live' && !store.user) return signInScreen();
  if (!store.who || !store.who.role) return noAccess();
  const vs = visible();
  let { v, p } = route();
  const view = vs.find((x) => x.id === v) || vs[0];
  if (view.id !== v) { history.replaceState(null, '', '#/' + view.id); p = ''; }
  const key = view.id + '/' + p;
  if (key !== current) { scrolls[current] = window.scrollY; }
  drawChrome(view.id);
  // Don't redraw under someone typing (live updates arrive while editing)
  const ae = document.activeElement;
  if (!force && key === current && ae && app.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName)) return;
  const out = view.render({ store, go, render: () => render(true), param: p });
  app.innerHTML = (store.error ? `<div class="err">${esc(store.error)}</div>` : '') + out.html;
  out.mount && out.mount(app);
  if (key !== current) { window.scrollTo(0, scrolls[key] || 0); current = key; }
}

function signInScreen() {
  top.innerHTML = `<div class="bar">${brand()}<span style="margin-left:auto"></span>${themeBtn()}</div>`;
  mountTheme();
  tabbar.hidden = true;
  app.innerHTML = `<div class="signin"><div class="card"><p class="eyebrow">Mount Calvary Lutheran Church</p><h1>Church Hub</h1>
    <p class="muted">For Mount Calvary's pastor, staff, council, elders and volunteers. Sign in with the Google account Pastor Tom added.</p>
    <button class="btn primary full" id="go" type="button">Sign in with Google</button><p class="muted" id="msg" style="font-size:14px"></p>
    <div class="or"><span>or</span></div>
    <a class="btn full" href="${DEMO_URL}">See the demo with sample data</a></div></div>`;
  document.getElementById('go').onclick = async (e) => {
    e.target.disabled = true; e.target.textContent = 'Opening Google…';
    try { await store.signIn(); } catch (err) {
      document.getElementById('msg').textContent = /popup/.test(err.code || '') ? 'The sign-in window was blocked or closed. Tap the button again.' : "Couldn't sign in. Try again.";
      e.target.disabled = false; e.target.textContent = 'Sign in with Google';
    }
  };
}

function noAccess() {
  drawChrome('');
  app.innerHTML = `<div class="signin"><div class="card"><h1>Almost there</h1>
    <p>You're signed in as <b>${esc(store.user.email)}</b>, but this account hasn't been given access yet.</p>
    <p class="muted">Ask Pastor Tom to add this exact email in Settings → People with access.</p>
    <button class="btn full" id="out" type="button">Sign out</button></div></div>`;
  document.getElementById('out').onclick = () => store.signOut();
}

document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-print]')) print();
  const c = e.target.closest('[data-click]'); if (c) document.getElementById(c.dataset.click).click();
});
window.addEventListener('hashchange', () => { closeSheet(); render(true); });

(async () => {
  try {
    store = isDemo ? DemoStore(demoSeed()) : await LiveStore(window.FIREBASE_CONFIG, () => render(true));
  } catch (e) {
    app.innerHTML = `<div class="err">Couldn't start the hub. Check your connection and reload.</div>`; return;
  }
  store.on(() => render(false));
  if (isDemo) { document.title = 'Mount Calvary Hub (Demo)'; window.__hub = store; } // __hub: for tests
  render(true);
})();
