/* One file, two pages: the student page, and the instructor page at the same address with #instructor */
(function () {
  'use strict';
  const A = window.AITOOL;
  window.goRole = role => { if (A.bridge) window.parent.postMessage({ aitool: 'role', role }, '*'); else { location.hash = role === 'admin' ? 'instructor' : ''; location.reload(); } };
  const role = A.role || (/instructor|admin/i.test(location.hash + location.search) ? 'admin' : 'student');
  let on = false;
  window.__start = () => { if (on) return; on = true;
    if (!window.TOOL) { document.getElementById('app').innerHTML = '<div class="login-wrap"><div class="msg bad">This tool could not start. Test it again in the AI Tool Creator.</div></div>'; return; }
    role === 'admin' ? window.startAdmin() : window.startStudent(); };
  if (A.bridge) addEventListener('keydown', e => { if (e.key === 'Escape') window.parent.postMessage({ aitool: 'esc' }, '*'); });
  if (A.bridge) window.parent.postMessage({ aitool: 'hello', role }, '*'); else window.__start();
})();
