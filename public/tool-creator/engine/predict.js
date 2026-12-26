/* MATLAB tools: the points file, the predictions that come back, and a sample model for testing without MATLAB */
(function (root) {
  'use strict';
  const C = root.Common;
  const names = T => T.ml.predictors.map(v => v.name);
  /* every point of the grid; the first predictor changes fastest, as in MATLAB ndgrid */
  function gridPoints(T) {
    const ax = names(T).map(n => T.ml.axes[n]), total = ax.reduce((a, b) => a * b.length, 1), out = new Array(total);
    for (let i = 0; i < total; i++) { let r = i; out[i] = ax.map(a => { const v = a[r % a.length]; r = Math.floor(r / a.length); return v; }); }
    return out;
  }
  function points(T, p, id) {
    if (T.ml.mode === 'grid') return { head: names(T), rows: gridPoints(T) };
    const s = T.ml.predictSet(p, id); return { head: ['id', ...names(T)], rows: s.ids.map((k, i) => [k, ...s.X[i]]) };
  }
  function toJSON(T, p, id, values, type, source) {
    const j = { format: 'AIENG-MODEL-v1', toolId: T.id, studentId: String(id), mode: T.ml.mode, task: T.ml.task, modelType: type, predictors: names(T), values, created: new Date().toISOString().slice(0, 19).replace('T', ' '), source };
    if (T.ml.mode === 'grid') j.axes = T.ml.axes; else j.ids = T.ml.predictSet(p, id).ids;
    return j;
  }

  /* ---------- reading the file from MATLAB or Excel ---------- */
  let lib = null;
  function xlsx() {
    if (root.XLSX) return Promise.resolve(root.XLSX);
    return lib = lib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = () => ok(root.XLSX); s.onerror = () => { lib = null; no(new Error('The Excel reader could not load. Save the file as CSV and upload that.')); }; document.head.appendChild(s); });
  }
  const parseCSV = t => t.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/).filter(l => l.trim() !== '').map(l => l.split(/[,;\t]/).map(c => c.trim().replace(/^"(.*)"$/, '$1')));
  const num = v => (v === '' || v === null || v === undefined) ? NaN : Number(v);
  const isWord = v => isNaN(num(v)) && !/^[-+]?(nan|inf|infinity)$/i.test(String(v).trim());
  function convert(rows, { T, p, id, type }) {
    const again = `Run the MATLAB line again and upload ${T.id}_pred_${id}.csv.`;
    rows = rows.map(r => r.map(v => (v === null || v === undefined ? '' : v))).filter(r => r.some(v => v !== ''));
    if (!rows.length) throw new Error('The file is empty. ' + again);
    if (T.ml.mode === 'grid') {
      const n = names(T).reduce((a, k) => a * T.ml.axes[k].length, 1);
      if (isWord(rows[0][rows[0].length - 1])) rows = rows.slice(1);
      if (rows.length !== n) throw new Error(`The file has ${rows.length} predictions, but the points file has ${n} rows. ${again}`);
      const w = Math.max(...rows.map(r => r.length)), indexed = w === 2 && rows.every((r, i) => num(r[0]) === i + 1 || num(r[0]) === i);
      if (w !== 1 && !indexed && w !== names(T).length + 1) throw new Error(`The file should have one column of predictions, but it has ${w}. ${again}`);
      const v = rows.map(r => num(r[w - 1])), bad = v.findIndex(x => !isFinite(x));
      if (bad >= 0) throw new Error(`Row ${bad + 1} is not a number. ${again}`);
      return toJSON(T, p, id, v, type, 'predictions-file');
    }
    const set = T.ml.predictSet(p, id), known = new Set(set.ids.map(String)), h = rows[0].map(v => String(v).toLowerCase());
    let ci = h.indexOf('id'), cy = h.indexOf('yhat');
    if (ci >= 0 || cy >= 0) rows = rows.slice(1); else { ci = rows[0].findIndex(v => known.has(String(v))); cy = rows[0].length - 1; }
    if (ci < 0 || cy < 0 || ci === cy) throw new Error('The file needs the two columns id and yhat. ' + again);
    const map = new Map(rows.map(r => [String(r[ci]), r[cy]]));
    const lost = set.ids.filter(k => !map.has(String(k)));
    if (lost.length || rows.length !== set.ids.length) throw new Error(`The rows do not match your points file (${rows.length} rows, ${set.ids.length} expected${lost.length ? ', for example ' + lost[0] + ' is missing' : ''}). ${again}`);
    const cls = T.ml.response.classes && T.ml.response.classes.map(String);
    const values = set.ids.map(k => { const v = map.get(String(k)); if (T.ml.task === 'classification') { if (cls && !cls.includes(String(v))) throw new Error(`"${v}" is not one of the classes (${cls.join(', ')}). ${again}`); return String(v); } if (!isFinite(num(v))) throw new Error(`The prediction of ${k} is not a number. ${again}`); return num(v); });
    return toJSON(T, p, id, values, type, 'predictions-file');
  }
  async function read(file, o) {
    if (!file.name.includes(String(o.id))) throw new Error(`The file name must contain your student ID, like ${o.T.id}_pred_${o.id}.csv, so that nobody uploads the file of another student.`);
    let rows;
    if (/\.xlsx$/i.test(file.name)) { const X = await xlsx(), wb = X.read(await file.arrayBuffer(), { type: 'array' }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, blankrows: false }); }
    else if (/\.csv$/i.test(file.name)) rows = parseCSV(await file.text());
    else throw new Error('Upload the .csv, .xlsx or .json file from MATLAB.');
    return convert(rows, o);
  }

  /* ---------- a sample model, trained here, that stands in for MATLAB while testing ---------- */
  function sampleValues(T, p, id, N, type) {
    const M = root.ML, k = T.ml.predictors.length, rows = T.ml.dataset(p, id, N || 3000), X = rows.map(r => r.slice(0, k)), y = rows.map(r => r[k]), Q = T.ml.mode === 'grid' ? gridPoints(T) : T.ml.predictSet(p, id).X;
    if (T.ml.task !== 'classification') { const m = M.fit(type || 'forest', X, y, { seed: String(id) }); return Q.map(x => m(x)); }
    const cls = [...new Set(y.map(String))], ms = cls.map(c => M.fit(type || 'forest', X, y.map(v => (String(v) === c ? 1 : 0)), { seed: id + c }));
    return Q.map(x => { const s = ms.map(m => m(x)); return cls[s.indexOf(Math.max(...s))]; });
  }
  const sampleJSON = (T, p, id, N, type) => toJSON(T, p, id, sampleValues(T, p, id, Math.min(N || 3000, T.ml.task === 'classification' ? 1200 : 3000), type), 'Sample model (random forest, for testing)', 'sample');
  root.Predictions = { points, convert, read, xlsx, parseCSV };
  root.Proxy2 = { sampleJSON, sampleValues };
})(typeof window !== 'undefined' ? window : globalThis);
