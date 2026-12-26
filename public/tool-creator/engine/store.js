/* Where the page keeps its data in demo mode: this browser, or the AI Tool Creator while a tool is being tested there */
(function (root) {
  'use strict';
  const A = root.AITOOL, cbs = [];
  const memory = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } }; };
  const real = n => { try { const s = root[n]; s.setItem('aitool_try', '1'); s.removeItem('aitool_try'); return s; } catch { return memory(); } };
  root.SS = A.bridge ? memory() : real('sessionStorage');
  if (A.bridge) {
    // the test window has no storage of its own: the creator keeps the data and passes it between the two pages
    const m = memory();
    root.LS = { getItem: m.getItem, setItem: (k, v) => { m.setItem(k, v); root.parent.postMessage({ aitool: 'set', k, v: String(v) }, '*'); }, removeItem: m.removeItem, onChange: f => cbs.push(f) };
    root.addEventListener('message', e => {
      if (e.source !== root.parent || !e.data) return;
      if (e.data.aitool === 'data') { Object.entries(e.data.all).forEach(([k, v]) => m.setItem(k, v)); if (root.__start) root.__start(); }
      if (e.data.aitool === 'set') { m.setItem(e.data.k, e.data.v); cbs.forEach(f => f(e.data.k)); }
    });
  } else {
    const s = real('localStorage');
    root.LS = { getItem: k => s.getItem(k), setItem: (k, v) => s.setItem(k, v), removeItem: k => s.removeItem(k), onChange: f => root.addEventListener('storage', e => f(e.key)) };
  }
})(window);
