/* Course File Evaluation — the report.
   blocks() turns a course into a list of plain blocks (heading, text, table, picture). The page preview, the
   printed PDF and the Word file are all made from that one list, so they always say the same thing.
   Printed colours are BAU navy and gold whatever theme is on screen. */
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make(require('./calc.js'));
  else root.Report = make(root.Calc);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const INK = '#13233a', SOFT = '#56677e', LINE = '#d5dde8', BLUE = '#1a56a8', PALE = '#b9cfeb', NAVY = '#0a2342', HEAD = 'DBE7F6', HIT = 'F6DC97';
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const f1 = v => v === null || v === undefined ? '–' : (Math.round((v + 1e-9) * 10) / 10).toFixed(1).replace(/\.0$/, '');
  const pc = v => v === null || v === undefined ? '–' : Math.round(v) + '%';
  const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // ── Charts, drawn as SVG at 16 cm wide ─────────────────────────────────
  const open = (w, h, say) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(say)}" font-family="Calibri, Carlito, Arial, sans-serif" font-size="13" fill="${INK}"><rect width="${w}" height="${h}" fill="#fff"/>`;
  const T = (x, y, s, o) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}"${o || ''}>${esc(s)}</text>`;
  const wrap = (s, n) => { const out = ['']; String(s).split(/\s+/).forEach(w => { const l = out.length - 1; if ((out[l] + ' ' + w).trim().length > n && out[l]) out.push(w); else out[l] = (out[l] + ' ' + w).trim(); }); return out; };
  const nice = m => { const s = [1, 2, 5, 10, 20, 25, 50, 100].find(k => m / k <= 5) || 100; return { step: s, top: Math.max(s, Math.ceil(m / s) * s) }; };

  // o: { percent, target, targetName, unit }
  function columns(data, o) {
    const w = 640, l = 44, r = 16, t = 26, lines = data.map(d => wrap(d.name, Math.max(6, Math.floor((w - l - r) / data.length / 7)))), below = Math.max(...lines.map(a => a.length)) * 16 + 12, ph = o.high || 146, h = t + ph + below + (o.unit ? 18 : 0);
    const ax = o.percent ? { step: 20, top: 100 } : nice(Math.max(1, ...data.map(d => d.v || 0))), y = v => t + ph - v / ax.top * ph, band = (w - l - r) / data.length, bw = Math.min(o.wide ? 48 : 36, band * (o.wide ? 0.8 : 0.6));
    let s = open(w, h, o.say);
    for (let v = 0; v <= ax.top; v += ax.step) s += `<path d="M${l} ${y(v)}H${w - r}" stroke="${v ? LINE : '#8496ab'}" stroke-width="1"/>` + T(l - 8, y(v) + 4, v + (o.percent ? '%' : ''), ` text-anchor="end" fill="${SOFT}" font-size="12"`);
    data.forEach((d, i) => { const cx = l + band * (i + .5), top = y(d.v || 0), base = y(0), rad = Math.min(4, (base - top)); if (d.v) s += `<path d="M${cx - bw / 2} ${base}V${top + rad}q0-${rad} ${rad}-${rad}H${cx + bw / 2 - rad}q${rad} 0 ${rad} ${rad}V${base}Z" fill="${BLUE}"/>`; });
    if (o.target) s += `<path d="M${l} ${y(o.target)}H${w - r}" stroke="${SOFT}" stroke-width="1.5" stroke-dasharray="6 4"/>` + `<rect x="${w - r - 74}" y="${y(o.target) - 19}" width="74" height="15" fill="#fff" fill-opacity=".85"/>` + T(w - r, y(o.target) - 7, o.targetName, ` text-anchor="end" fill="${SOFT}" font-size="12"`);
    data.forEach((d, i) => { const cx = l + band * (i + .5), top = y(d.v || 0), label = d.v === null ? 'no grades' : o.percent ? Math.round(d.v) + '%' : String(d.v); if (o.percent || d.v)
      s += `<rect x="${cx - 18}" y="${top - 20}" width="36" height="16" fill="#fff" fill-opacity="${o.target && Math.abs(top - 12 - y(o.target)) < 12 ? .95 : 0}"/>` + T(cx, top - 7, label, ` text-anchor="middle" font-weight="700"`); lines[i].forEach((q, k) => { s += T(cx, t + ph + 18 + k * 16, q, ` text-anchor="middle" fill="${INK}"`); }); });
    if (o.unit) s += T(l + (w - l - r) / 2, h - 5, o.unit, ` text-anchor="middle" fill="${SOFT}" font-size="12"`);
    return { svg: s + '</svg>', w, h };
  }
  function bars(data, o) {
    const w = 640, l = 70, r = 46, t = 26, row = 30, h = t + data.length * row + 26, xx = v => l + v / 100 * (w - l - r); let s = open(w, h, o.say);
    for (let v = 0; v <= 100; v += 20) s += `<path d="M${xx(v)} ${t}V${h - 24}" stroke="${v ? LINE : '#8496ab'}" stroke-width="1"/>` + T(xx(v), h - 8, v + '%', ` text-anchor="middle" fill="${SOFT}" font-size="12"`);
    data.forEach((d, i) => { const y = t + i * row + 7, x2 = xx(d.v || 0), k = Math.min(4, x2 - l); s += T(l - 10, y + 12, d.name, ' text-anchor="end"'); if (d.v) s += `<path d="M${l} ${y}H${x2 - k}q${k} 0 ${k} ${k}V${y + 16 - k}q0 ${k}-${k} ${k}H${l}Z" fill="${BLUE}"/>`; });
    s += `<path d="M${xx(o.target)} ${t - 4}V${h - 24}" stroke="${SOFT}" stroke-width="1.5" stroke-dasharray="6 4"/>` + T(xx(o.target), t - 10, o.targetName, ` text-anchor="middle" fill="${SOFT}" font-size="12"`);
    data.forEach((d, i) => { const near = d.v > 20 && xx(o.target) - xx(d.v) < 44 && xx(o.target) - xx(d.v) > -2; /* the label would sit on the target line */  s += near ? T(xx(d.v) - 8, t + i * row + 19, Math.round(d.v) + '%', ' font-weight="700" text-anchor="end" fill="#fff"') : T(xx(d.v || 0) + 8, t + i * row + 19, d.v === null ? 'no grades yet' : Math.round(d.v) + '%', ' font-weight="700"'); });
    return { svg: s + '</svg>', w, h };
  }
  // Average, standard deviation, lowest, highest and median of each assessment, on one 0–100 scale
  function spread(data, o) {
    const w = 640, l = 150, r = 62, t = 58, row = Math.max(24, Math.min(34, 250 / data.length)), h = t + data.length * row + 28, xx = v => l + v / 100 * (w - l - r); let s = open(w, h, o.say), k = l;
    const key = (draw, name, wide) => { s += draw(k) + T(k + 30, 20, name, ` fill="${INK}" font-size="12"`); k += wide; };
    key(x => `<path d="M${x} 16H${x + 24}M${x} 11V21M${x + 24} 11V21" stroke="${NAVY}" stroke-width="1.5" fill="none"/>`, 'Lowest to highest', 138);
    key(x => `<rect x="${x}" y="9" width="24" height="14" rx="3" fill="${PALE}"/>`, 'Average ± SD', 116); key(x => `<circle cx="${x + 14}" cy="16" r="5" fill="${BLUE}"/>`, 'Average', 88); key(x => `<path d="M${x + 14} 7V25" stroke="${NAVY}" stroke-width="3"/>`, 'Median', 80);
    for (let v = 0; v <= 100; v += 20) s += `<path d="M${xx(v)} ${t - 10}V${h - 26}" stroke="${v ? LINE : '#8496ab'}" stroke-width="1"/>` + T(xx(v), h - 9, String(v), ` text-anchor="middle" fill="${SOFT}" font-size="12"`);
    s += T(w - 4, t - 14, 'Average', ` text-anchor="end" fill="${SOFT}" font-size="12"`);
    data.forEach((d, i) => { const y = t + i * row + 12, q = d.stats, a = Math.max(0, q.mean - q.sd), b = Math.min(100, q.mean + q.sd), nm = wrap(d.name, 22).slice(0, 2);
      nm.forEach((n, j) => { s += T(l - 12, y + 4 + (j - (nm.length - 1) / 2) * 14, n, ` text-anchor="end"${d.strong ? ' font-weight="700"' : ''}`); });
      s += `<rect x="${xx(a)}" y="${y - 9}" width="${Math.max(2, xx(b) - xx(a))}" height="18" rx="4" fill="${PALE}"/><path d="M${xx(q.min)} ${y}H${xx(q.max)}M${xx(q.min)} ${y - 5}V${y + 5}M${xx(q.max)} ${y - 5}V${y + 5}" stroke="${NAVY}" stroke-width="1.5" fill="none"/>`
        + `<path d="M${xx(q.median)} ${y - 11}V${y + 11}" stroke="#fff" stroke-width="6"/><path d="M${xx(q.median)} ${y - 10}V${y + 10}" stroke="${NAVY}" stroke-width="3"/><circle cx="${xx(q.mean)}" cy="${y}" r="7" fill="#fff"/><circle cx="${xx(q.mean)}" cy="${y}" r="5" fill="${BLUE}"/>` + T(w - 4, y + 5, f1(q.mean), ' text-anchor="end" font-weight="700"'); });
    return { svg: s + '</svg>', w, h };
  }

  // ── Words ──────────────────────────────────────────────────────────────
  function methods(linked, assess) {
    return assess.map(a => { const q = linked.filter(x => x.a === a); if (!q.length) return ''; return a.items.length === 1 || q.length === a.items.length ? a.name : `${a.name} (${q.map(x => x.item.name).join(', ')})`; }).filter(Boolean).join(', ');
  }
  // First drafts for the conclusion, taken from the results. The instructor edits them.
  function suggest(course, which) {
    const r = C.results(course.data), good = r.clos.filter(c => c.level >= 3 && c.goal.text), low = r.clos.filter(c => c.level && c.level < 3), bit = s => s.replace(/[.\s]+$/, ''), no = c => 'CLO ' + (r.clos.indexOf(c) + 1);
    if (which === 'strengths') return good.map(c => `${bit(c.goal.text)}: ${pc(c.pct)} of the students scored 70/100 or better.`).join('\n');
    if (which === 'deficient') return low.length ? low.map(c => `${no(c)}, ${bit(c.goal.text)}: ${pc(c.pct)}, level ${c.level}.`).join('\n') : r.clos.some(c => c.level) ? 'No deficiencies. Every course learning outcome reached level 3 or 4.' : '';
    if (which === 'insights') {
      const q = C.items(course.data).filter(x => r.qres[x.id] !== null).sort((a, b) => r.qres[a.id] - r.qres[b.id]).slice(0, 3); if (!q.length) return '';
      return `The lowest results were in ${and(q.map(x => `${x.label} (${pc(r.qres[x.id])} of the students scored 70/100 or better)`))}.` + (r.finals.mean !== null ? `\nThe class average is ${f1(r.finals.mean)} and the median is ${f1(r.finals.median)}.` : '');
    }
    if (which === 'actions') return low.length ? low.map(c => `Give more practice on ${no(c)}: ${bit(c.goal.text)}.`).join('\n') : '';
    return '';
  }

  // ── The report itself ──────────────────────────────────────────────────
  function blocks(course) {
    const d = course.data, r = C.results(d), b = [], term = `${course.semester} ${course.year}`, name = `${course.code} – ${course.name}`, figs = {}; let fig = 0;
    const P = (x, o) => b.push(Object.assign({ k: 'p', r: [].concat(x) }, o)), H1 = (t, page) => b.push({ k: 'h1', t, page }), H2 = t => b.push({ k: 'h2', t });
    const pic = (key, c, caption, alt) => { figs[key] = c.svg; b.push({ k: 'img', key, w: 16, h: 16 * c.h / c.w, alt: alt || caption, caption: `Figure ${++fig}. ${caption}` }); };
    const th = (t, o) => Object.assign({ r: t, b: true, fill: HEAD, al: 'center' }, o), td = (t, o) => Object.assign({ r: t }, o), mid = (t, o) => Object.assign({ r: t, al: 'center' }, o);
    const lines = s => String(s || '').split(/\r?\n/).map(t => t.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim()).filter(Boolean);
    const date = d.notes.date && /^\d{4}-\d\d-\d\d$/.test(d.notes.date) ? new Date(d.notes.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

    b.push({ k: 'cover', logo: 'logo', title: 'End-of-Term Instructor’s Course Assessment', course: name, rows: [['Instructor', course.instructor], ['Term', term], ['Program', course.program], ['Section', course.section], ['Date', date]].filter(x => x[1]), foot: ['Electrical and Computer Engineering Department', 'Faculty of Engineering', 'Beirut Arab University'] });

    H1('I. Course information', true);
    b.push({ k: 'table', cols: [26, 74], rows: [['Instructor name', course.instructor], ['Course code and name', name], ['Term', term], ['Program', course.program], ['Section', course.section], ['Number of students', r.n + (r.uw ? ` (and ${r.uw} UW)` : '')], ['Student outcomes covered', d.outcomes.length ? and(d.outcomes.map(String)) : 'Not chosen yet'],
      ['Assessment', d.assess.map(a => `${a.name} ${a.weight}%`).join(', ')]].filter(x => x[1]).map(x => [{ r: x[0], b: true, fill: HEAD }, { r: x[1] }]) });

    H1('II. Results');
    if (!r.n) P('There are no grades yet.', { after: 6 });
    else {
      if (!r.complete) P([{ t: 'Interim results. ', b: true }, `${r.weight}% of the course has been graded so far. Marks are scaled to 100.`], { after: 6 });
      const q = r.finals;
      b.push({ k: 'table', head: 1, cols: [1, 1, 1, 1, 1, 1, 1], rows: [['Students', 'Average', 'Standard deviation', 'Lowest mark', 'Highest mark', 'Median', 'Pass rate'].map(t => th(t)), [String(r.n), f1(q.mean), f1(q.sd), f1(q.min), f1(q.max), f1(q.median), pc(r.passRate)].map(t => mid(t, { b: true, sz: 13 }))] });
      P('Results of each assessment, as a percentage of its full mark:', { keep: true, after: 4 });
      b.push({ k: 'table', head: 1, cols: [30, 11, 11, 12, 12, 12, 12, 12], rows: [[th('Assessment', { al: 'left' }), ...['Weight', 'Out of', 'Average', 'Std. dev.', 'Lowest', 'Highest', 'Median'].map(t => th(t))],
        ...r.parts.map(p => [td(p.a.name), mid(p.a.weight + '%'), mid(f1(C.maxOf(p.a))), ...(p.stats.n ? [p.stats.mean, p.stats.sd, p.stats.min, p.stats.max, p.stats.median].map(v => mid(f1(v))) : [mid('Not graded yet', { cs: 5, color: '56677E' })])])] });
      P('Number of students with each letter grade:', { keep: true, after: 4 });
      b.push({ k: 'table', head: 1, cols: r.letters.map(() => 1), rows: [r.letters.map(x => th(x.name)), r.letters.map(x => mid(String(x.count)))] });
    }

    H1('III. Learning outcomes and performance measures', true);
    if (!r.clos.length) P('No course learning outcomes have been written yet.');
    else {
      const rows = [[th([{ t: 'Course learning outcome' }], { cs: 2, rs: 2 }), th('Student outcomes 1 to 7', { rs: 2 }), { lines: [['Level of achievement'], [{ t: '(Low: 1, High: 4)', b: false }]], b: true, fill: HEAD, al: 'center', cs: 4 }, th('Methods of assessment', { rs: 2 })],
        [{ r: 'Percentage of students having a score of 70/100 or better', b: true, al: 'center', cs: 4, sz: 9, fill: 'F5F8FC' }]];
      r.clos.forEach((c, i) => {
        const how = methods(c.linked, d.assess) || 'No question is linked yet';
        rows.push([mid(String(i + 1), { rs: 2, b: true }), td(c.goal.text || '(not written yet)', { rs: 2 }), mid(c.goal.outcomes.join(', ') || '–', { rs: 2 }), ...[1, 2, 3, 4].map(n => mid(String(n), c.level === n ? { b: true, fill: HIT } : {})), td(how, { rs: 2 })]);
        rows.push([1, 2, 3, 4].map(n => c.level === n ? mid(pc(c.pct), { b: true, fill: HIT }) : mid(c.level === null && n === 1 ? '–' : '')));
      });
      b.push({ k: 'table', head: 2, pair: true, cols: [5, 34, 12, 6.5, 6.5, 6.5, 6.5, 23], rows, after: 4 });
      P([{ t: 'Level of achievement. ', b: true }, 'Percentage of students having a score of 70/100 or better on a specific instrument. Level 1: less than 60% of students. Level 2: 60% to less than 70%. Level 3: 70% to less than 85%. Level 4: 85% or more.'].map(z => typeof z === 'string' ? { t: z, sz: 9.5, color: '3B4C63' } : Object.assign({ sz: 9.5, color: '3B4C63' }, z)));
    }

    if (r.clos.some(c => c.pct !== null)) pic('clo', bars(r.clos.map((c, i) => ({ name: 'CLO ' + (i + 1), v: c.pct })), { target: 70, targetName: '70% target', say: 'Achievement of each course learning outcome' }), 'Percentage of achievement of the course learning outcomes');

    H1('IV. Instructor’s course assessment');
    let part = 0; const L = t => H2(String.fromCharCode(97 + part++) + '. ' + t);
    L('Overall achievement of the student outcomes');
    if (!d.outcomes.length) P('No student outcomes have been chosen for this course yet.');
    else {
      P(`${course.code} covers student ${d.outcomes.length > 1 ? 'outcomes' : 'outcome'} ${and(d.outcomes.map(String))}. The achievement of an outcome is the average of the course learning outcomes linked to it.`);
      b.push({ k: 'table', head: 1, cols: [6, 49, 16, 16, 13], rows: [[th('No.'), th('Student outcome', { al: 'left' }), th('Course learning outcomes'), th('Achievement'), th('Level')],
        ...r.outcomes.map(o => [mid(String(o.n), { b: true }), td(o.info.text), mid(o.clos.length ? o.clos.map(c => r.clos.indexOf(c) + 1).join(', ') : 'none'), mid(pc(o.pct), { b: true }), mid(o.level ? String(o.level) : '–', { b: true, fill: o.level ? HIT : undefined })])] });
      if (r.outcomes.some(o => o.pct !== null)) pic('so', columns(r.outcomes.map(o => ({ name: 'Outcome ' + o.n, v: o.pct })), { percent: true, target: 70, targetName: '70% target', say: 'Achievement of each student outcome: ' + r.outcomes.map(o => `outcome ${o.n} ${pc(o.pct)}`).join(', ') }), 'Percentage of achievement of the student outcomes');
    }
    [...new Set(d.indicators.map(i => i.outcome))].forEach(o => {
      const set = r.indicators.filter(i => i.goal.outcome === o); L('Detailed achievement of outcome ' + o);
      P(C.ABET[o - 1].text, { keep: true });
      b.push({ k: 'table', head: 1, cols: [7, 48, 25, 10, 10], rows: [[th('Part'), th('Sub-outcome', { al: 'left' }), th('Methods of assessment', { al: 'left' }), th('Result'), th('Level')], ...set.map(i => [mid(i.code, { b: true }), td(i.goal.text), td(methods(i.linked, d.assess) || 'No question is linked yet'), mid(pc(i.pct), { b: true }), mid(i.level ? String(i.level) : '–', { b: true, fill: i.level ? HIT : undefined })])] });
      if (set.some(i => i.pct !== null)) pic('ind' + o, columns(set.map(i => ({ name: i.code, v: i.pct })), { percent: true, target: 70, targetName: '70% target', high: 120, say: `Achievement of the parts of outcome ${o}` }), `Percentage of achievement of the parts of outcome ${o}`);
    });
    if (lines(d.notes.evidence).length) { L('Evidence'); lines(d.notes.evidence).forEach(t => P(t)); }

    const end = [['Strengths', 'strengths'], ['Deficient learning outcomes', 'deficient'], ['Insights', 'insights'], ['Recommended actions', 'actions']].filter(x => lines(d.notes[x[1]]).length);
    if (end.length) { H1('V. Conclusion'); part = 0; end.forEach(x => { L(x[0]); const t = lines(d.notes[x[1]]); if (t.length > 1) b.push({ k: 'list', items: t }); else P(t[0]); }); }
    b.push({ k: 'gap', pt: 14 });
    b.push({ k: 'table', cols: [1, 1], line: 'FFFFFF', after: 0, rows: [[{ r: [{ t: 'Instructor: ', b: true }, course.instructor || ''] }, { r: [{ t: 'Date: ', b: true }, date || '                    '], al: 'right' }]] });

    if (r.n) {
      H1('Appendix. Charts of the results', true);
      const parts = r.parts.filter(p => p.stats.n).map(p => ({ name: p.a.name, stats: p.stats })), all = [...(parts.length <= 14 ? parts : []), { name: 'Final mark', stats: r.finals, strong: true }];
      pic('spread', spread(all, { say: `Average, standard deviation, lowest, highest and median. Final mark: average ${f1(r.finals.mean)}, standard deviation ${f1(r.finals.sd)}, lowest ${f1(r.finals.min)}, highest ${f1(r.finals.max)}, median ${f1(r.finals.median)}` }), 'Average, standard deviation, lowest, highest and median mark, out of 100');
      pic('letters', columns(r.letters.map(x => ({ name: x.name, v: x.count })), { unit: 'Number of students with each letter grade', say: 'Number of students per letter grade: ' + r.letters.filter(x => x.count).map(x => `${x.name} ${x.count}`).join(', ') }), 'Distribution of the letter grades');
      pic('ranges', columns(r.ranges.map(x => ({ name: x.name, v: x.count })), { wide: true, unit: 'Number of students in each range of final marks', say: 'Number of students per range of marks: ' + r.ranges.map(x => `${x.name} ${x.count}`).join(', ') }), 'Distribution of the final marks by range');
    }
    return { blocks: b, figs, title: `${course.code} ${course.name}, ${term}, course assessment`, header: `${name}, ${term}`, results: r };
  }

  // ── On the page and on paper ───────────────────────────────────────────
  function html(rep) {
    const inl = r => [].concat(r).map(t => { t = typeof t === 'string' ? { t } : t; let s = esc(t.t); if (t.b) s = `<b>${s}</b>`; return t.sz || t.color ? `<span style="${t.sz ? `font-size:${t.sz}pt;` : ''}${t.color ? `color:#${t.color}` : ''}">${s}</span>` : s; }).join('');
    const cell = q => q ? `<td${q.cs > 1 ? ` colspan="${q.cs}"` : ''}${q.rs > 1 ? ` rowspan="${q.rs}"` : ''} style="${q.fill ? `background:#${q.fill};` : ''}${q.al ? `text-align:${q.al};` : ''}${q.b ? 'font-weight:700;' : ''}${q.color ? `color:#${q.color};` : ''}${q.sz ? `font-size:${q.sz}pt` : ''}">${(q.lines || [q.r]).map(l => q.lines ? `<div${[].concat(l)[0].b === false ? ' style="font-weight:400"' : ''}>${inl(l)}</div>` : inl(l)).join('')}</td>` : '';
    return rep.blocks.map(b => {
      if (b.k === 'cover') return `<section class="r-cover"><img src="/assets/logo_meeting_report.png" alt="Beirut Arab University" width="340" height="95"><div class="r-title"><h1>${esc(b.title)}</h1><i class="r-rule"></i><p>${esc(b.course)}</p></div><table class="r-who">${b.rows.map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table><footer>${b.foot.map(t => `<div>${esc(t)}</div>`).join('')}</footer></section>`;
      if (b.k === 'h1') return `<h2 class="${b.page ? 'r-new' : ''}">${esc(b.t)}</h2>`;
      if (b.k === 'h2') return `<h3>${esc(b.t)}</h3>`;
      if (b.k === 'p') return `<p${b.keep ? ' class="r-keep"' : ''}>${inl(b.r)}</p>`;
      if (b.k === 'list') return `<ul>${b.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
      if (b.k === 'img') return `<figure>${rep.figs[b.key]}<figcaption>${esc(b.caption)}</figcaption></figure>`;
      if (b.k === 'table') { const w = C.sum(b.cols), h = b.head || 0, body = b.rows.slice(h); const grp = b.pair ? body.reduce((a, r, i) => { if (i % 2) a[a.length - 1].push(r); else a.push([r]); return a; }, []) : [body];
        return `<div class="r-scroll"><table class="r-table${b.line === 'FFFFFF' ? ' r-plain' : ''}"><colgroup>${b.cols.map(c => `<col style="width:${(c / w * 100).toFixed(2)}%">`).join('')}</colgroup>${h ? `<thead>${b.rows.slice(0, h).map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</thead>` : ''}${grp.map(g => `<tbody>${g.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody>`).join('')}</table></div>`; }
      return b.k === 'gap' ? '<div class="r-gap"></div>' : '';
    }).join('');
  }
  // The title page as Word blocks: Word has no "push to the bottom", so the spaces are measured
  function forWord(rep) {
    return rep.blocks.flatMap(b => b.k !== 'cover' ? [b] : [
      { k: 'gap', pt: 34 }, { k: 'img', key: 'logo', w: 9, h: 9 * 157 / 560, alt: 'Beirut Arab University' }, { k: 'gap', pt: 104 },
      { k: 'line', al: 'center', after: 6, r: [{ t: b.title, b: true, sz: 26, color: '0A2342' }] }, { k: 'rule', after: 16 }, { k: 'line', al: 'center', after: 66, r: [{ t: b.course, sz: 18, color: '1A56A8' }] },
      { k: 'table', width: 0.7, line: 'D5DDE8', cols: [30, 70], rows: b.rows.map(r => [{ r: r[0], color: '56677E', sz: 12 }, { r: r[1], b: true, sz: 12 }]) }, { k: 'gap', pt: Math.max(20, 150 - 22 * b.rows.length) },
      ...b.foot.map((t, i) => ({ k: 'line', al: 'center', after: 2, r: [{ t, sz: 12, b: i === 2, color: i === 2 ? '0A2342' : '56677E' }] })),
    ]);
  }
  return { blocks, html, forWord, suggest, methods, and, f1, pc, esc };
});
