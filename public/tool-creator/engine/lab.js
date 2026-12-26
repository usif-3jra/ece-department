/* AI for Engineering — generic in-browser ML lab (v1.0, Y. Ajra)
   Used by "browser" ML tools (no MATLAB). A tool supplies a spec:
   { toolId, nIn, targets:[{key,label,unit,range,d}], features:{raw:{label,f},phys:{label,f}}, cols:[{h,v,t:'f'|'g'}],
     csvHeader, genRows(p,id,n,noise), hiddenSet(p,id,noise), reference(x)->[..targets], refName,
     bench(el, ctx), intro, genNote, minManual, nHidden }
   Rows are arrays: nIn measured inputs, then one value per target (+ optional extra tags, ignored). */
(function (root) {
  'use strict';
  const C = root.Common;
  const ML = () => root.ML;

  const splitOf = (n, id) => ML().split(n, 0.2, id + '|' + n);
  // first n training rows; a tool may instead spread them evenly over its operating range (spec.spread(row) -> number)
  function pickTrain(s, sp, n, rows) {
    const t = sp.train; n = Math.min(n || t.length, t.length); if (!s.spread || n >= t.length) return t.slice(0, n);
    const o = [...t].sort((a, b) => s.spread(rows[a]) - s.spread(rows[b])); return Array.from({ length: n }, (_, k) => o[Math.round(k * (o.length - 1) / Math.max(1, n - 1))]);
  }
  const nRow = s => s.nIn + s.targets.length;
  function allRows(s, p, id, lab, noise) { return [...(lab.manual || []).map(m => m.slice(0, nRow(s))), ...s.genRows(p, id, lab.gen || 0, noise)]; }
  function trainMulti(s, type, fs, rows, seed) {
    const F = s.features[fs].f, X = rows.map(F), ms = s.targets.map((t, k) => ML().fit(type, X, rows.map(r => r[s.nIn + k]), { seed: seed + '|' + k }));
    return x => { const z = F(x); return ms.map(m => m(z)); };
  }
  function buildModel(s, j, p, id) {
    if (j.format !== 'AIENG-BROWSER-v1' || j.toolId !== s.toolId) throw new Error('Not a model of this tool.');
    if (String(j.studentId) !== String(id)) throw new Error('This model belongs to another student ID.');
    const rows = allRows(s, p, id, j, j.noise), sp = splitOf(rows.length, id), tr = pickTrain(s, sp, j.nTrain, rows), m = trainMulti(s, j.model, j.features, tr.map(i => rows[i]), id);
    m.meta = j; m.noise = j.noise; return m;
  }
  function validate(s, model, p, id) {
    const H = s.hiddenSet(p, id, model.noise ?? 0.01), P = H.map(x => model(x.slice(0, s.nIn)));
    const ms = s.targets.map((t, k) => ML().metrics(H.map(r => r[s.nIn + k]), P.map(q => q[k])));
    return { value: Math.min(...ms.map(m => m.r2)), label: `R² (lower of ${s.targets.map(t => t.key).join(', ')})`, text: s.targets.map((t, k) => `${t.key} ${ms[k].r2.toFixed(4)}`).join(' · ') };
  }

  function render(el, api, s) {
    const { p, id, cfg, esc, UI } = api, M = ML(), noise = (cfg.challenge.noise ?? 1) / 100, NG = Math.max(200, Math.min(3000, Number(cfg.datasetN) || 1000));
    const MIN = s.minManual || 3, T = s.targets, nT = T.length, thr = cfg.mlThreshold, MODEL_KEYS = s.models || ['linear', 'poly2', 'knn', 'tree', 'forest'];
    const rangeOf = t => typeof t.range === 'function' ? t.range(p) : t.range, D = s.derived;
    const W = api.work.lab || {}, lab = { manual: (W.manual || []).map(r => r.slice()), gen: W.gen || 0 };
    const L = { results: {}, sel: null, tgt: 0 };
    (W.results || []).forEach(r => { L.results[r.key] = { ...r, m: r.m.map(q => ({ ...q })) }; });
    const persist = () => api.save({ 'lab/manual': lab.manual, 'lab/gen': lab.gen, 'lab/results': null });
    const saveResults = () => api.save({ 'lab/results': Object.values(L.results).map(r => ({ key: r.key, name: r.name, type: r.type, fs: r.fs, n: r.n, d: r.d || null, m: r.m.map(q => ({ r2: q.r2, rmse: q.rmse })) })) });
    const REFS = s.references || [{ name: s.refName, f: s.reference }];
    const rows = () => allRows(s, p, id, lab, noise);
    el.innerHTML = `<section class="sheet"><div class="sheet-label">SHEET ${api.idx + 1} — MACHINE LEARNING LAB</div><h2>${s.title || 'Reverse-engineering with data'}</h2>
      <p class="lead">${s.intro} Pass mark: R² ≥ ${thr} for ${T.map(t => t.label).join(' and ')} on ${s.nHidden || 500} hidden cases.</p>
      <h3>1 · ${s.benchTitle || 'Bench — practice cases'}</h3><div id="bench"></div>
      <h3>2 · Dataset</h3><div id="ds"></div>
      <h3>3 · Train and compare</h3>
      ${Object.keys(s.features).length > 1 ? `<div class="row"><b class="small">Features:</b>${Object.entries(s.features).map(([k, f], i) => `<label class="small"><input type="radio" name="fs" value="${k}" ${i === 0 ? 'checked' : ''}> ${f.label}</label>`).join('')}</div>` : `<input type="radio" name="fs" value="${Object.keys(s.features)[0]}" checked hidden>`}
      <div class="row"><b class="small">Models:</b>${MODEL_KEYS.map(k => `<label class="small" title="${M.MODELS[k].note}"><input type="checkbox" data-m="${k}" ${s.allModelsChecked || k === 'linear' || k === 'forest' ? 'checked' : ''}> ${M.MODELS[k].name}</label>`).join('')}</div>
      <div class="row"><b class="small">Training rows:</b><input type="range" id="ntr" min="20" max="800" step="10" value="800" style="width:260px"><b class="mono" id="ntrv">800</b><span class="small muted">fewer rows = less experience for the model; the test rows stay the same</span></div>
      <div class="row"><button class="btn primary" id="train">▶ TRAIN SELECTED MODELS</button><span class="small muted" id="tmsg"></span></div>
      <div id="cmp"></div><div id="insp"></div>
      <h3>4 · Submit your model</h3><div id="sub"></div><div id="mlres"></div>
      <div class="row" style="margin-top:12px"><span class="grow"></span><span id="nx">${api.nextBtn()}</span></div></section>`;
    const $ = q => el.querySelector(q);
    const changed = () => { persist(); L.results = {}; L.refs = null; dataset(); compare(); };
    s.bench($('#bench'), { p, id, noise, esc, C, UI, addRow: r => { lab.manual.push(r); if (lab.gen) lab.gen = Math.max(0, NG - lab.manual.length); changed(); } });

    if (UI.demo()) UI.helper($('#bench'), 'Take 3 readings for me', () => { lab.manual.push(...s.genRows(p, id + '-bench', 3, noise).map(r => r.slice(0, nRow(s)))); if (lab.gen) lab.gen = Math.max(0, NG - lab.manual.length); changed(); });
    function dataset() {
      const all = rows(), nm = lab.manual.length, canGen = nm >= MIN && nm + lab.gen < NG;
      const th = `<tr><th></th>${s.cols.map(c => `<th class="${c.t}">${c.h}</th>`).join('')}<th></th></tr>`;
      const tr = (r, i, src, del) => `<tr><td class="mono small">${src}</td>${s.cols.map(c => `<td class="num">${C.fmt(c.v(r), 4)}</td>`).join('')}<td>${del ? `<button class="btn sm" data-del="${i}">✕</button>` : ''}</td></tr>`;
      $('#ds').innerHTML = `<style>#ds th.f{color:#0b6bd3}#ds th.g{color:#a8843a}</style>
        <p class="small">${nm} measured row(s) from the bench${nm < MIN ? ` — take at least ${MIN} measurements, then the tool completes the dataset to ${NG} rows` : ''} · ${lab.gen} generated row(s) · <b>${all.length}</b> rows in total. Blue columns = features (inputs), gold = targets (answers).</p>
        <div class="tbl-wrap" style="max-height:260px;overflow:auto"><table class="spec">${th}${lab.manual.map((r, i) => tr(r, i, 'M' + (i + 1) + (s.manualTag ? ' ' + s.manualTag(r) : ''), true)).join('')}${all.slice(nm, nm + 8).map((r, i) => tr(r, i, 'G' + (i + 1), false)).join('')}${lab.gen > 8 ? `<tr><td colspan="${s.cols.length + 2}" class="small muted">… ${lab.gen - 8} more generated rows (download the CSV to inspect all of them)</td></tr>` : ''}</table></div>
        <div class="row" style="margin-top:8px"><button class="btn primary" id="gen" ${canGen ? '' : 'disabled'}>＋ COMPLETE THE DATASET TO ${NG} ROWS</button><button class="btn" id="clr" ${lab.gen ? '' : 'disabled'}>CLEAR GENERATED</button><button class="btn" id="csv" ${all.length ? '' : 'disabled'}>⬇ DATASET (CSV)</button></div>
        <p class="small muted">${s.genNote}</p>`;
      el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { lab.manual.splice(+b.dataset.del, 1); if (lab.gen) lab.gen = Math.max(0, NG - lab.manual.length); changed(); });
      $('#gen').onclick = () => { lab.gen = Math.max(0, NG - nm); changed(); };
      $('#clr').onclick = () => { lab.gen = 0; changed(); };
      $('#csv').onclick = () => UI.download(`${s.toolId}_dataset_${id}.csv`, C.toCSV(['source', ...s.csvHeader], all.map((r, i) => [i < nm ? 'manual' : 'generated', ...r.slice(0, nRow(s))])), 'text/csv');
      const nT = splitOf(Math.max(1, all.length), id).train.length, sl = $('#ntr');
      sl.min = Math.min(20, nT); sl.max = Math.max(20, nT); sl.value = nT; $('#ntrv').textContent = nT; sl.oninput = () => { $('#ntrv').textContent = sl.value; };
    }
    const score = r => D && D.err && r.d ? -D.err(r.d, p) : Math.min(...r.m.map(q => q.r2));
    function best() { const ks = Object.keys(L.results); return ks.length ? ks.reduce((u, v) => score(L.results[v]) > score(L.results[u]) ? v : u) : null; }
    function refsOnTest() {
      const all = rows(), sp = splitOf(all.length, id), te = sp.test.map(i => all[i]);
      L.yTest = te; L.nTest = te.length; L.nTrain = sp.train.length;
      L.refs = REFS.map((q, j) => ({ key: 'ref' + j, name: q.name, ...met(te, te.map(x => q.f(x.slice(0, s.nIn)))) }));
    }
    function met(te, pred) { return { pred, m: T.map((t, k) => { const q = M.metrics(te.map(r => r[s.nIn + k]), pred.map(z => isFinite(z[k]) ? z[k] : 0)); return { r2: q.r2, rmse: q.rmse }; }) }; }
    function compare() {
      const keys = Object.keys(L.results);
      if (!keys.length) { $('#cmp').innerHTML = ''; $('#insp').innerHTML = ''; subPanel(); return; }
      if (!L.refs) refsOnTest();
      const b = best(); if (!L.sel) L.sel = b;
      const cell = q => `<td class="num">${C.fmt(q.r2, 4)}</td><td class="num">${C.fmt(q.rmse, 4)}</td>`;
      const dcell = r => D ? D.cols.map((c, i) => `<td class="num">${r.d && isFinite(r.d[i]) ? C.fmt(r.d[i], 4) : '—'}</td>`).join('') : '';
      const line = (name, r, key, n, star) => `<tr data-k="${key}" style="cursor:pointer${star ? ';background:#e5f4e4' : ''}"><td>${star ? '★ ' : ''}${name}</td><td class="num">${n}</td>${r.m.map(cell).join('')}${dcell(r)}</tr>`;
      $('#cmp').innerHTML = `<p class="small">Every model is tested on the same ${L.nTest} held-out rows it never saw. Click a row to inspect it; ★ = best model so far (${D && D.err ? (D.bestText || 'smallest error in ' + D.title) : 'highest R²'}).${D && D.note ? ' ' + D.note : ''} RMSE carries each target's own unit. R² can be negative when a model does worse than always predicting the mean.</p>
        <div class="tbl-wrap"><table class="spec"><tr><th rowspan="2">MODEL</th><th rowspan="2">TRAINING ROWS</th>${T.map(t => `<th colspan="2">${t.label.toUpperCase()}</th>`).join('')}${D ? `<th colspan="${D.cols.length}">${D.title.toUpperCase()}</th>` : ''}</tr><tr>${T.map(t => `<th>R²</th><th>RMSE [${t.unit}]</th>`).join('')}${D ? D.cols.map(c => `<th>${c}</th>`).join('') : ''}</tr>
        ${L.refs.map(r => line(`<i>${r.name} (no ML)</i>`, { ...r, d: D && D.truth ? D.truth(p) : null }, r.key, '—', false)).join('')}${keys.map(k => line(L.results[k].name, L.results[k], k, L.results[k].n, k === b)).join('')}</table></div>`;
      el.querySelectorAll('#cmp [data-k]').forEach(r => r.onclick = () => { L.sel = r.dataset.k; inspect(); });
      inspect(); subPanel();
    }
    function inspect() {
      const r = L.sel && (L.sel.startsWith('ref') ? (L.refs || []).find(q => q.key === L.sel) : L.results[L.sel]); if (!r) { $('#insp').innerHTML = ''; return; }
      if (!r.pred) { const all = rows(), sp = splitOf(all.length, id), f = trainMulti(s, r.type, r.fs, pickTrain(s, sp, r.n, all).map(i => all[i]), id); r.pred = L.yTest.map(x => f(x.slice(0, s.nIn))); }
      const k = L.tgt, t = T[k], y = L.yTest.map(q => q[s.nIn + k]), yh = r.pred.map(q => q[k]), e = yh.map((v, i) => v - y[i]), u = t.unit;
      $('#insp').innerHTML = `<div class="row" style="margin-top:10px"><b>${esc(r.name)}</b><span class="grow"></span>${T.map((q, i) => `<button class="btn sm ${i === k ? 'primary' : ''}" data-t="${i}">${q.key}</button>`).join('')}</div>
        <div class="grid3"><canvas id="p1"></canvas><canvas id="p2"></canvas><canvas id="p3"></canvas></div>
        <div class="tbl-wrap" style="max-height:200px;overflow:auto;margin-top:8px"><table class="spec"><tr><th>TEST ROW</th><th>ACTUAL [${u}]</th><th>PREDICTED [${u}]</th><th>ERROR [${u}]</th><th>|ERROR| [${u}]</th></tr>
        ${y.slice(0, 25).map((v, i) => `<tr><td class="mono">${i + 1}</td><td class="num">${C.fmt(v, 4)}</td><td class="num">${C.fmt(yh[i], 4)}</td><td class="num">${C.fmt(e[i], 3)}</td><td class="num">${C.fmt(Math.abs(e[i]), 3)}</td></tr>`).join('')}</table></div>`;
      el.querySelectorAll('#insp [data-t]').forEach(b => b.onclick = () => { L.tgt = +b.dataset.t; inspect(); });
      const lim = rangeOf(t), span = lim[1] - lim[0], cl = v => isFinite(v) ? Math.max(lim[0] - span, Math.min(lim[1] + span, v)) : lim[0];
      M.scatter($('#p1'), y, yh.map(cl), { title: `actual vs predicted ${t.key}`, xlabel: `actual [${u}]`, xr: lim, yr: lim, ref: 'diag' });
      const ea = e.map(v => isFinite(v) ? Math.abs(v) : 0).sort((a, b) => a - b), er = (ea[Math.floor(ea.length * 0.98)] || 1) * 1.2;
      M.scatter($('#p2'), yh.map(cl), e.map(v => isFinite(v) ? v : 0), { title: 'residual vs predicted', xlabel: `predicted [${u}]`, xr: lim, yr: [-er, er], ref: 'zero' });
      M.hist($('#p3'), e.map(v => isFinite(v) ? Math.max(-er, Math.min(er, v)) : 0), { title: 'residual distribution', xlabel: `error [${u}]` });
    }
    $('#train').onclick = () => {
      const types = [...el.querySelectorAll('[data-m]:checked')].map(x => x.dataset.m), fs = el.querySelector('[name=fs]:checked').value, all = rows(), n = Number($('#ntr').value);
      if (all.length < 50) { $('#tmsg').textContent = 'Complete the dataset first.'; return; }
      if (!types.length) { $('#tmsg').textContent = 'Select at least one model.'; return; }
      $('#tmsg').textContent = 'Training… (a few seconds)'; $('#train').disabled = true;
      setTimeout(() => {
        refsOnTest(); const sp = splitOf(all.length, id), tr = pickTrain(s, sp, n, all).map(i => all[i]);
        for (const t of types) { const f = trainMulti(s, t, fs, tr, id), key = `${t}|${fs}|${n}`; L.results[key] = { key, name: Object.keys(s.features).length > 1 ? `${M.MODELS[t].name} · ${s.features[fs].short || fs}` : M.MODELS[t].name, type: t, fs, n, d: D ? D.fn(f, tr, p) : null, ...met(L.yTest, L.yTest.map(x => f(x.slice(0, s.nIn)))) }; L.sel = key; }
        saveResults(); $('#tmsg').textContent = ''; $('#train').disabled = false; compare();
      }, 30);
    };
    function subPanel() {
      const keys = Object.keys(L.results), r = api.res('ml');
      $('#sub').innerHTML = keys.length ? `<div class="row"><select class="btn" id="pick">${keys.map(k => `<option value="${k}" ${k === best() ? 'selected' : ''}>${k === best() ? '★ ' : ''}${esc(L.results[k].name)} · ${L.results[k].n} rows · ${D && D.err && L.results[k].d ? 'error ' + C.fmt(D.err(L.results[k].d, p), 3) + ' %' : 'R² ' + C.fmt(score(L.results[k]), 4)}</option>`).join('')}</select><button class="btn accent" id="go">SUBMIT FOR VALIDATION</button></div>
        <p class="small muted">The submitted model is re-trained from your dataset and tested on ${s.nHidden || 500} hidden cases it has never seen.</p>` : `<p class="small muted">Train at least one model first.</p>`;
      if (r.done && !$('#mlres').innerHTML) $('#mlres').innerHTML = `<div class="msg ${r.correct ? 'ok' : 'info'}">Last submission: ${esc(r.modelType || '')} — ${esc(r.text || '')}${r.correct ? ' ✔ passed' : ''}.</div>`;
      if (!keys.length) return;
      $('#go').onclick = () => {
        const R = L.results[$('#pick').value];
        const j = { format: 'AIENG-BROWSER-v1', toolId: s.toolId, studentId: id, modelType: `${R.name} · ${R.n} training rows`, model: R.type, features: R.fs, nTrain: R.n, manual: lab.manual.map(x => x.slice(0, nRow(s))), gen: lab.gen, noise };
        $('#mlres').innerHTML = '<div class="msg info">Validating on hidden cases…</div>';
        setTimeout(async () => {
          try {
            const o = await api.recordModel(j);
            $('#mlres').innerHTML = `<div class="grid3" style="margin-top:12px"><div class="metric"><span>MODEL</span><b style="font-size:14px">${esc(R.name)}</b></div><div class="metric"><span>HIDDEN-TEST R²</span><b style="font-size:16px">${esc(o.v.text)}</b></div><div class="metric"><span>PASS MARK</span><b>R² ≥ ${thr}</b></div></div>
              <div class="msg ${o.pass ? 'ok' : 'warn'}">${o.pass ? `✔ Validation passed — ${api.fmtM(o.marks)} marks. This model will be used in the challenge.` : `Below the pass mark. Compare your models with the theory rows: which features, and how many training rows, does a model need to do as well as theory?`}</div>`;
            $('#nx').innerHTML = api.nextBtn(); api.wireNext();
          } catch (e) { $('#mlres').innerHTML = `<div class="msg bad">✘ ${esc(e.message)}</div>`; }
        }, 30);
      };
    }
    dataset(); compare(); api.wireNext();
  }
  function reportHTML(s, rec) {
    const lab = (rec.work && rec.work.lab) || {}, m = lab.model;
    return `<p>Dataset built by the student: ${(lab.manual || []).length} manual bench row(s) + ${lab.gen || 0} generated row(s).${m ? ` Submitted model: ${m.modelType}.` : ''}</p>`;
  }
  root.Lab = { render, buildModel, validate, reportHTML, trainMulti, allRows, splitOf, pickTrain };
})(typeof window !== 'undefined' ? window : globalThis);
