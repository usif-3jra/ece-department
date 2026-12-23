/* ECE Academic Systems — theme picker, shared by every page.
   Loaded in <head> before the page paints, so there is no flash of another theme.
   The choice is kept in this browser and followed by every open tab.
   Colours, fonts and shapes of each theme live in Part 1 of /theme.css. */
(function () {
  var DEFAULT = 'drafting';     // what people see until they choose for themselves
  var KEY = 'ece-theme';
  var THEMES = [
    { id: 'drafting',  name: 'Drafting Table', note: 'White, black and lime', fonts: ['inter-latin', 'manrope-latin'] },
    { id: 'bau',       name: 'BAU Classic',    note: 'Navy and gold', fonts: ['inter-latin'] },
    { id: 'sea',       name: 'Mediterranean',  note: 'Teal and coral, round', fonts: ['nunitosans-latin'] },
    { id: 'jacaranda', name: 'Jacaranda',      note: 'Purple, serif headings', fonts: ['sourcesans3-latin', 'sourceserif4-latin'] },
    { id: 'night',     name: 'Night Lab',      note: 'Dark, easy at night', fonts: ['redhattext-latin', 'redhatdisplay-latin'] },
    { id: 'contrast',  name: 'High Contrast',  note: 'Strongest legibility', fonts: ['atkinsonhyperlegible-latin-400', 'atkinsonhyperlegible-latin-700'] }
  ];
  var root = document.documentElement, tray = null;
  var BASE = document.currentScript.src.replace(/theme\.js.*$/, '');

  function find(id) { return THEMES.filter(function (t) { return t.id === id; })[0]; }
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

  // Every font is declared in /fonts/fonts.css. This only asks for the chosen theme's files early,
  // so the first paint already has them. Pages with their own typeface say so with <html data-font="own">.
  function preload(t) {
    if (root.getAttribute('data-font') === 'own') return;
    t.fonts.forEach(function (name) {
      var l = document.createElement('link');
      l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous';
      l.href = BASE + 'fonts/' + name + '.woff2';
      document.head.appendChild(l);
    });
  }

  function apply(id) {
    var t = find(id) || find(DEFAULT);
    root.setAttribute('data-theme', t.id);
    if (tray) tray.querySelectorAll('.theme-card').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.pick === t.id));
    });
    window.dispatchEvent(new CustomEvent('themechange', { detail: t.id }));
  }

  function choose(id) {
    try { localStorage.setItem(KEY, id); } catch (e) { /* private window: applies to this page only */ }
    apply(id);
  }

  preload(find(saved()) || find(DEFAULT));
  apply(saved());
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(e.newValue); });

  // Paper always gets the BAU look, whatever theme is on screen
  window.addEventListener('beforeprint', function () { apply('bau'); });
  window.addEventListener('afterprint', function () { apply(saved()); });

  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.9 2-1.9 0-1.4-1-1.7-1-2.9 0-.9.7-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.3 17 3 12 3z"/><circle cx="7.5" cy="11.5" r=".6"/><circle cx="10.5" cy="7.5" r=".6"/><circle cx="15" cy="7.5" r=".6"/></svg>';

  function buildTray() {
    tray = document.createElement('div');
    tray.className = 'theme-tray'; tray.id = 'theme-tray';
    tray.setAttribute('popover', 'auto');
    tray.setAttribute('role', 'dialog'); tray.setAttribute('aria-label', 'Choose a theme');
    tray.innerHTML = '<div class="theme-tray-head"><strong>Choose a theme</strong>'
      + '<button type="button" class="theme-done">Done</button></div><div class="theme-cards">'
      + THEMES.map(function (t) {
        return '<button type="button" class="theme-card" data-pick="' + t.id + '" aria-pressed="false">'
          + '<span class="theme-mini" data-theme="' + t.id + '" aria-hidden="true"><span class="tm-bar"><i></i><i></i></span>'
          + '<span class="tm-body"><b>Aa</b><span class="tm-lines"><i></i><i></i></span>'
          + '<span class="tm-row"><i class="tm-btn"></i><i class="tm-gold"></i><i class="tm-chip"></i></span></span></span>'
          + '<span class="theme-name">' + t.name + '</span><span class="theme-note">' + t.note + '</span></button>';
      }).join('') + '</div>';
    document.body.appendChild(tray);
    tray.addEventListener('click', function (e) {
      var c = e.target.closest('.theme-card');
      if (c) choose(c.dataset.pick);
      else if (e.target.closest('.theme-done')) toggle(false);
    });
    tray.addEventListener('toggle', function (e) { tray.classList.toggle('open', e.newState === 'open'); });
    apply(root.getAttribute('data-theme'));
  }

  function toggle(show) {
    if (!tray) buildTray();
    var open = tray.classList.contains('open');
    if (show === undefined) show = !open;
    if (tray.showPopover) { if (show !== open) { show ? tray.showPopover() : tray.hidePopover(); } }
    else tray.classList.toggle('open', show);
  }

  function button(cls, label) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'theme-btn ' + cls; b.title = 'Choose a theme';
    b.innerHTML = ICON + (label ? '<span>Theme</span>' : '');
    if (!label) b.setAttribute('aria-label', 'Choose a theme');
    // An open tray closes itself when anything outside it is pressed; remember that so the click does not reopen it
    var wasOpen = false;
    b.addEventListener('pointerdown', function () { wasOpen = !!tray && tray.classList.contains('open'); });
    b.addEventListener('click', function () { if (!wasOpen) toggle(true); else toggle(false); wasOpen = false; });
    return b;
  }

  function place() {
    var n = 0, all = function (q, f) { document.querySelectorAll(q).forEach(function (h) { f(h); n++; }); };
    all('.header-actions', function (h) { h.insertBefore(button('btn-topbar'), h.firstChild); });
    all('.topbar', function (h) {
      var first = h.querySelector('.btn-topbar:not(.btn-back)');
      if (first) first.parentNode.insertBefore(button('btn-topbar'), first); else h.appendChild(button('btn-topbar', true));
    });
    all('.site-header .header-inner', function (h) { h.appendChild(button('btn-topbar', true)); });
    all('.toc-bar', function (h) { h.appendChild(button('btn-topbar')); });
    all('#sidebar .sidebar-foot', function (h) { h.insertBefore(button('ghost-btn', true), h.firstChild); });
    all('#login-overlay, #scr-login, .gate', function (h) { h.appendChild(button('btn-topbar theme-btn-entry', true)); });
    if (!n) document.body.appendChild(button('btn-topbar theme-btn-float', true));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
})();
