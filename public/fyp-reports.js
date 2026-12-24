'use strict';
/* FYP dashboard: the printed reports of the Meetings Log and of the groups by program.
   Each report is one list of blocks. The Word file and the printed PDF are both made from that list,
   so they always say the same thing. Paper stays in BAU navy and gold whatever theme is on screen.
   The Word writer is the one of the Course File Evaluation (/course-file/office.js), loaded when first needed. */

const Papers = {
  HEAD: 'DBE7F6',

  // Logo, title, subtitle and gold rule at the top of the first page
  letterhead(title, sub) {
    return [
      { k: 'img', key: 'logo', w: 7, h: 7 * 157 / 560, alt: 'Beirut Arab University' },
      { k: 'line', al: 'center', cls: 'title', before: 10, after: 2, r: [{ t: title, b: true, sz: 20, color: '0A2342' }] },
      ...(sub ? [{ k: 'line', al: 'center', cls: 'sub', after: 2, r: [{ t: sub, sz: 13, color: '1A56A8' }] }] : []),
      { k: 'rule', after: 14 },
    ];
  },
  facts(rows) {
    return { k: 'table', cols: [24, 76], after: 10, keep: rows.map((r, i) => i < rows.length - 1),
      rows: rows.map(r => [{ r: r[0], b: true, fill: this.HEAD, top: true }, Array.isArray(r[1]) ? { lines: r[1] } : { r: r[1] }]) };
  },

  html(rep) {
    const inl = r => [].concat(r).map(t => { t = typeof t === 'string' ? { t } : t; const s = t.b ? `<b>${escHtml(t.t)}</b>` : escHtml(t.t); return t.sz || t.color ? `<span style="${t.sz ? `font-size:${t.sz}pt;` : ''}${t.color ? `color:#${t.color}` : ''}">${s}</span>` : s; }).join('');
    const cell = (q, tag) => `<${tag}${q.cs > 1 ? ` colspan="${q.cs}"` : ''}${q.rs > 1 ? ` rowspan="${q.rs}"` : ''} style="${q.fill ? `background:#${q.fill};` : ''}text-align:${q.al || 'left'};${q.top ? 'vertical-align:top;' : ''}${q.b ? 'font-weight:700;' : ''}${q.color ? `color:#${q.color};` : ''}">${
      q.list ? `<ul>${q.list.map(t => `<li dir="auto">${inl(t)}</li>`).join('')}</ul>` : q.lines ? q.lines.map(l => `<div dir="auto">${inl(l)}</div>`).join('') : inl(q.r)}</${tag}>`;
    return rep.blocks.map(b => {
      if (b.k === 'img') return `<img src="${location.origin}/assets/logo_meeting_report.png" alt="${escHtml(b.alt)}">`;
      if (b.k === 'line') return b.cls === 'title' ? `<h1>${inl(b.r)}</h1>` : `<p class="${b.cls || ''}">${inl(b.r)}</p>`;
      if (b.k === 'rule') return '<i class="rule"></i>';
      if (b.k === 'h1') return `<h2${b.page ? ' class="new"' : ''}>${escHtml(b.t)}</h2>`;
      if (b.k === 'h2') return `<h3>${escHtml(b.t)}</h3>`;
      if (b.k === 'p') return `<p>${inl(b.r)}</p>`;
      if (b.k !== 'table') return '';
      // Rows that belong together sit in one body, which is never cut by the end of a page
      const all = b.cols.reduce((a, c) => a + c, 0), h = b.head || 0, sets = [[]];
      b.rows.forEach((r, i) => { if (i < h) return; sets[sets.length - 1].push(r); if (!(b.keep && b.keep[i]) && i < b.rows.length - 1) sets.push([]); });
      return `<table><colgroup>${b.cols.map(c => `<col style="width:${(c / all * 100).toFixed(2)}%">`).join('')}</colgroup>${h ? `<thead>${b.rows.slice(0, h).map(r => `<tr>${r.map(q => cell(q, 'th')).join('')}</tr>`).join('')}</thead>` : ''}${sets.map(s => `<tbody>${s.map(r => `<tr>${r.map(q => cell(q, 'td')).join('')}</tr>`).join('')}</tbody>`).join('')}</table>`;
    }).join('\n');
  },

  // A whole printable page, separate from the dashboard so that no screen style reaches the paper
  page(rep) {
    const css = s => '"' + String(s).replace(/["\\\n<]/g, ' ') + '"', small = 'font: 9pt Calibri, Carlito, Arial, sans-serif; color: #56677e;';
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${escHtml(rep.file)}</title><style>
@page { size: A4; margin: 17mm 20mm 20mm; @bottom-left { content: ${css(rep.header)}; ${small} } @bottom-right { content: "Page " counter(page) " of " counter(pages); ${small} } }
* { box-sizing: border-box; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
body { margin: 0; background: #fff; color: #13233a; font: 10.5pt/1.35 Calibri, Carlito, 'Segoe UI', Arial, sans-serif; }
img { display: block; width: 70mm; height: auto; margin: 0 auto 4mm; }
h1 { margin: 0; text-align: center; font-size: 20pt; line-height: 1.25; }
.sub { margin: 1mm auto 0; text-align: center; max-width: 150mm; text-wrap: balance; }
.rule { display: block; width: 38mm; height: .8mm; margin: 4mm auto 7mm; background: #d4a72c; }
h2 { margin: 8mm 0 3mm; padding-bottom: 1mm; border-bottom: .35mm solid #0a2342; font-size: 14pt; color: #0a2342; break-after: avoid; }
h2.new { break-before: page; margin-top: 0; }
h3 { margin: 5mm 0 2mm; font-size: 12pt; color: #1a56a8; break-after: avoid; }
p { margin: 0 0 3mm; }
table { width: 100%; margin: 0 0 6mm; border-collapse: collapse; table-layout: fixed; }
th, td { border: .25mm solid #b9cfeb; padding: 1mm 2mm; vertical-align: middle; overflow-wrap: anywhere; font-weight: 400; }
tbody { break-inside: avoid; } tr { break-inside: avoid; }
ul { margin: 0; padding: 0 0 0 4.5mm; } li { padding-left: .5mm; } li + li { margin-top: .8mm; }
</style></head><body>${this.html(rep)}</body></html>`;
  },

  // The browser's own print window, where "Save as PDF" is a destination. It handles any language and symbol
  async pdf(rep) {
    const old = document.getElementById('paper-frame'); if (old) old.remove();
    const f = document.createElement('iframe'); f.id = 'paper-frame'; f.title = 'Report to print'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    await new Promise(done => { f.onload = done; f.srcdoc = this.page(rep); document.body.appendChild(f); });
    await Promise.all([...f.contentDocument.images].map(i => i.decode().catch(() => {})));
    const title = document.title; document.title = rep.file; // the suggested file name
    f.contentWindow.focus(); f.contentWindow.print();
    setTimeout(() => { document.title = title; }, 1500);
  },

  async word(rep) {
    if (!window.Office) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/course-file/office.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('office')); }; document.head.appendChild(s); });
    const l = await fetch('/assets/logo_meeting_report.png'); if (!l.ok) throw new Error('logo');
    const bytes = await Office.writeDocx({ title: rep.title, author: rep.author || '', header: rep.header, blocks: rep.blocks, png: { logo: new Uint8Array(await l.arrayBuffer()) }, footerOnFirst: true });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    a.download = rep.file + '.docx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },

  async give(kind, rep, btn) {
    if (btn) btn.disabled = true;
    try {
      if (kind === 'word') { await this.word(rep); Toast.show('The Word file is in your downloads.'); }
      else await this.pdf(rep);
    } catch (e) { console.error(e); Toast.show(`The ${kind === 'word' ? 'Word file' : 'report'} could not be made. Check your connection and try again.`, 'error'); }
    finally { if (btn) btn.disabled = false; }
  },

  fileName(...parts) {
    return parts.join(' ').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 110).trim();
  },
};

// ── Groups by program ─────────────────────────────────────────────────────

const GroupsReport = {
  term: '', off: new Set(),
  TYPES: ['FYP1', 'FYP2'],

  // Every registered project with its supervisors and students, placed once, under the program it was registered in
  _groups() {
    const sup = id => Reg.allSupervisors.find(s => s.id === id) || { name: id, program: '' };
    return Reg._projectsCache.map(p => {
      const sups = (p.Supervisors || '').split(',').map(x => x.trim()).filter(Boolean).map(sup);
      const program = (p.ProgramType || '').trim() || (sups.find(s => s.program) || {}).program || 'Program not set';
      return {
        title: p.Title, type: p.Type === 'FYP2' ? 'FYP2' : 'FYP1', program, term: [p.Semester, p.Year].filter(Boolean).join(' ') || 'Semester not set', year: p.Year || '', sem: p.Semester || '',
        supervisors: sups.map(s => s.program && s.program !== program ? `${s.name} (${s.program})` : s.name),
        students: Reg._studentsCache.filter(s => s.ProjectID === p.ProjectID).sort((a, b) => a.StudentName.localeCompare(b.StudentName)),
      };
    }).sort((a, b) => (a.supervisors[0] || '').localeCompare(b.supervisors[0] || '') || a.title.localeCompare(b.title));
  },
  _terms(all) {
    const rank = g => g.year + ({ Fall: 1, Spring: 2, Summer: 3 }[g.sem] || 0);
    return [...new Map(all.map(g => [g.term, rank(g)])).entries()].sort((a, b) => b[1].localeCompare(a[1])).map(x => x[0]);
  },
  _count(list, type) { const g = list.filter(x => x.type === type); return { groups: g.length, students: g.reduce((n, x) => n + x.students.length, 0) }; },
  _say(c) { return c.groups ? `${c.groups} group${c.groups > 1 ? 's' : ''}, ${c.students} student${c.students === 1 ? '' : 's'}` : 'None'; },

  async open() {
    Spinner.show();
    try { await Reg.loadProjects(); } finally { Spinner.hide(); }
    this.off.clear(); this.term = this._terms(this._groups())[0] || '';
    this.render(); bootstrap.Modal.getOrCreateInstance(document.getElementById('modalGroupsReport')).show();
  },
  setTerm(v) { this.term = v; this.render(); },
  toggle(box) { box.checked ? this.off.delete(box.value) : this.off.add(box.value); this.render(box.value); },

  render(focus) {
    const all = this._groups(), terms = this._terms(all), list = this.term ? all.filter(g => g.term === this.term) : all;
    const programs = [...new Set(list.map(g => g.program))].sort(), body = document.getElementById('groupsReportBody');
    if (!all.length) body.innerHTML = '<p class="ml-none">No projects are registered yet. Register one in the Registration tab, then come back for the report.</p>';
    else body.innerHTML = `${terms.length > 1 ? `<div class="gr-terms" role="group" aria-label="Semester">${[...terms, ''].map(t => `<button type="button" class="ml-chip${t === this.term ? ' on' : ''}" aria-pressed="${t === this.term}" data-term="${escHtml(t)}">${escHtml(t || 'All semesters')}</button>`).join('')}</div>` : `<p class="gr-term">${escHtml(terms[0])}</p>`}
      <table class="gr-table"><thead><tr><th scope="col">Program</th><th scope="col">FYP1</th><th scope="col">FYP2</th></tr></thead><tbody>${programs.map((p, i) => {
        const mine = list.filter(g => g.program === p);
        return `<tr class="${this.off.has(p) ? 'off' : ''}"><th scope="row"><label><input type="checkbox" class="form-check-input" value="${escHtml(p)}"${this.off.has(p) ? '' : ' checked'}> <span>${escHtml(p)}</span></label></th>${this.TYPES.map(t => `<td>${this._say(this._count(mine, t))}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
    body.querySelectorAll('[data-term]').forEach(b => { b.onclick = () => { this.setTerm(b.dataset.term); body.querySelector('.ml-chip.on').focus(); }; });
    body.querySelectorAll('input').forEach(b => { b.onchange = () => this.toggle(b); if (b.value === focus) b.focus(); });
    const none = !programs.some(p => !this.off.has(p));
    document.querySelectorAll('#modalGroupsReport .modal-footer [data-kind]').forEach(b => { b.disabled = none; });
  },

  report() {
    const list = this._groups().filter(g => (!this.term || g.term === this.term) && !this.off.has(g.program)), programs = [...new Set(list.map(g => g.program))].sort();
    const P = Papers, th = (t, o) => Object.assign({ r: t, b: true, fill: P.HEAD, al: 'center' }, o), mid = (t, o) => Object.assign({ r: t, al: 'center' }, o);
    const when = this.term || 'All semesters', title = 'FYP Groups by Program', b = [...P.letterhead(title, when)];
    const nums = l => this.TYPES.flatMap(t => { const c = this._count(l, t); return [mid(String(c.groups)), mid(String(c.students))]; });
    const sum = [
      [th('Program', { al: 'left', rs: 2 }), th('FYP1', { cs: 2 }), th('FYP2', { cs: 2 })], [th('Groups'), th('Students'), th('Groups'), th('Students')],
      ...programs.map(p => [{ r: p }, ...nums(list.filter(g => g.program === p))]),
      ...(programs.length > 1 ? [[{ r: 'Total', b: true, fill: 'F5F8FC' }, ...nums(list).map(c => Object.assign(c, { b: true, fill: 'F5F8FC' }))]] : []),
    ];
    b.push({ k: 'table', head: 2, cols: [44, 14, 14, 14, 14], after: 8, rows: sum, keep: sum.map((_, i) => i < sum.length - 1) });
    programs.forEach((p, i) => {
      b.push({ k: 'h1', t: p, page: i > 0 });
      this.TYPES.forEach(t => {
        const groups = list.filter(g => g.program === p && g.type === t);
        b.push({ k: 'h2', t: `${t}: ${groups.length ? this._say(this._count(groups, t)) : 'no groups'}` });
        if (!groups.length) return;
        const rows = [[th('No.'), th('Project title', { al: 'left' }), th('Supervisor', { al: 'left' }), th('Student', { al: 'left' }), th('Student ID')]], keep = [true];
        groups.forEach((g, n) => {
          const who = g.students.length ? g.students.map(s => [{ r: s.StudentName }, mid(s.StudentID)]) : [[{ r: 'No students registered', cs: 2, color: '56677E' }]], rs = who.length;
          const name = this.term ? { r: g.title, b: true, rs } : { lines: [[{ t: g.title, b: true }], [{ t: g.term, color: '56677E' }]], rs };
          who.forEach((w, k) => { rows.push(k ? w : [mid(String(n + 1), { rs }), name, { lines: g.supervisors.length ? g.supervisors : ['Not set'], rs }, ...w]); keep.push(k < rs - 1); });
        });
        b.push({ k: 'table', head: 1, cols: [6, 36, 23, 22, 13], rows, keep });
      });
    });
    return { title, header: `${title}, ${when}`, file: P.fileName(title, when), author: Auth.supervisor ? Auth.supervisor.name : '', blocks: b };
  },
  give(kind, btn) { Papers.give(kind, this.report(), btn); },
};
