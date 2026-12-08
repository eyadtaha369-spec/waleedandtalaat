// Inline ES5 script injected in <head> BEFORE the app bundle. It must not
// depend on anything the bundle provides. Jobs:
//  1. load web fonts without ever blocking first paint;
//  2. purge the runtime caches an earlier service worker created;
//  3. if the app genuinely fails to boot, show an Arabic recovery screen
//     that ALSO prints what went wrong (so a screenshot is diagnosable)
//     — shown as a NON-BLOCKING bottom bar (never a full-screen cover),
//     and only for definite failures or a very slow boot, never for a
//     stray runtime error from an extension / in-app browser.
export const BOOT_GUARD_SCRIPT = `
(function () {
  var w = window, d = document, shown = false, el = null, diag = [], slowMs = 45000;
  w.__appReady = false;

  function safe(fn) { try { return fn(); } catch (e) {} }
  function note(s) { if (diag.length < 6) diag.push(String(s).slice(0, 160)); }

  // Old runtime caches (wt-*) from the previous service worker.
  safe(function () {
    if (w.caches && caches.keys) {
      caches.keys().then(function (ks) {
        ks.forEach(function (k) { if (k.indexOf('wt-') === 0) caches.delete(k); });
      });
    }
  });

  function clearAndReload() {
    var done = false;
    function go() {
      if (done) return; done = true;
      safe(function () {
        var u = new URL(location.href);
        u.searchParams.set('_r', String(Date.now()));
        location.replace(u.toString());
      });
      safe(function () { location.reload(); });
    }
    safe(function () {
      if (w.caches && caches.keys) {
        caches.keys().then(function (ks) {
          return Promise.all(ks.map(function (k) { return caches.delete(k); }));
        }).then(go, go);
      }
    });
    setTimeout(go, 1500);
  }

  function hide() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null; shown = false;
  }
  w.__hideBootRecovery = hide;

  function show(title) {
    if (shown || w.__appReady) return;
    shown = true;
    var mount = function () {
      if (w.__appReady) { shown = false; return; }
      el = d.createElement('div');
      el.setAttribute('dir', 'rtl');
      el.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#101c3a;color:#fff;padding:14px 16px;text-align:center;font-family:Tahoma,Arial,sans-serif;box-shadow:0 -6px 24px rgba(0,0,0,.45);max-height:55vh;overflow:auto';
      var info = diag.length ? '<div dir="ltr" style="margin-top:16px;font:11px/1.5 monospace;opacity:.6;text-align:left;word-break:break-all;user-select:text">' + diag.join('<br>').replace(/</g, '&lt;') + '</div>' : '';
      el.innerHTML = '<div style="max-width:340px"><div style="display:none">\\uD83D\\uDE8C</div>' +
        '<h1 style="font-size:20px;margin:0 0 8px">' + title + '</h1>' +
        '<p style="font-size:14px;opacity:.85;margin:0 0 18px;line-height:1.7">\\u0627\\u0644\\u0625\\u0646\\u062A\\u0631\\u0646\\u062A \\u0628\\u0637\\u064A\\u0621 \\u0623\\u0648 \\u062D\\u0635\\u0644 \\u062E\\u0644\\u0644 \\u0623\\u062B\\u0646\\u0627\\u0621 \\u0627\\u0644\\u062A\\u062D\\u0645\\u064A\\u0644. \\u0645\\u0645\\u0643\\u0646 \\u062A\\u0633\\u062A\\u0646\\u0649 \\u0634\\u0648\\u064A\\u0629 \\u0623\\u0648 \\u062A\\u0639\\u064A\\u062F \\u0627\\u0644\\u062A\\u062D\\u0645\\u064A\\u0644.</p>' +
        '<button id="__boot_wait" style="background:#d4a62a;color:#101c3a;border:0;border-radius:10px;padding:12px 22px;font-size:16px;font-weight:700;display:block;width:100%;margin-bottom:10px">\\u0643\\u0645\\u0651\\u0644 \\u0627\\u0646\\u062A\\u0638\\u0627\\u0631</button>' +
        '<button id="__boot_reload" style="background:transparent;color:#fff;border:1px solid rgba(255,255,255,.45);border-radius:10px;padding:10px 22px;font-size:15px;display:block;width:100%">\\u0625\\u0639\\u0627\\u062F\\u0629 \\u062A\\u062D\\u0645\\u064A\\u0644 \\u0627\\u0644\\u0635\\u0641\\u062D\\u0629 (Reload)</button>' + info + '</div>';
      (d.body || d.documentElement).appendChild(el);
      var r = d.getElementById('__boot_reload'); if (r) r.onclick = clearAndReload;
      var k = d.getElementById('__boot_wait');
      if (k) k.onclick = function () { hide(); setTimeout(function () { show(title); }, 60000); };
    };
    if (d.body) mount(); else d.addEventListener('DOMContentLoaded', mount);
  }

  // A failed app chunk (typical right after a deploy or a dropped packet):
  // one cache-busting auto-reload per minute, then the manual screen.
  function autoReloadOnce() {
    var ok = safe(function () {
      var last = Number(sessionStorage.getItem('__boot_reload') || 0);
      if (Date.now() - last < 60000) return false;
      sessionStorage.setItem('__boot_reload', String(Date.now()));
      return true;
    });
    if (ok) clearAndReload(); else show('\\u062A\\u0639\\u0630\\u0651\\u0631 \\u062A\\u062D\\u0645\\u064A\\u0644 \\u0627\\u0644\\u0635\\u0641\\u062D\\u0629');
  }

  w.addEventListener('vite:preloadError', function (e) {
    safe(function () { e.preventDefault(); });
    note('preloadError ' + (e && e.payload && e.payload.message || ''));
    autoReloadOnce(); // also AFTER boot: a tab left open across a deploy
  });

  w.addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== w && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) {
      var src = t.src || t.href || '';
      if (src.indexOf('/assets/') > -1) {
        note('load failed ' + src.split('/').pop());
        autoReloadOnce();
      }
      return;
    }
    // Runtime errors are only RECORDED (shown on the recovery screen if the
    // boot really stalls). Extensions / in-app browsers throw harmless ones.
    note('err ' + (e && e.message || '') + ' @' + String(e && e.filename || '').split('/').pop() + ':' + (e && e.lineno || ''));
  }, true);

  w.addEventListener('unhandledrejection', function (e) {
    note('rej ' + (e && e.reason && (e.reason.message || e.reason) || ''));
  });

  // Hydration never completing → recovery, but only after a generous wait
  // so a slow 3G/4G load is not mistaken for a crash.
  setTimeout(function () {
    if (!w.__appReady) show('\\u0627\\u0644\\u0635\\u0641\\u062D\\u0629 \\u0628\\u062A\\u0627\\u062E\\u062F \\u0648\\u0642\\u062A \\u0623\\u0637\\u0648\\u0644 \\u0645\\u0646 \\u0627\\u0644\\u0645\\u0639\\u062A\\u0627\\u062F');
  }, slowMs);

  // Web fonts: inserted from script so they can NEVER block first paint.
  safe(function () {
    var l = d.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Outfit:wght@400;500;600;700&display=swap';
    d.head.appendChild(l);
  });
})();
`;
