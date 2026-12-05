// Inline ES5 script injected in <head> BEFORE the app bundle. It must not
// depend on anything the bundle provides: its whole job is to guarantee
// that a failed chunk / script error / hung hydration shows a recovery
// screen instead of a dead white page — and to load web fonts without
// blocking first paint.
export const BOOT_GUARD_SCRIPT = `
(function () {
  var w = window, d = document, shown = false, el = null;
  w.__appReady = false;

  function safe(fn) { try { return fn(); } catch (e) {} }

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

  function show(msg) {
    if (shown || w.__appReady) return;
    shown = true;
    var mount = function () {
      el = d.createElement('div');
      el.setAttribute('dir', 'rtl');
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#101c3a;color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-family:Tahoma,Arial,sans-serif';
      el.innerHTML = '<div style="max-width:340px"><div style="font-size:40px;margin-bottom:8px">\\uD83D\\uDE8C</div>' +
        '<h1 style="font-size:20px;margin:0 0 8px">' + (msg || '\\u062A\\u0639\\u0630\\u0651\\u0631 \\u062A\\u062D\\u0645\\u064A\\u0644 \\u0627\\u0644\\u0635\\u0641\\u062D\\u0629') + '</h1>' +
        '<p style="font-size:14px;opacity:.85;margin:0 0 18px;line-height:1.7">\\u0627\\u0644\\u0625\\u0646\\u062A\\u0631\\u0646\\u062A \\u0636\\u0639\\u064A\\u0641 \\u0623\\u0648 \\u062D\\u0635\\u0644 \\u062E\\u0644\\u0644 \\u0623\\u062B\\u0646\\u0627\\u0621 \\u0627\\u0644\\u062A\\u062D\\u0645\\u064A\\u0644. \\u0627\\u0636\\u063A\\u0637 \\u0625\\u0639\\u0627\\u062F\\u0629 \\u0627\\u0644\\u062A\\u062D\\u0645\\u064A\\u0644 \\u0648\\u0647\\u0646\\u0645\\u0633\\u062D \\u0627\\u0644\\u0643\\u0627\\u0634 \\u0627\\u0644\\u0642\\u062F\\u064A\\u0645 \\u062A\\u0644\\u0642\\u0627\\u0626\\u064A\\u0627\\u064B.</p>' +
        '<button id="__boot_reload" style="background:#d4a62a;color:#101c3a;border:0;border-radius:10px;padding:12px 22px;font-size:16px;font-weight:700">\\u0625\\u0639\\u0627\\u062F\\u0629 \\u062A\\u062D\\u0645\\u064A\\u0644 \\u0627\\u0644\\u0635\\u0641\\u062D\\u0629 (Reload)</button></div>';
      (d.body || d.documentElement).appendChild(el);
      var b = d.getElementById('__boot_reload');
      if (b) b.onclick = clearAndReload;
    };
    if (d.body) mount(); else d.addEventListener('DOMContentLoaded', mount);
  }

  w.__hideBootRecovery = function () {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null; shown = false;
  };

  // One automatic cache-busting reload per minute for a failed chunk
  // (typical right after a deploy or a dropped 4G packet), then fall back
  // to the manual screen so we never reload-loop.
  function autoReloadOnce() {
    var ok = safe(function () {
      var last = Number(sessionStorage.getItem('__boot_reload') || 0);
      if (Date.now() - last < 60000) return false;
      sessionStorage.setItem('__boot_reload', String(Date.now()));
      return true;
    });
    if (ok) clearAndReload(); else show();
  }

  w.addEventListener('vite:preloadError', function (e) {
    safe(function () { e.preventDefault(); });
    if (!w.__appReady) autoReloadOnce(); else show();
  });

  w.addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== w && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) {
      var src = t.src || t.href || '';
      if (src.indexOf('/assets/') > -1 && !w.__appReady) autoReloadOnce();
      return;
    }
    if (!w.__appReady) show();
  }, true);

  w.addEventListener('unhandledrejection', function () {
    if (!w.__appReady) show();
  });

  // Hydration that never completes (hung script / killed tab) → recovery.
  setTimeout(function () { if (!w.__appReady) show(); }, 20000);

  // Web fonts: inserted from script so they can NEVER block first paint
  // (a render-blocking <link> to fonts.googleapis.com is what left some
  // mobile networks on a white page until the request timed out).
  safe(function () {
    var l = d.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Outfit:wght@400;500;600;700&display=swap';
    d.head.appendChild(l);
  });
})();
`;
