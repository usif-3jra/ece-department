/* AI for Engineering — tool kit (v1.0, Y. Ajra)
   Small helpers shared by the "browser" tools so that each tool file only describes its physics:
   Kit.bench      sliders + RUN TEST + ADD ROW, with an animated canvas
   Kit.invert     find the input that makes f(x) hit a target (grid scan + refinement)
   Kit.mlBlock    TOOL.ml object built on the shared ML lab
   Kit.playground "try it on any case" panel for the challenge page
   Kit.canvas     HiDPI canvas setup */
(function (root) {
  'use strict';
  const C = root.Common;

  function canvas(cv, H) {
    const dpr = root.devicePixelRatio || 1, W = cv.clientWidth || 420; cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); return { g, W, H };
  }
  // slider value <-> position (log sliders use 0..1000 positions)
  const sval = (s, pos) => s.log ? +(s.min * Math.pow(s.max / s.min, pos / 1000)).toPrecision(3) : Number(pos);
  const spos = (s, v) => s.log ? Math.round(1000 * Math.log(v / s.min) / Math.log(s.max / s.min)) : v;
  const srange = s => s.log ? 'min="0" max="1000" step="1"' : `min="${s.min}" max="${s.max}" step="${s.step || 1}"`;
  function sliderRows(sl, pre) {
    return sl.map(s => `<div class="row"><b class="small" style="min-width:92px">${s.label}</b><input type="range" id="${pre}${s.key}" ${srange(s)} value="${spos(s, s.def)}" style="width:200px"><b class="mono" id="${pre}${s.key}v"></b></div>`).join('');
  }
  function sliderVals(el, sl, pre) { const v = {}; sl.forEach(s => { v[s.key] = sval(s, Number(el.querySelector('#' + pre + s.key).value)); }); return v; }
  function sliderShow(el, sl, pre, v) { sl.forEach(s => { el.querySelector('#' + pre + s.key + 'v').textContent = (s.fmt ? s.fmt(v[s.key]) : v[s.key]) + (s.unit ? ' ' + s.unit : ''); }); }

  /* o = { sliders:[{key,label,min,max,step,def,log,unit,fmt}], height, text, measure(v,R,noise)->row, draw(g,W,H,v,row,phase,p),
           readout(row)->html, animMs } */
  function bench(el, ctx, o) {
    const { p, id, noise } = ctx, S = { row: null, n: 0 }, H = o.height || 240;
    el.innerHTML = `<div class="grid2"><div><canvas id="kbc" style="width:100%"></canvas></div><div>
      <p class="small">${o.text}</p>${sliderRows(o.sliders, 'kb_')}
      <div class="row"><button class="btn" id="kbt">▶ RUN TEST</button></div><div id="kbm" class="small" style="min-height:20px"></div>
      <div class="row"><button class="btn primary" id="kba" disabled>＋ ADD ROW TO DATASET</button></div>
      <p class="small muted">Blue = model inputs (what you set), gold = what the model predicts (what you measured). Take at least three readings with clearly different settings.</p></div></div>`;
    const q = s => el.querySelector(s), vals = () => sliderVals(el, o.sliders, 'kb_');
    let anim = null;
    const draw = phase => { const { g, W } = canvas(q('#kbc'), H); o.draw(g, W, H, vals(), S.row, phase, p); };
    const show = () => sliderShow(el, o.sliders, 'kb_', vals());
    o.sliders.forEach(s => { q('#kb_' + s.key).oninput = () => { show(); S.row = null; q('#kbm').innerHTML = ''; q('#kba').disabled = true; draw(); }; });
    q('#kbt').onclick = () => {
      const v = vals(), R = C.rng(`AIENG|${o.tag || 'kit'}|bench|${id}|${JSON.stringify(v)}|${S.n++}`); S.row = o.measure(v, R, noise);
      const t0 = performance.now(), dur = o.animMs || 1200; if (anim) cancelAnimationFrame(anim); q('#kba').disabled = true; q('#kbm').innerHTML = '';
      const step = () => { const e = Math.min(1, (performance.now() - t0) / dur); draw(e); if (e < 1) anim = requestAnimationFrame(step); else { q('#kbm').innerHTML = o.readout(S.row); q('#kba').disabled = false; } };
      anim = requestAnimationFrame(step);
    };
    q('#kba').onclick = () => { const r = S.row; S.row = null; q('#kba').disabled = true; q('#kbm').innerHTML = '✔ added — change the settings and run the next test'; ctx.addRow(r); draw(); };
    show(); draw();
  }

  /* find x in [lo,hi] with f(x) = target. first:true → the first crossing when scanning from lo (else the closest point) */
  function invert(f, lo, hi, target, o = {}) {
    const n = o.n || 300, X = k => o.log ? lo * Math.pow(hi / lo, k / n) : lo + (hi - lo) * k / n;
    let best = lo, be = Infinity, prev = null, px = null;
    for (let k = 0; k <= n; k++) {
      const x = X(k), e = f(x) - target;
      if (!isFinite(e)) continue;
      if (o.first && prev !== null && (prev <= 0) !== (e <= 0)) { // refine the bracket by bisection
        let a = px, b = x, fa = prev; for (let i = 0; i < 30; i++) { const m = (a + b) / 2, fm = f(m) - target; if ((fa <= 0) === (fm <= 0)) { a = m; fa = fm; } else b = m; }
        return (a + b) / 2;
      }
      if (Math.abs(e) < be) { be = Math.abs(e); best = x; }
      prev = e; px = x;
    }
    return best;
  }

  /* TOOL.ml for the shared lab. SPEC.refs(p) -> [{name, f}] (theory rows); extra fields are copied into the result */
  function mlBlock(SPEC, extra) {
    const own = root.AITOOL && root.AITOOL.models; if (own && own.length) { SPEC.models = own.slice(); SPEC.allModelsChecked = true; }
    const prep = p => { SPEC.references = SPEC.refs ? SPEC.refs(p) : []; };
    return Object.assign({
      task: 'regression', mode: 'browser', defaultN: 1000, threshold: 0.9, stageDesc: 'Bench · dataset · training',
      renderLab: (el, api) => { prep(api.p); return root.Lab.render(el, api, SPEC); },
      buildModel: (j, p, id) => { prep(p); const m = root.Lab.buildModel(SPEC, j, p, id); m.type = j.model; return m; },
      validate: (m, p, id) => root.Lab.validate(SPEC, m, p, id),
      reportHTML: (p, rec) => root.Lab.reportHTML(SPEC, rec),
      dataset: (p, id, N) => SPEC.genRows(p, id, Math.min(N, 3000), 0.01)
    }, extra);
  }

  /* o = { title, text, sliders, evaluate(v, model) -> { rows:[[label, decision, outcome, error]], head:[...4], draw?(g,W,H) }, height } */
  function playground(el, ctx, o) {
    const { model, esc } = ctx, H = o.height || 220;
    el.innerHTML = `<h3>${o.title}</h3><p class="small">${o.text}</p>${model ? `<div class="grid2"><div>${sliderRows(o.sliders, 'kp_')}
      <div class="row"><button class="btn accent" id="kpt">▶ TEST THIS CASE</button></div><div id="kpo" class="small"></div></div><div><canvas id="kpc" style="width:100%"></canvas></div></div>`
      : '<div class="msg info">Submit a model in the ML lab first.</div>'}`;
    if (!model) return;
    const q = s => el.querySelector(s), vals = () => sliderVals(el, o.sliders, 'kp_'), show = () => sliderShow(el, o.sliders, 'kp_', vals());
    o.sliders.forEach(s => { q('#kp_' + s.key).oninput = show; }); show();
    let anim = null;
    q('#kpt').onclick = () => {
      const r = o.evaluate(vals(), model), h = r.head || ['', 'decision', 'result', 'error'];
      q('#kpo').innerHTML = `<table class="spec"><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr>${r.rows.map(w => `<tr><td>${esc(String(w[0]))}</td>${w.slice(1).map(x => `<td class="num">${x}</td>`).join('')}</tr>`).join('')}</table>`;
      if (r.draw) { const t0 = performance.now(); if (anim) cancelAnimationFrame(anim); const step = () => { const e = Math.min(1, (performance.now() - t0) / (o.animMs || 1500)); const { g, W } = canvas(q('#kpc'), H); r.draw(g, W, H, e); if (e < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); }
    };
  }

  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  root.Kit = { canvas, bench, invert, mlBlock, playground, mean, sval, spos };
})(typeof window !== 'undefined' ? window : globalThis);
