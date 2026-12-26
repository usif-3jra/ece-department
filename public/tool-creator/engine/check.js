/* The automatic check of a new tool. Runs in the background (a worker), away from the page, on several student IDs */
(function (root) {
  'use strict';
  const C = root.Common, K = root.Kit, say = m => root.postMessage(m);
  const good = x => typeof x === 'number' && isFinite(x);
  root.runCheck = function (o) {
    const T = root.TOOL, out = [], add = (key, ok, text, detail) => { out.push({ key, ok, text, detail: detail || '' }); };
    const step = (n, text) => say({ step: n, text });
    try {
      if (!T) { add('load', false, 'The code did not create a tool.', 'root.TOOL is not set after the code runs.'); return say({ done: out }); }
      const miss = ['id', 'courseLine', 'title', 'subtitle', 'dept', 'params', 'systemHTML', 'sheets', 'ml', 'challenge', 'sketchSVG'].filter(k => !T[k]);
      const mch = T.challenge ? ['run', 'draw', 'metrics', 'plots', 'describe', 'convLabel'].filter(k => !T.challenge[k]) : [];
      if (miss.length || mch.length) { add('load', false, 'Some parts of the tool are missing.', 'Missing in root.TOOL: ' + [...miss, ...mch.map(k => 'challenge.' + k)].join(', ')); return say({ done: out }); }
      const web = T.ml.mode === 'browser';
      if (web !== (o.ml === 'web')) { add('load', false, web ? 'This tool trains its models in the page, but you chose MATLAB.' : 'This tool uses MATLAB, but you chose models inside the page.', `ml.mode is "${T.ml.mode}" but the instructor chose ${o.ml === 'web' ? 'browser models (Kit.mlBlock)' : 'MATLAB (mode grid or predict)'}.`); return say({ done: out }); }
      const s = C.defaultConfig(T).challenge, ids = Array.from({ length: o.n || 5 }, (_, k) => String(202300017 + k * 7919)), P = ids.map(id => Object.assign(T.params(id), { _id: id }));
      if (typeof T.hero !== 'function') add('hero', false, 'The animated figure of the sign in page is missing.', 'root.TOOL.hero(g, W, H, t) is not a function.');

      step(1, 'Checking the questions');
      const sets = P.map(p => Object.assign({}, ...T.sheets.map(sh => sh.answers(p)))), keys = T.sheets.flatMap(sh => sh.keys.map(k => k.key));
      const bad = keys.filter(k => sets.some(a => !good(a[k]))), dup = keys.filter((k, i) => keys.indexOf(k) !== i);
      const zero = keys.filter(k => sets.some(a => a[k] === 0));
      const html = P.map(p => T.systemHTML(p) + T.sheets.map(sh => (typeof sh.lead === 'function' ? sh.lead(p) : sh.lead) + (sh.solution ? sh.solution(p) : '')).join('')), broken = html.some(h => /undefined|NaN|\[object/.test(h));
      const okQ = keys.length && !bad.length && !dup.length && !zero.length && !broken;
      add('questions', !!okQ, okQ ? `The ${keys.length} questions have correct answers for every student.` : 'Some questions have no valid answer.', okQ ? '' : [bad.length && 'no finite answer for: ' + bad.join(', '), dup.length && 'repeated keys: ' + dup.join(', '), zero.length && 'answer is exactly 0 for: ' + zero.join(', '), broken && 'systemHTML, lead or solution prints undefined, NaN or [object]'].filter(Boolean).join('; '));
      const same = new Set(sets.map(a => JSON.stringify(a))).size < Math.min(4, ids.length);
      add('personal', !same, same ? 'Different students get the same numbers.' : 'Every student gets different numbers.', same ? 'params(id) must draw several values from C.rng so that the answers differ between IDs.' : '');

      step(2, 'Running the challenge');
      const t0 = Date.now(), base = P.map(p => ({ conv: T.challenge.run(p, s, 'conventional'), ref: T.challenge.run(p, s, 'reference') })), slow = (Date.now() - t0) / P.length / 1000;
      const shape = base.every(b => [b.conv, b.ref].every(r => r && good(r.cost) && r.trace && Array.isArray(r.trace.t) && r.trace.t.length > 1 && T.challenge.plots.every(q => (q.keys || (q.series || []).map(z => z.key)).every(k => !k || (Array.isArray(r.trace[k]) && r.trace[k].length === r.trace.t.length && r.trace[k].every(good)))) && T.challenge.metrics.every(m => good(r.metrics[m.key]))));
      const gap = base.every(b => b.ref.cost < b.conv.cost * 0.98);
      add('challenge', shape && gap, shape && gap ? 'The textbook decision leaves room for a better one.' : 'The challenge does not work as it should.', shape ? (gap ? '' : `reference cost must be clearly below the conventional cost; got (conventional, reference) = ${base.map(b => `(${C.fmt(b.conv.cost)}, ${C.fmt(b.ref.cost)})`).join(' ')}`) : 'run() must return {trace, cost, metrics} with finite numbers; every key named in plots must be an array in trace, as long as trace.t.');
      if (slow > 6) add('speed', false, 'The challenge is slow.', `conventional + reference take ${slow.toFixed(1)} s per student; keep them below 3 s (cache repeated work, fewer integration steps).`);

      const thr = T.ml.threshold ?? 0.9, minI = T.challenge.minIndex ?? 60, res = {};
      const kinds = web ? (o.models && o.models.length ? o.models : ['linear', 'forest', 'nn']) : ['linear', 'forest'];
      P.forEach((p, i) => {
        kinds.forEach((m, j) => {
          step(3, `Training models for student ${i + 1} of ${P.length}`);
          let v, model;
          if (web) { model = T.ml.buildModel({ format: 'AIENG-BROWSER-v1', toolId: T.id, studentId: ids[i], model: m, features: 'raw', nTrain: 800, manual: [], gen: 1000, noise: (s.noise ?? 1) / 100 }, p, ids[i]); v = T.ml.validate(model, p, ids[i]).value; }
          else {
            const js = root.Proxy2.sampleJSON(T, p, ids[i], T.ml.task === 'classification' ? 1200 : 3000, m); model = T.ml.mode === 'grid' ? C.makeGridModel(js, T.ml.predictors.map(q => q.name)) : C.makePredModel(js);
            let y, yh; if (T.ml.mode === 'grid') { const h = T.ml.hiddenTest(p, ids[i]); y = h.y; yh = h.X.map(x => model(...x)); } else { const q = T.ml.predictSet(p, ids[i]), at = q.ids.map((_, k) => k).filter(k => q.hidden[k]); y = at.map(k => q.y[k]); yh = at.map(k => model(q.ids[k])); }
            v = T.ml.task === 'classification' ? C.accuracy(y, yh) : C.r2rmse(y, yh.map(Number)).r2;
          }
          const r = T.challenge.run(p, s, model), ix = r.failed ? 0 : C.captureIndex(base[i].conv.cost, r.cost, base[i].ref.cost);
          (res[m] = res[m] || []).push({ v, ix });
        });
      });
      const M = root.ML.MODELS, rows = Object.entries(res).map(([m, a]) => ({ m, name: M[m].name, v: Math.min(...a.map(x => x.v)), ix: Math.min(...a.map(x => x.ix)) }));
      const learn = P.every((_, i) => kinds.some(m => res[m][i].v >= thr)), win = P.every((_, i) => kinds.some(m => res[m][i].v >= thr && res[m][i].ix >= minI));
      const what = T.ml.task === 'classification' ? 'accuracy' : 'R2', tab = rows.map(r => `${r.name}: worst ${what} ${r.v.toFixed(3)}, worst index ${r.ix.toFixed(0)}`).join('; ');
      add('learn', learn, learn ? 'The models can learn this system.' : 'No model reaches the pass mark for every student.', learn ? '' : `threshold ${thr}. ${tab}`);
      add('win', win, win ? 'A good model beats the textbook decision for every student.' : 'The models do not beat the textbook decision for every student.', win ? '' : `minIndex ${minI}. ${tab}`);
      say({ done: out, rows, thr, minI, what });
    } catch (e) { add('crash', false, 'The code stops with an error.', String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); say({ done: out }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
