// Light / dark / match-the-phone. Runs before the page draws so there's no flash.
(function () {
  var KEY = 'bh-theme', root = document.documentElement;
  function get() { try { return localStorage.getItem(KEY) || 'system'; } catch (e) { return 'system'; } }
  function apply(t) {
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
    var dark = t === 'dark' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#240b13' : '#3a1420';
  }
  window.bhTheme = {
    get: get,
    set: function (t) { try { if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch (e) {} apply(t); },
    next: function () { var order = ['system', 'light', 'dark']; return order[(order.indexOf(get()) + 1) % 3]; },
  };
  apply('light'); // Mount Calvary demo: light only (dark palette not finished)
})();
