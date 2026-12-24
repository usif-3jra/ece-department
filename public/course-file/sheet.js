/* Course File Evaluation — the grade sheet: what goes into the Excel file and how a filled one is read back.
   Also reads the department's older ABET workbook (.xlsm), so past courses can be brought in. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./calc.js'), require('./office.js'));
  else root.Sheet = make(root.Calc, root.Office);
})(typeof self !== 'undefined' ? self : this, function (C, O) {
  'use strict';
  const SPARE = 10, L = O.colName;
  const heading = q => q.a.items.length > 1 ? q.a.name + ' ' + q.item.name : q.a.name;

  // ── The sheet to fill ──────────────────────────────────────────────────
  function build(course) {
    const d = course.data, qs = C.items(d), first = 3, extra = first + qs.length, final = extra + 1, grade = extra + 2;
    const people = d.students.filter(s => s.sid || s.name.trim()), n = Math.max(people.length + SPARE, 30), top = 6;
    const rows = [
      [{ v: (course.code + ' ' + course.name).trim() + ', ' + course.semester + ' ' + course.year, s: 'title' }],
      [{ v: 'Fill the white cells. Leave a cell empty if there is no grade yet. Keep the ID column and the headings as they are, then upload this file on the Grades page.', s: 'hint' }],
      [null, null, null], [{ v: 'No.', s: 'head' }, { v: 'Student ID', s: 'headl' }, { v: 'Student name', s: 'headl' }], [{ v: '', s: 'maxl' }, { v: 'Out of', s: 'maxl' }, { v: '', s: 'maxl' }],
    ];
    const merges = []; let c = first;
    d.assess.forEach(a => {
      a.items.forEach((i, k) => { rows[2][c + k] = { v: k ? '' : a.name + ' (' + a.weight + '%)', s: 'group' }; });
      if (a.items.length > 1) merges.push(L(c) + '3:' + L(c + a.items.length - 1) + '3'); c += a.items.length;
    });
    qs.forEach((q, k) => { rows[3][first + k] = { v: heading(q), s: 'head' }; rows[4][first + k] = { v: q.max, s: 'max' }; });
    rows[2][extra] = rows[2][final] = rows[2][grade] = null;
    rows[3].push({ v: 'Extra points', s: 'head' }, { v: 'Final mark', s: 'head' }, { v: 'Letter', s: 'head' }); rows[4].push({ v: '', s: 'max' }, { v: 100, s: 'max' }, { v: '', s: 'max' });
    // An assessment starts to count when somebody has a grade in it, exactly as on the page
    const range = (a, b, r1, r2) => `${L(a)}${r1}:${L(b)}${r2}`, last = top + n - 1, parts = []; c = first;
    d.assess.forEach(a => { parts.push({ a: c, b: c + a.items.length - 1, w: a.weight }); c += a.items.length; });
    const live = p => `(COUNT(${L(p.a)}$${top}:${L(p.b)}$${last})>0)`;
    const fn = d.rounding === 'near' ? 'ROUND' : 'ROUNDUP', digits = d.rounding === 'none' ? 1 : 0;
    const res = C.results(d), by = new Map(res.students.map(r => [r.s.id, r]));
    for (let i = 0; i < n; i++) {
      const s = people[i], r = top + i, m = s ? d.marks[s.id] || {} : {}, out = s && by.get(s.id);
      const earned = parts.map(p => `${live(p)}*SUM(${range(p.a, p.b, r, r)})/MAX(1,SUM(${L(p.a)}$5:${L(p.b)}$5))*${p.w}`).join('+'), weight = parts.map(p => `${live(p)}*${p.w}`).join('+');
      const inside = `ROUND((${earned})/(${weight})*100,6)`;
      rows.push([{ v: i + 1, s: 'no' }, { v: s ? s.sid : '', s: 'id' }, { v: s ? s.name : '', s: 'text' }, ...qs.map(q => ({ v: C.isNum(m[q.id]) ? m[q.id] : '', s: 'grade' })), { v: s && s.extra ? s.extra : '', s: 'grade' },
        qs.length ? { f: `IF(SUM(${range(first, extra - 1, r, r)})=0,"",MIN(100,${fn === 'ROUND' ? `ROUND(${inside},${digits})` : digits ? `ROUND(${inside},1)` : `ROUNDUP(${inside},0)`}+N(${L(extra)}${r})))`, s: 'calc', t: !out || out.final === null, v: out && out.final !== null ? out.final : '' } : { v: '', s: 'calc' },
        qs.length ? { f: `IF(${L(final)}${r}="","",` + C.SCALE.slice(0, -1).map((x, k) => `IF(${L(final)}${r}>=${d.scale[k]},"${x[0]}",`).join('') + '"F"' + ')'.repeat(C.SCALE.length), s: 'calc', t: 1, v: out ? out.letter : '' } : { v: '', s: 'calc' }]);
    }
    const fits = q => Math.max(9, Math.min(16, Math.ceil(heading(q).length * 0.75) + 2));
    return { name: 'Grades', cols: [6, 15, 34, ...qs.map(fits), 9, 10, 9], rows, heights: [26, 18, 22, 34, 20], merges, freeze: [3, 5],
      rules: qs.map((q, k) => ({ at: range(first + k, first + k, top, last), max: q.max, say: heading(q) + ' is out of ' + q.max + '.' })) };
  }
  // The same sheet as text, for pasting into an empty Google Sheet at cell A1
  function asText(course) {
    const s = build(course); return s.rows.map(r => Array.from(r, c => !c ? '' : c.f ? '=' + c.f : String(c.v === undefined ? '' : c.v).replace(/[\t\n"]/g, ' ')).join('\t')).join('\n');
  }

  // ── Reading a filled sheet ─────────────────────────────────────────────
  const key = s => String(s === undefined || s === null ? '' : s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const west = s => String(s).replace(/[\u0660-\u0669]/g, c => c.charCodeAt(0) - 0x660).replace(/[\u06f0-\u06f9]/g, c => c.charCodeAt(0) - 0x6f0);
  const idOf = v => { const t = west(typeof v === 'number' ? String(Math.round(v)) : v === undefined || v === null ? '' : v).trim(); return t.replace(/\.0+$/, ''); };
  const nameKey = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function grade(v) {
    if (typeof v === 'number') return { n: v }; const t = west(v === undefined || v === null || v === false || v === true ? '' : v).trim(); if (!t) return { none: 1 };
    const m = /^(\d+)(?:[.,](\d+))?$/.exec(t); return m ? { n: +(m[1] + '.' + (m[2] || 0)) } : { bad: t };
  }
  const ID = /^(studentid|studentnumber|studentno|idnumber|id|universityid|رقمالطالب|الرقمالجامعي)$/, NAME = /^(studentname|fullname|name|students?|studentfullname|اسمالطالب|الاسم)$/;

  function find(rows) {
    for (let r = 0; r < Math.min(rows.length, 40); r++) {
      const k = (rows[r] || []).map(key), id = k.findIndex(v => ID.test(v)), name = k.findIndex(v => NAME.test(v));
      if (id >= 0 || name >= 0) return { r, id, name };
    }
    // No headings: a column of long numbers is the ID, the column with the longest words is the name
    const width = Math.max(0, ...rows.slice(0, 60).map(r => r.length)), score = [...Array(width).keys()].map(c => {
      const v = rows.slice(0, 60).map(r => r[c]).filter(q => q !== undefined && q !== ''); const ids = v.filter(q => /^\d{6,12}$/.test(idOf(q))).length, words = v.filter(q => /\p{L}{2,}/u.test(String(q))).length;
      return { c, id: v.length ? ids / v.length : 0, words: v.length ? words / v.length * Math.min(30, C.sum(v.map(q => String(q).length)) / v.length) : 0 };
    });
    const id = score.filter(s => s.id > 0.6)[0], name = score.filter(s => s.words > 3 && (!id || s.c !== id.c)).sort((a, b) => b.words - a.words)[0];
    return id || name ? { r: -1, id: id ? id.c : -1, name: name ? name.c : -1 } : null;
  }

  // Compares a table with the course. Nothing is changed until apply() is called.
  function read(rows, d, gradesWanted) {
    const h = find(rows); if (!h) return { error: 'No student ID or student name column was found in this file.' };
    const qs = C.items(d), head = h.r >= 0 ? rows[h.r] : [], cols = [], unknown = []; let extra = -1;
    const names = new Map(); qs.forEach(q => { names.set(key(heading(q)), q); if (q.a.items.length === 1) names.set(key(q.a.name), q); });
    const skip = /^(no|nb|number|finalmark|letter|grade|total|email|mail|)$/;
    head.forEach((v, c) => { const k = key(v); if (c === h.id || c === h.name || skip.test(k)) return; if (/^(extrapoints|extra|bonus|raise)$/.test(k)) { extra = c; return; } const q = names.get(k); if (q && !cols.some(x => x.q === q)) cols.push({ c, q }); else unknown.push(String(v).trim()); });
    const byId = new Map(d.students.filter(s => s.sid).map(s => [s.sid, s])), byName = new Map(d.students.filter(s => s.name.trim()).map(s => [nameKey(s.name), s]));
    const out = { students: [], cols, unknown, added: 0, matched: 0, grades: 0, changed: 0, over: [], bad: [], maxDiff: [], twice: [], missing: qs.filter(q => !cols.some(x => x.q === q)).map(heading) }, seen = new Set();
    rows.slice(h.r + 1).forEach((r, i) => {
      if (!r) return; const sid = h.id >= 0 ? idOf(r[h.id]) : '', name = h.name >= 0 ? String(r[h.name] === undefined ? '' : r[h.name]).replace(/\s+/g, ' ').trim() : '';
      if (/^outof$/.test(key(sid)) || /^outof$/.test(key(name))) { cols.forEach(x => { const g = grade(r[x.c]); if (g.n !== undefined && g.n !== x.q.max) out.maxDiff.push({ q: heading(x.q), sheet: g.n, here: x.q.max }); }); return; }
      if (!sid && !name || /^(average|mean|total|max|min)$/.test(key(name || sid))) return;
      const mark = sid || nameKey(name); if (seen.has(mark)) { out.twice.push(name || sid); return; } seen.add(mark);
      const s = sid && byId.get(sid) || (!sid || !byName.get(nameKey(name)) || !byName.get(nameKey(name)).sid ? byName.get(nameKey(name)) : null) || null, row = { s, sid, name, marks: {}, extra: null };
      if (s) out.matched++; else out.added++;
      if (gradesWanted !== false) {
        cols.forEach(x => { const g = grade(r[x.c]); if (g.none) return; if (g.bad !== undefined || g.n < 0) { out.bad.push({ who: name || sid, q: heading(x.q), v: g.bad === undefined ? g.n : g.bad }); return; }
          row.marks[x.q.id] = C.tidy(g.n, 3); out.grades++; if (g.n > x.q.max) out.over.push({ who: name || sid, q: heading(x.q), v: g.n, max: x.q.max });
          const old = s && d.marks[s.id] ? d.marks[s.id][x.q.id] : undefined; if (old !== undefined && old !== row.marks[x.q.id]) out.changed++; });
        if (extra >= 0) { const v = r[extra], t = typeof v === 'number' ? v : /^-?\d+([.,]\d+)?$/.test(String(v || '').trim()) ? +String(v).trim().replace(',', '.') : null; if (t !== null) row.extra = Math.max(-100, Math.min(100, t)); }
      }
      out.students.push(row);
    });
    if (!out.students.length) return { error: 'This file has the right headings, but no students under them.' };
    const room = C.LIMITS.students - d.students.length; if (out.added > room) return { error: 'This would make more than ' + C.LIMITS.students + ' students in one course.' };
    return out;
  }
  function apply(res, d) {
    d.students = d.students.filter(s => s.sid || s.name.trim());
    res.students.forEach(r => {
      let s = r.s && d.students.find(q => q.id === r.s.id);
      if (!s) { s = { id: C.uid('s'), sid: r.sid.slice(0, 20), name: r.name.slice(0, 120), extra: 0 }; d.students.push(s); }
      else { if (r.name) s.name = r.name.slice(0, 120); if (r.sid && !s.sid) s.sid = r.sid.slice(0, 20); }
      if (Object.keys(r.marks).length) d.marks[s.id] = Object.assign(d.marks[s.id] || {}, r.marks);
      if (r.extra !== null) s.extra = r.extra;
    });
  }
  // The sheet with the most students wins, so extra tabs do no harm
  function best(book, d, gradesWanted) {
    const all = book.map(s => read(s.rows, d, gradesWanted)), good = all.filter(r => !r.error).sort((a, b) => b.cols.length - a.cols.length || b.students.length - a.students.length);
    return good[0] || all[0] || { error: 'This file is empty.' };
  }

  // ── The older ABET workbook ────────────────────────────────────────────
  const isLegacy = book => ['Class List', 'Grades', 'CLO_Results'].every(n => book.some(s => s.name === n));
  function legacy(book) {
    const at = n => (book.find(s => s.name === n) || { rows: [] }).rows, cl = at('Class List'), g = at('Grades'), clo = at('CLO_Results'), plo = at('PLO_Results'), so = at('SO_Results');
    const cell = (s, ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref), v = (s[m[2] - 1] || [])[O.colNo(m[1])]; return v === undefined ? '' : v; }, str = v => String(v).replace(/\s+/g, ' ').trim();
    const d = C.blank(), people = [];
    for (let r = 4; r <= 160; r++) { const sid = idOf(cell(cl, 'B' + r)), name = str(cell(cl, 'C' + r)); if (!sid && !name) continue; const s = { id: 's' + r, sid, name, extra: Number(cell(g, 'AY' + (r + 2))) || 0 }; people.push({ s, row: r + 2 }); d.students.push(s); }
    // [first column in Grades, how many, first column in the CLO and SO sheets, kind]
    const blocks = [['D', 10, 'C', 'exam'], ['O', 10, 'M', 'exam'], ['Z', 5, 'W', 'lab'], ['AF', 5, 'AB', 'assignment'], ['AN', 10, 'AG', 'final']], where = {};
    blocks.forEach(b => {
      const c0 = O.colNo(b[0]), a = { id: 'a' + b[0], kind: b[3], name: str(cell(g, b[0] + '3')) || C.kindOf(b[3]).one, weight: 0, lock: false, set: true, items: [] };
      for (let k = 0; k < b[1]; k++) {
        const col = O.colName(c0 + k), max = Number(cell(g, col + '5')); if (!(max > 0)) continue;
        const q = { id: 'q' + col, name: str(cell(g, col + '4')) || 'Q' + (k + 1), max }; a.items.push(q); where[O.colName(O.colNo(b[2]) + k)] = q.id;
        people.forEach(p => { const v = cell(g, col + p.row); if (typeof v === 'number') (d.marks[p.s.id] = d.marks[p.s.id] || {})[q.id] = v; });
      }
      if (a.items.length) { a.weight = C.maxOf(a); d.assess.push(a); }
    });
    if (C.sum(d.assess.map(a => a.weight)) !== 100) C.settle(d.assess, -1);
    const linkRow = (sheet, r, goal) => { Object.keys(where).forEach(col => { if (cell(sheet, col + r) === 1) (d.links[where[col]] = d.links[where[col]] || []).push(goal); }); }, picked = new Set();
    for (let k = 0; k < 10; k++) {
      const t = str(cell(cl, 'E' + (14 + 2 * k))).replace(/^CLO\s*\d+\s*[-:.]?\s*/i, ''); if (!t) continue;
      const outs = [1, 2, 3, 4, 5, 6, 7].filter(n => cell(plo, O.colName(5 + n) + (5 + k)) === 1); outs.forEach(n => picked.add(n));
      d.clos.push({ id: 'c' + k, text: t, outcomes: outs }); linkRow(clo, 6 + k, 'c' + k);
    }
    for (let r = 5; r <= 16; r++) {
      const m = /^\s*([1-7])\s*[a-z]\s*$/i.exec(cell(so, 'A' + r)), t = str(cell(so, 'B' + r)); if (!m || !t || !Object.keys(where).some(col => cell(so, col + r) === 1)) continue;
      picked.add(+m[1]); d.indicators.push({ id: 'k' + r, outcome: +m[1], text: t }); linkRow(so, r, 'k' + r);
    }
    d.outcomes = [...picked].sort();
    const y = /(20\d\d)\D+(20\d\d|\d\d)/.exec(str(cell(cl, 'G4')));
    return { code: str(cell(cl, 'E4')), name: '', semester: /fall/i.test(cell(cl, 'F4')) ? 'Fall' : 'Spring', year: y ? y[1] + '-' + (+y[1] + 1) : '', data: C.clean(d) };
  }
  return { build, asText, read, best, apply, find, isLegacy, legacy, heading };
});
