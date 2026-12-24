/* Course File Evaluation — the rules and the arithmetic.
   Used by the page and by api/index.js, so the saved numbers and the shown numbers can never differ.
   Same method as the department's ABET workbook (11a-Instructor Course Assessment.xlsm):
     question result  = share of students who earned at least 70% of its marks
     CLO result       = average of the questions linked to it
     student outcome  = average of the CLOs linked to it                                        */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Calc = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ABET Engineering Accreditation Commission, student outcomes 1 to 7
  const ABET = [
    { n: 1, short: 'Solve engineering problems', text: 'An ability to identify, formulate, and solve complex engineering problems by applying principles of engineering, science, and mathematics.' },
    { n: 2, short: 'Engineering design', text: 'An ability to apply engineering design to produce solutions that meet specified needs with consideration of public health, safety, and welfare, as well as global, cultural, social, environmental, and economic factors.' },
    { n: 3, short: 'Communication', text: 'An ability to communicate effectively with a range of audiences.' },
    { n: 4, short: 'Ethics and responsibility', text: 'An ability to recognize ethical and professional responsibilities in engineering situations and make informed judgments, which must consider the impact of engineering solutions in global, economic, environmental, and societal contexts.' },
    { n: 5, short: 'Teamwork', text: 'An ability to function effectively on a team whose members together provide leadership, create a collaborative and inclusive environment, establish goals, plan tasks, and meet objectives.' },
    { n: 6, short: 'Experiments and data', text: 'An ability to develop and conduct appropriate experimentation, analyze and interpret data, and use engineering judgment to draw conclusions.' },
    { n: 7, short: 'Learning on their own', text: 'An ability to acquire and apply new knowledge as needed, using appropriate learning strategies.' },
  ];

  // The kinds of assessment, in the order they are listed. `share` is only the starting weight.
  const KINDS = [
    { id: 'exam',       one: 'Exam',       many: 'Exams',       share: 20, max: 100 },
    { id: 'quiz',       one: 'Quiz',       many: 'Quizzes',     share: 5,  max: 10 },
    { id: 'assignment', one: 'Assignment', many: 'Assignments', share: 5,  max: 10 },
    { id: 'lab',        one: 'Report',     many: 'Lab reports', share: 5,  max: 10 },
    { id: 'project',    one: 'Project',    many: 'Projects',    share: 15, max: 100 },
    { id: 'final',      one: 'Final exam', many: 'Final exam',  share: 40, max: 100, single: true },
  ];

  // Lowest mark of each letter, as in the workbook
  const SCALE = [['A+', 94], ['A', 90], ['A-', 86], ['B+', 83], ['B', 80], ['B-', 76], ['C+', 73], ['C', 70], ['C-', 65], ['D', 60], ['D-', 54], ['F', 0]];
  const RANGES = [[0, 49], [50, 59], [60, 69], [70, 79], [80, 89], [90, 100]];
  const SEMESTERS = ['Fall', 'Spring'];
  const LIMITS = { students: 400, assess: 40, items: 30, clos: 20, indicators: 20 };

  const uid = p => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);
  const kindOf = id => KINDS.find(k => k.id === id) || KINDS[0];
  const sum = a => a.reduce((s, v) => s + v, 0);
  const isNum = v => typeof v === 'number' && isFinite(v);
  const tidy = (v, d) => { const p = Math.pow(10, d === undefined ? 2 : d); return Math.round((v + Number.EPSILON) * p) / p; };

  function blank() {
    return {
      students: [], assess: [], marks: {}, outcomes: [], clos: [], indicators: [], links: {},
      scale: SCALE.map(r => r[1]), rounding: 'up',
      notes: { evidence: '', strengths: '', deficient: '', insights: '', actions: '', date: '' },
    };
  }

  // ── Cleaning: whatever arrives (old save, copied course, API call) leaves here well formed ──
  const okId = s => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(s);
  const text = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
  const num = (v, lo, hi, dflt) => { const n = Number(v); return v !== '' && v !== null && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
  const list = (v, n) => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object').slice(0, n);

  function clean(raw) {
    const d = raw && typeof raw === 'object' ? raw : {}, out = blank(), seen = new Set();
    const id = (v, p) => { let k = okId(v) && !seen.has(v) ? v : uid(p); seen.add(k); return k; };
    out.students = list(d.students, LIMITS.students).map(s => ({ id: id(s.id, 's'), sid: text(s.sid, 20).trim(), name: text(s.name, 120), extra: num(s.extra, -100, 100, 0) }));
    out.assess = list(d.assess, LIMITS.assess).map(a => {
      const items = list(a.items, LIMITS.items).map(i => ({ id: id(i.id, 'q'), name: text(i.name, 30), max: num(i.max, 0, 1000, 10) }));
      return { id: id(a.id, 'a'), kind: kindOf(a.kind).id, name: text(a.name, 60), weight: num(a.weight, 0, 100, 0), lock: !!a.lock, set: !!a.set,
        items: items.length ? items : [{ id: id('', 'q'), name: '', max: kindOf(a.kind).max }] };
    });
    const itemIds = new Set(out.assess.flatMap(a => a.items.map(i => i.id)));
    const m = d.marks && typeof d.marks === 'object' ? d.marks : {};
    out.students.forEach(s => {
      const from = m[s.id]; if (!from || typeof from !== 'object') return;
      const row = {};
      itemIds.forEach(q => { const v = from[q]; if (isNum(v) && v >= 0 && v <= 10000) row[q] = tidy(v, 3); });
      if (Object.keys(row).length) out.marks[s.id] = row;
    });
    const outs = v => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => n >= 1 && n <= 7 && n % 1 === 0))].sort();
    out.outcomes = outs(d.outcomes);
    out.clos = list(d.clos, LIMITS.clos).map(c => ({ id: id(c.id, 'c'), text: text(c.text, 400), outcomes: outs(c.outcomes).filter(n => out.outcomes.includes(n)) }));
    out.indicators = list(d.indicators, LIMITS.indicators).map(c => ({ id: id(c.id, 'k'), outcome: num(c.outcome, 1, 7, 1), text: text(c.text, 400) })).filter(c => out.outcomes.includes(c.outcome));
    const goals = new Set([...out.clos, ...out.indicators].map(c => c.id));
    const l = d.links && typeof d.links === 'object' ? d.links : {};
    itemIds.forEach(q => { const g = (Array.isArray(l[q]) ? l[q] : []).filter((x, i, a) => goals.has(x) && a.indexOf(x) === i); if (g.length) out.links[q] = g; });
    if (Array.isArray(d.scale) && d.scale.length === SCALE.length) {
      const s = d.scale.map((v, i) => num(v, 0, 100, SCALE[i][1])); s[s.length - 1] = 0;
      if (s.every((v, i) => !i || v < s[i - 1])) out.scale = s;
    }
    out.rounding = ['up', 'near', 'none'].includes(d.rounding) ? d.rounding : 'up';
    const n = d.notes && typeof d.notes === 'object' ? d.notes : {};
    Object.keys(out.notes).forEach(k => { out.notes[k] = text(n[k], k === 'date' ? 10 : 8000); });
    return out;
  }

  // ── Weights: always 100% ───────────────────────────────────────────────
  // Shares `total` half-percents between the entries at `idx`, in proportion to what they have now.
  function spread(w, idx, total, base) {
    if (!idx.length) return;
    const unit = total % 2 === 0 ? 2 : 1, from = idx.map(i => (base ? base[i] : w[i])), all = sum(from);
    const want = from.map(v => (all > 0 ? v / all : 1 / idx.length) * total / unit), got = want.map(Math.floor);
    let left = Math.round(total / unit) - sum(got);
    want.map((v, k) => [v - got[k], k]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, left).forEach(r => { got[r[1]]++; });
    idx.forEach((i, k) => { w[i] = got[k] * unit; });
  }
  const FULL = 200; // 100% in half-percents

  // The people-friendly rule: the one being changed wins, locked ones never move, the ones nobody has set
  // yet give or take first, and only then the ones set earlier.
  function settle(assess, i, value) {
    const w = assess.map(a => Math.round((a.weight || 0) * 2)), all = assess.map((_, k) => k);
    let locked = all.filter(k => k !== i && assess[k].lock), free = all.filter(k => k !== i && !assess[k].lock);
    const held = sum(locked.map(k => w[k]));
    let note = '';
    if (i >= 0) {
      const ask = Math.round((Number(value) || 0) * 2);
      if (!free.length) { w[i] = FULL - held; if (w[i] !== ask) note = 'alone'; }
      else { w[i] = Math.min(FULL - held, Math.max(0, ask)); if (w[i] !== ask) note = 'full'; }
    } else if (!free.length && held !== FULL) { locked.forEach(k => { assess[k].lock = false; }); free = locked; locked = []; note = 'unlocked'; }
    const need = FULL - (i >= 0 ? w[i] : 0) - (locked.length ? held : 0);
    const fresh = free.filter(k => !assess[k].set), used = free.filter(k => assess[k].set), usedNow = sum(used.map(k => w[k]));
    if (free.length) {
      // …unless that would squeeze them to nothing: then everyone unlocked shares the change
      if (fresh.length && need - usedNow >= 2 * fresh.length) spread(w, fresh, need - usedNow); else spread(w, free, need);
    }
    w.forEach((v, k) => { assess[k].weight = v / 2; });
    return note;
  }
  // Before anyone has touched a weight, start from the usual share of each kind
  function startWeights(assess) {
    const w = assess.map(() => 0);
    spread(w, w.map((_, i) => i), FULL, assess.map(a => kindOf(a.kind).share));
    w.forEach((v, i) => { assess[i].weight = v / 2; });
  }
  function rebalance(assess, added) {
    if (!assess.length) return '';
    if (!assess.some(a => a.set || a.lock)) { startWeights(assess); return ''; }
    return added === undefined || added < 0 ? settle(assess, -1) : settle(assess, added, kindOf(assess[added].kind).share);
  }

  function setCount(d, kind, count) {
    const k = kindOf(kind), have = d.assess.filter(a => a.kind === kind);
    if (count > have.length) {
      for (let n = have.length; n < count; n++) {
        const names = new Set(d.assess.map(a => a.name.toLowerCase()));
        let c = n + 1, name = k.single ? k.one : k.one + ' ' + c;
        while (names.has(name.toLowerCase())) name = k.one + ' ' + (++c);
        const a = { id: uid('a'), kind, name, weight: 0, lock: false, set: false, items: [{ id: uid('q'), name: '', max: k.max }] };
        const rank = KINDS.findIndex(x => x.id === kind);
        let at = d.assess.length;
        while (at > 0 && KINDS.findIndex(x => x.id === d.assess[at - 1].kind) > rank) at--;
        d.assess.splice(at, 0, a);
        rebalance(d.assess, at);
      }
    } else have.slice(count).forEach(a => removeAssess(d, a.id));
  }
  function removeAssess(d, id) {
    const a = d.assess.find(x => x.id === id); if (!a) return;
    d.assess = d.assess.filter(x => x !== a);
    a.items.forEach(i => dropItem(d, i.id));
    rebalance(d.assess);
  }
  function dropItem(d, q) { delete d.links[q]; Object.keys(d.marks).forEach(s => { delete d.marks[s][q]; }); }
  // Splitting an assessment into questions. The first question keeps the grades already typed.
  function setQuestions(d, a, count) {
    count = Math.max(1, Math.min(LIMITS.items, count));
    const was = a.items.length;
    if (count > was) {
      const total = sum(a.items.map(i => i.max)), m = a.items.map(i => i.max);
      // Equal questions with no grades yet are shared out again, so the full mark stays the same
      const equal = was === 1 || Math.max(...m.slice(0, -1)) === Math.min(...m.slice(0, -1)) && Math.abs(m[was - 1] - m[0]) < was && !a.items.some(i => Object.values(d.marks).some(x => isNum(x[i.id])));
      for (let n = was; n < count; n++) a.items.push({ id: uid('q'), name: '', max: 0 });
      if (equal) { // share the marks equally, the last one takes the remainder
        const each = Math.max(1, Math.floor(total / count));
        a.items.forEach((i, n) => { i.max = n < count - 1 ? each : Math.max(1, tidy(total - each * (count - 1))); });
      } else a.items.slice(was).forEach(i => { i.max = a.items[was - 1].max; });
    } else a.items.splice(count).forEach(i => dropItem(d, i.id));
    if (a.items.length === 1) a.items[0].name = '';
    else a.items.forEach((i, n) => { if (!i.name) i.name = 'Q' + (n + 1); });
  }
  const maxOf = a => tidy(sum(a.items.map(i => i.max)), 3);
  const items = d => d.assess.flatMap(a => a.items.map(i => ({ id: i.id, max: i.max, a, item: i, label: a.items.length > 1 ? a.name + ' ' + i.name : a.name })));

  // ── Results ────────────────────────────────────────────────────────────
  const letter = (mark, scale) => { const s = scale || SCALE.map(r => r[1]); for (let i = 0; i < s.length; i++) if (mark >= s[i]) return SCALE[i][0]; return 'F'; };
  const LEVELS = [60, 70, 85];
  // The level follows the whole-number percentage that is printed next to it
  const level = pct => { const p = Math.round(pct); return p >= 85 ? 4 : p >= 70 ? 3 : p >= 60 ? 2 : 1; };

  function stats(v) {
    const n = v.length; if (!n) return { n: 0, mean: null, sd: null, min: null, max: null, median: null };
    const s = [...v].sort((a, b) => a - b), mean = sum(v) / n;
    return { n, mean, sd: n > 1 ? Math.sqrt(sum(v.map(x => (x - mean) * (x - mean))) / (n - 1)) : 0, min: s[0], max: s[n - 1],
      median: n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 };
  }

  function results(d) {
    const qs = items(d), real = d.students.filter(s => s.sid || s.name.trim());
    const has = q => real.some(s => d.marks[s.id] && isNum(d.marks[s.id][q]));
    const live = new Set(qs.filter(q => q.max > 0 && has(q.id)).map(q => q.id));
    // Weight already graded: an assessment counts as soon as one student has a grade in it
    const graded = d.assess.filter(a => a.items.some(i => live.has(i.id))), weight = sum(graded.map(a => a.weight));
    const round = v => d.rounding === 'none' ? tidy(v, 1) : d.rounding === 'near' ? Math.round(tidy(v, 6)) : Math.ceil(tidy(v, 6));

    const students = real.map(s => {
      const m = d.marks[s.id] || {}, per = {}; let earned = 0, any = false;
      d.assess.forEach(a => {
        const got = a.items.filter(i => isNum(m[i.id])), max = maxOf(a);
        if (got.length) any = true;
        const p = max > 0 ? sum(got.map(i => m[i.id])) / max * 100 : 0;
        per[a.id] = got.length ? p : null; earned += p * a.weight / 100;
      });
      const zero = !any || earned <= 0 || !weight;
      const final = zero ? null : Math.max(0, Math.min(100, round(earned / weight * 100) + (s.extra || 0)));
      return { s, per, earned, any, final, letter: final === null ? (any ? 'UW' : '') : letter(final, d.scale) };
    });
    const counted = students.filter(r => r.final !== null), n = counted.length, finals = counted.map(r => r.final);

    const qres = {};
    qs.forEach(q => {
      if (!live.has(q.id) || !n) { qres[q.id] = null; return; }
      qres[q.id] = 100 * counted.filter(r => { const v = (d.marks[r.s.id] || {})[q.id]; return isNum(v) && v >= 0.7 * q.max - 1e-9; }).length / n;
    });
    const goal = c => {
      const linked = qs.filter(q => (d.links[q.id] || []).includes(c.id)), done = linked.filter(q => qres[q.id] !== null);
      const pct = done.length ? sum(done.map(q => qres[q.id])) / done.length : null;
      return { goal: c, linked, pct, level: pct === null ? null : level(pct) };
    };
    const clos = d.clos.map(goal), indicators = d.indicators.map(goal);
    // 2a, 2b, 2c: lettered in the order they are written
    const seen = {}; indicators.forEach(r => { const o = r.goal.outcome; seen[o] = (seen[o] || 0) + 1; r.code = o + String.fromCharCode(96 + seen[o]); });
    const outcomes = d.outcomes.map(o => {
      const via = clos.filter(c => c.goal.outcomes.includes(o)), done = via.filter(c => c.pct !== null);
      const pct = done.length ? sum(done.map(c => c.pct)) / done.length : null;
      return { n: o, info: ABET[o - 1], clos: via, pct, level: pct === null ? null : level(pct) };
    });
    const parts = d.assess.map(a => ({ a, live: graded.includes(a), stats: stats(counted.map(r => r.per[a.id]).filter(v => v !== null)) }));
    const over = [];
    real.forEach(s => qs.forEach(q => { const v = (d.marks[s.id] || {})[q.id]; if (isNum(v) && v > q.max) over.push({ s, q, v }); }));
    const cells = real.length * qs.length, filled = sum(real.map(s => qs.filter(q => isNum((d.marks[s.id] || {})[q.id])).length));
    const fails = counted.filter(r => r.letter === 'F').length;
    return {
      students, n, weight: tidy(weight), complete: tidy(weight) >= 100, finals: stats(finals), parts, qres, clos, indicators, outcomes, over,
      passed: n - fails, passRate: n ? 100 * (n - fails) / n : null, uw: students.filter(r => r.letter === 'UW').length,
      filled, cells, share: cells ? filled / cells : 0,
      letters: SCALE.map(r => ({ name: r[0], count: counted.filter(x => x.letter === r[0]).length })),
      ranges: RANGES.map((r, i) => ({ name: r[0] === 0 ? 'Below 50' : r[0] + '–' + r[1], count: finals.filter(v => v >= r[0] && (i === RANGES.length - 1 || v < RANGES[i + 1][0])).length })),
    };
  }

  // The little that the list of courses shows, without sending every grade
  function summary(d) {
    const r = results(d);
    return { students: r.students.length, assess: d.assess.length, outcomes: d.outcomes, filled: Math.floor(r.share * 100), average: r.finals.mean === null ? null : tidy(r.finals.mean, 1), complete: r.complete && r.share >= 0.9 };
  }

  // Next year's course: same assessments, outcomes and links, no students and no grades
  function setupOnly(d) {
    const c = clean(d); c.students = []; c.marks = {}; c.notes = blank().notes; return c;
  }

  const YEAR = /^(20\d\d)-(20\d\d)$/;
  const okYear = y => { const m = YEAR.exec(y || ''); return !!m && +m[2] === +m[1] + 1; };
  // Same rule as the FYP side: September to January is Fall, February to August is Spring
  function today(now) {
    const t = now || new Date(), y = t.getFullYear(), m = t.getMonth() + 1;
    if (m >= 9) return { year: y + '-' + (y + 1), semester: 'Fall' };
    return { year: (y - 1) + '-' + y, semester: m === 1 ? 'Fall' : 'Spring' };
  }
  const shiftYear = (y, by) => { const a = +y.slice(0, 4) + by; return a + '-' + (a + 1); };

  return { ABET, KINDS, SCALE, RANGES, SEMESTERS, LIMITS, LEVELS, uid, kindOf, sum, isNum, tidy, text, blank, clean, settle, rebalance, setCount, removeAssess,
    setQuestions, dropItem, maxOf, items, letter, level, stats, results, summary, setupOnly, okYear, today, shiftYear };
});
