// Sign-in gate for the Mount Calvary demo. Only the emails whose SHA-256 is listed below get in.
// Everything behind it is made-up sample data, so a browser-side check is enough for a demo.
(function () {
  const ALLOWED = [
    'd7542cc3efc1f9441fc48aa60b95c498b8e82615f6c2ad06f85b89fc44c73824', // Pastor Tom
    '1c4d9521d5d1f2cec15d908fa7602749ce9ed10fdc5eac422a057a6b090fc184', // Pastor Tom (no dot)
    'a7c1ce54cdaa29094e9e1daafac706a4d5a229870e747fc604762de592333d02', // Sam
  ];
  const CFG = window.MC_FIREBASE;
  const css = `html.mc-locked body > *:not(#mc-gate){display:none!important}
#mc-gate{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#3a1420;color:#f6efe4;font:17px/1.5 "Source Sans 3",system-ui,sans-serif;padding:24px}
#mc-gate .c{max-width:380px;text-align:center}#mc-gate h1{font:500 30px/1.15 Fraunces,Georgia,serif;margin:16px 0 8px}
#mc-gate p{color:#d9c7b8;margin:0 0 22px}#mc-gate button{min-height:48px;padding:0 22px;border:0;border-radius:999px;background:#a9c5a0;color:#1f2a1c;font:700 17px inherit;cursor:pointer}
#mc-gate .mc-msg{color:#f2b8bd;margin-top:16px;min-height:1.5em}#mc-gate svg{width:64px;height:60px}
.mc-out{position:fixed;right:12px;bottom:12px;z-index:9998;background:#3a1420;color:#f6efe4;border:1px solid #5a2333;border-radius:999px;padding:8px 14px;font:600 13px system-ui,sans-serif;cursor:pointer;opacity:.85}`;
  const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  document.documentElement.classList.add('mc-locked');
  const gate = document.createElement('div'); gate.id = 'mc-gate';
  gate.innerHTML = `<div class="c"><svg viewBox="0 0 60 56" aria-hidden="true"><path d="M2 54 Q30 28 58 54 Z" fill="#a9c5a0"/><rect x="27.5" y="8" width="5" height="36" rx="1" fill="#f6efe4"/><rect x="19" y="16" width="22" height="5" rx="1" fill="#f6efe4"/></svg>
    <h1>Mount Calvary demo</h1><p>Sign in with the Google account Sam set up for this preview.</p>
    <button type="button" id="mc-in" hidden>Sign in with Google</button><div class="mc-msg" id="mc-err">Loading…</div></div>`;
  const mount = () => document.body.prepend(gate);
  document.body ? mount() : document.addEventListener('DOMContentLoaded', mount);
  const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const v = '10.12.2';
  Promise.all([import(`https://www.gstatic.com/firebasejs/${v}/firebase-app.js`), import(`https://www.gstatic.com/firebasejs/${v}/firebase-auth.js`)])
    .then(([{ initializeApp }, A]) => {
      const auth = A.getAuth(initializeApp(CFG));
      const btn = gate.querySelector('#mc-in'), err = gate.querySelector('#mc-err');
      btn.hidden = false; err.textContent = '';
      // Google refuses sign-in inside app browsers (Gmail, Facebook, Claude, etc.): send people to Safari or Chrome.
      const inApp = /FBAN|FBAV|Instagram|Line\/|GSA\/|; wv\)|WebView|Claude/i.test(navigator.userAgent);
      const openOut = (why) => { err.innerHTML = `${why}<br><br>Open this page in <b>Safari</b> or <b>Chrome</b>: tap the ••• or share button and choose “Open in browser”, or copy the link below.<br><button type="button" id="mc-copy" style="margin-top:12px;background:#f6efe4">Copy link</button>`;
        const c = gate.querySelector('#mc-copy'); c.onclick = () => navigator.clipboard.writeText(location.href).then(() => { c.textContent = 'Link copied'; }, () => { c.textContent = location.href; }); };
      if (inApp) openOut('Google sign-in doesn’t work inside this app’s browser.');
      btn.onclick = () => { err.textContent = ''; A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch((e) => {
        const c = e && e.code || '';
        if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') err.textContent = 'Sign-in window closed. Tap the button to try again.';
        else if (c === 'auth/popup-blocked') err.textContent = 'Your browser blocked the sign-in window. Allow pop-ups for this site, then tap the button again.';
        else if (c === 'auth/network-request-failed') err.textContent = 'No connection to Google. Check your internet and try again.';
        else openOut(`Sign-in didn’t finish (${c || 'unknown error'}).`);
      }); };
      A.onAuthStateChanged(auth, async (u) => {
        if (!u) return;
        if (ALLOWED.includes(await sha((u.email || '').toLowerCase()))) {
          gate.remove(); document.documentElement.classList.remove('mc-locked');
          const o = document.createElement('button'); o.className = 'mc-out'; o.textContent = 'Sign out'; o.onclick = () => A.signOut(auth).then(() => location.reload());
          document.body.appendChild(o);
        } else { err.textContent = `${u.email} isn’t on the list for this demo. Ask Sam to add you.`; A.signOut(auth); }
      });
    })
        .catch(() => { gate.querySelector('#mc-err').textContent = 'Couldn’t load sign-in. Check your connection and reload.'; });
})();
