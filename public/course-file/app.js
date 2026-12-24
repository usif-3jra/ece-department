/* Course File Evaluation — the page.
   Everything about a course lives in S.course.data (shape: calc.js, blank()). A change edits that object, touch()
   saves it a moment later, and the parts of the page that depend on it are painted again. */
'use strict';
const C = window.Calc, R = window.Report, X = window.Sheet, $ = (q, r) => (r || document).querySelector(q), $$ = (q, r) => [...(r || document).querySelectorAll(q)], esc = R.esc;
const S = { token: sessionStorage.getItem('cf_token'), me: JSON.parse(sessionStorage.getItem('cf_me') || 'null'), list: [], programs: [], course: null, step: '', open: new Set(), pending: null };
const STEPS = [['students', 'Students'], ['assessments', 'Assessments'], ['outcomes', 'Outcomes'], ['grades', 'Grades'], ['report', 'Report']];
// The admin opens a course only to read it, and sees the two steps that hold its results
const viewing = () => !!(S.course && S.course.readOnly), steps = () => viewing() ? STEPS.slice(3) : STEPS;
const D = () => S.course.data, many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');

// ══ Server ════════════════════════════════════════════════════════════════
async function api(action, ...args) {
  let r;
  try { r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, args }) }); }
  catch (e) { return { success: false, offline: true, message: 'The server cannot be reached. Check your internet connection.' }; }
  try { const j = await r.json(); return j.error && !j.message ? { success: false, message: j.error } : j; }
  catch (e) { return { success: false, message: 'The server did not answer properly. Please try again in a minute.' }; }
}

// ══ Messages ══════════════════════════════════════════════════════════════
let toastTimer = 0;
function toast(text, o) {
  o = o || {}; const t = $('#toast'); clearTimeout(toastTimer);
  t.className = o.bad ? 'bad' : ''; t.innerHTML = `<span>${esc(text)}</span>` + (o.undo ? '<button type="button">Undo</button>' : '');
  undoing = !!o.undo;
  if (o.undo) $('button', t).onclick = () => { hideToast(); o.undo(); };
  if (t.showPopover) { if (t.matches(':popover-open')) t.hidePopover(); t.showPopover(); }
  toastTimer = setTimeout(hideToast, o.undo ? 12000 : 5000);
}
// Taking something back restores the course as it was, so the offer ends with the next change
let undoing = false;
function hideToast() { undoing = false; const t = $('#toast'); if (t.matches(':popover-open')) t.hidePopover(); }
// Runs a change that removes something, and offers to take it back
function removing(text, change) {
  const c = S.course, before = JSON.stringify(c.data); change(); touch(); paint();
  toast(text, { undo: () => { if (S.course !== c) return; c.data = JSON.parse(before); touch(); paint(); } });
}

// ══ Signing in ════════════════════════════════════════════════════════════
function showLogin(why) {
  $('#scr-login').classList.add('active'); if (!S.course) $('#app').hidden = true;
  const e = $('#login-err'); e.hidden = !why; e.textContent = why || ''; if (S.me) $('#inp-id').value = S.me.id; $('#inp-pw').value = '';
  $(S.me ? '#inp-pw' : '#inp-id').focus();
}
$('#login-form').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('#btn-login'), err = $('#login-err'); b.disabled = true; b.textContent = 'Signing in…'; err.hidden = true;
  const r = await api('loginSupervisor', $('#inp-id').value.trim(), $('#inp-pw').value); b.disabled = false; b.textContent = 'Sign In';
  if (!r.success) { err.textContent = r.message || 'Sign in failed.'; err.hidden = false; return; }
  const other = S.me && S.me.id !== r.supervisor.id; if (other) { S.course = S.all = S.term = null; S.fresh = false; Save.reset(); }
  S.token = r.sessionToken; S.me = r.supervisor; sessionStorage.setItem('cf_token', S.token); sessionStorage.setItem('cf_me', JSON.stringify(S.me));
  $('#scr-login').classList.remove('active'); $('#inp-pw').value = '';
  if (S.course && Save.dirty) { Save.now(); return; } // the session ended while working: carry on where it stopped
  if (other) history.replaceState(null, '', location.pathname);
  start();
});
$('#btn-out').addEventListener('click', async () => {
  if (Save.dirty) await Save.now(); if (Save.dirty && !confirm('Your last changes are not saved yet. Log out anyway?')) return;
  api('logoutSession', S.token); Save.reset(); sessionStorage.removeItem('cf_token'); sessionStorage.removeItem('cf_me'); S.token = S.me = S.course = S.all = S.term = null; S.find = S.program = ''; S.fresh = false; $('#main').innerHTML = ''; history.replaceState(null, '', location.pathname); $('#inp-id').value = ''; showLogin();
});
async function start() { $('#app').hidden = false; $('#who').textContent = S.me.name; if (!S.programs.length) api('getPrograms').then(p => { if (Array.isArray(p)) S.programs = p; }); route(); }

// ══ Saving ════════════════════════════════════════════════════════════════
const Save = {
  dirty: false, busy: false, timer: 0, last: 0, stamp: 0, state: '', at: null, conflict: false,
  reset() { clearTimeout(this.timer); this.dirty = this.busy = this.conflict = false; this.state = ''; this.at = null; this.stamp++; },
  // Waits for a pause in the typing, and never saves more than about once in ten seconds
  soon() { if (viewing()) return; this.dirty = true; this.state = 'wait'; this.show(); if (this.conflict) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.now(), Math.max(1500, 10000 - (Date.now() - this.last))); },
  async now(force) {
    if (this.busy || !this.dirty || !S.course || this.conflict && !force) return; clearTimeout(this.timer);
    const c = S.course, stamp = this.stamp; this.busy = true; this.dirty = false; this.last = Date.now(); this.state = 'busy'; this.show();
    const r = await api('cfSave', S.token, c.id, c.rev, info(c), c.data, !!force); this.busy = false; if (S.course !== c || stamp !== this.stamp) return;
    if (r.success) { c.rev = r.rev; this.at = new Date(); this.conflict = false; this.state = this.dirty ? 'wait' : 'ok'; if (this.dirty) this.soon(); banner(); }
    else { this.dirty = true;
      if (r.expired) { this.state = 'bad'; showLogin('Your session has ended. Sign in again and your changes will be saved.'); }
      else if (r.conflict) { this.conflict = true; this.state = 'bad'; banner(); }
      else { this.state = 'bad'; toast(r.message || 'Not saved.', { bad: true }); this.timer = setTimeout(() => this.now(), 15000); } }
    this.show();
  },
  show() { const e = $('#save'); if (!e) return; const t = { wait: 'Unsaved changes', busy: 'Saving…', bad: 'Not saved yet', ok: 'Saved' + (this.at ? ' at ' + this.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') }[this.state] || 'All changes saved'; e.className = 'save' + (this.state === 'bad' ? ' bad' : ''); e.innerHTML = (this.state === 'ok' || !this.state ? icon('ok') : '') + t; },
};
const info = c => ({ code: c.code, name: c.name, section: c.section, program: c.program, year: c.year, semester: c.semester });
function touch() { if (undoing) hideToast(); Save.soon(); paintSteps(); }
window.addEventListener('beforeunload', e => { if (Save.dirty || Save.busy) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && Save.dirty) Save.now(); });
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.course) { e.preventDefault(); if (viewing()) return; Save.dirty = true; Save.now(); } });
function banner() {
  const b = $('#banner'); if (!b) return; b.hidden = !Save.conflict; if (!Save.conflict) return;
  b.innerHTML = `<p>This course was changed in another tab or on another computer, so nothing was saved from here.</p><div class="btns" style="margin-top:10px"><button type="button" class="btn-primary" data-do="reload">Open the newer version</button><button type="button" class="btn-secondary" data-do="force">Keep what is on this page</button></div>`;
}

// ══ Moving around: #/12/grades ════════════════════════════════════════════
window.addEventListener('hashchange', route);
async function route() {
  if (undoing && location.hash.startsWith('#/')) hideToast();
  if (!S.token) { showLogin(); return; }
  const m = /^#\/(\d+)(?:\/([a-z]+))?/.exec(location.hash);
  if (!m) { if (S.course && Save.dirty) { await Save.now(); if (Save.dirty) { toast('Your last changes are not saved yet, so the course stays open.', { bad: true }); history.replaceState(null, '', `#/${S.course.id}/${S.step}`); return; } } S.course = null; Save.reset(); S.pending = null; await (S.me.isAdmin ? allCourses() : courses()); return; }
  S.fresh = false;
  if (!S.course || S.course.id !== +m[1]) {
    if (S.course && Save.dirty) await Save.now(); Save.reset(); S.course = null; S.open.clear(); S.pending = null; $('#main').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    const r = await api('cfGet', S.token, +m[1]); if (r.expired) { showLogin('Your session has ended. Please sign in again.'); return; }
    if (!r.success) { toast(r.message, { bad: true }); location.hash = ''; return; }
    S.course = r.course; S.course.data = C.clean(r.course.data); S.course.data.students = S.course.data.students.filter(s => s.sid || s.name.trim());
    shell();
  }
  const d = D(), known = steps().some(s => s[0] === m[2]);
  S.step = known ? m[2] : viewing() ? 'report' : !d.students.length ? 'students' : !d.assess.length ? 'assessments' : !d.clos.length ? 'outcomes' : C.results(d).complete ? 'report' : 'grades';
  if (!known) history.replaceState(null, '', `#/${S.course.id}/${S.step}`);
  paintSteps(); paint(); window.scrollTo(0, 0);
}

// ══ My courses ════════════════════════════════════════════════════════════
async function courses() {
  document.title = 'Course File Evaluation — ECE Department'; const main = $('#main'); if (!S.list.length) main.innerHTML = '<div class="skel"></div><div class="skel"></div>';
  const r = await api('cfList', S.token); if (r.expired) { showLogin('Your session has ended. Please sign in again.'); return; } if (location.hash.startsWith('#/')) return;
  if (!r.success) { main.innerHTML = `<div class="msg bad"><p>${esc(r.message)}</p><button type="button" class="btn-secondary" style="margin-top:10px" data-do="again">Try again</button></div>`; return; }
  S.list = r.courses; const live = S.list.filter(c => !c.deleted), gone = S.list.filter(c => c.deleted), now = C.today(), years = [...new Set([now.year, ...live.map(c => c.year)])].sort().reverse();
  const fact = c => { const s = c.summary || {}; return !s.students ? 'No students yet' : many(s.students, 'student') + (s.average !== null && s.average !== undefined && s.complete ? `, average ${s.average}` : s.assess ? `, ${s.filled}% of the grades filled` : ''); };
  const half = (y, sem) => `<section class="sem"><h3>${sem}${y === now.year && sem === now.semester ? '<span class="now">Now</span>' : ''}</h3>${live.filter(c => c.year === y && c.semester === sem).map(c => `<a class="course" href="#/${c.id}"><b>${esc(c.code)}${c.section ? ' · ' + esc(c.section) : ''}</b><span>${esc(c.name)}</span><small>${esc(fact(c))}</small></a>`).join('')}<button type="button" class="add-here" data-do="add" data-year="${y}" data-sem="${sem}" aria-label="Add a course to ${sem} ${y}">${icon('plus')}Add a course</button></section>`;
  main.innerHTML = `<div class="cf-head"><div><h1 class="page-heading">My courses</h1><p class="sub">${live.length ? 'Open a course to enter grades or make its report. Earlier years stay here.' : 'Add the first course you teach this semester. You will enter its students, assessments and ABET outcomes, and get the report at the end.'}</p></div><button type="button" class="btn-primary" data-do="add">${icon('plus')}Add a course</button></div>`
    + years.map(y => { const n = live.filter(c => c.year === y).length; return `<div class="year panel"><h2>${y}<small>${n ? many(n, 'course') : 'No courses yet'}</small></h2>${C.SEMESTERS.map(s => half(y, s)).join('')}</div>`; }).join('')
    + (gone.length ? `<details class="gone"><summary>Deleted courses (${gone.length})</summary><ul>${gone.map(c => `<li><span>${esc(c.code)} ${esc(c.name)}, ${c.semester} ${c.year}</span><button type="button" class="btn-text" data-do="restore" data-id="${c.id}">${icon('undo')}Restore</button></li>`).join('')}</ul></details>` : '');
}

// ══ All courses, for the admin: #/all/2026-2027/Fall ══════════════════════
const stage = c => { const s = c.summary || {}; return s.complete ? 'done' : s.students && s.filled ? 'part' : 'new'; };
async function allCourses() {
  document.title = 'All courses — Course File Evaluation'; const main = $('#main');
  if (!S.fresh || !S.all) { // coming from a course or signing in: ask again. Moving between semesters: not needed
    if (!S.all) main.innerHTML = '<div class="skel"></div><div class="skel"></div>';
    const r = await api('cfAll', S.token); if (r.expired) { showLogin('Your session has ended. Please sign in again.'); return; } if (/^#\/\d/.test(location.hash)) return;
    if (!r.success) { main.innerHTML = `<div class="msg bad"><p>${esc(r.message)}</p><button type="button" class="btn-secondary" style="margin-top:10px" data-do="again">Try again</button></div>`; return; }
    S.all = r; S.fresh = true;
  }
  const now = C.today(), m = /^#\/all\/(\d{4}-\d{4})\/(Fall|Spring)$/.exec(location.hash), list = S.all.courses, count = (y, s) => list.filter(c => c.year === y && c.semester === s).length;
  const latest = [...list].sort((a, b) => b.year.localeCompare(a.year) || b.semester.localeCompare(a.semester))[0];
  if (m) S.term = { year: m[1], semester: m[2] }; else if (!S.term) S.term = count(now.year, now.semester) || !latest ? now : { year: latest.year, semester: latest.semester };
  const years = [...new Set([now.year, S.term.year, ...list.map(c => c.year)])].sort().reverse(), programs = [...new Set(S.all.instructors.map(p => p.program).filter(Boolean))].sort(), moved = document.activeElement && document.activeElement.closest('.terms');
  if (S.program && !programs.includes(S.program)) S.program = '';
  main.innerHTML = `<div class="cf-head"><div><h1 class="page-heading">All courses</h1><p class="sub">Choose a semester, then open a course to see its grades and report. Only its instructor can change it.</p></div></div>
    <nav class="terms panel" aria-label="Semester">${years.map(y => `<div class="term"><b>${y}</b><div>${C.SEMESTERS.map(s => { const n = count(y, s); return `<a href="#/all/${y}/${s}"${y === S.term.year && s === S.term.semester ? ' aria-current="true"' : ''}><span>${s}${y === now.year && s === now.semester ? '<i class="now">Now</i>' : ''}</span><small>${n ? many(n, 'course') : 'None'}</small></a>`; }).join('')}</div></div>`).join('')}</nav>
    <div class="finder"><div><label class="lbl" for="find">Find an instructor or course</label><input class="in" id="find" type="search" autocomplete="off" placeholder="Name or course code" value="${esc(S.find || '')}"></div>
    ${programs.length > 1 ? `<fieldset><legend class="lbl">Instructor’s program</legend><div class="chips">${['', ...programs].map(p => `<label><input class="vh" type="radio" name="prog" data-prog value="${esc(p)}"${p === (S.program || '') ? ' checked' : ''}><span>${esc(p || 'All')}</span></label>`).join('')}</div></fieldset>` : ''}</div>
    <div id="found"></div>`;
  found(); if (moved) $('.terms [aria-current]').focus();
}
function found() {
  const box = $('#found'); if (!box) return; const t = S.term, q = (S.find || '').trim().toLowerCase(), has = (...a) => a.some(x => String(x).toLowerCase().includes(q));
  const people = S.all.instructors.slice(), known = new Set(people.map(p => p.id)), term = S.all.courses.filter(c => c.year === t.year && c.semester === t.semester);
  term.forEach(c => { if (!known.has(c.owner)) { known.add(c.owner); people.push({ id: c.owner, name: c.owner, program: '', campus: '' }); } }); // the account was removed, the course is still there
  const inside = people.filter(p => !S.program || p.program === S.program), mine = p => { const l = term.filter(c => c.owner === p.id); return !q || has(p.name, p.id) ? l : l.filter(c => has(c.code, c.name)); };
  const rows = inside.map(p => [p, mine(p)]).filter(x => x[1].length), none = inside.filter(p => (!q || has(p.name, p.id)) && !term.some(c => c.owner === p.id)), all = rows.flatMap(x => x[1]), n = s => all.filter(c => stage(c) === s).length;
  const say = { done: 'Grades complete', part: 'Grades in progress', new: 'No grades yet' }, place = p => [p.program, p.campus].filter(Boolean).map(esc).join('<br>');
  const fact = c => { const s = c.summary || {}; return !s.students ? 'No students yet' : many(s.students, 'student') + (s.complete && s.average !== null && s.average !== undefined ? `, average ${s.average}` : s.assess ? `, ${s.filled}% of the grades filled` : ''); };
  box.innerHTML = `<p class="tally" role="status">${all.length ? `<b>${many(all.length, 'course')}</b> by ${many(rows.length, 'instructor')} in ${t.semester} ${t.year}: ${[[n('done'), 'with complete grades'], [n('part'), 'in progress'], [n('new'), 'without grades']].filter(x => x[0]).map(x => x.join(' ')).join(', ')}.` : `${q || S.program ? 'Nothing matches' : 'No courses'} in ${t.semester} ${t.year}${q || S.program ? '. Try another name, program or semester.' : ' yet. They appear here as soon as an instructor adds one.'}`}</p>`
    + rows.map(([p, l]) => `<section class="person panel"><h2>${esc(p.name)}<small>${place(p)}</small></h2><div>${l.map(c => `<a class="course" href="#/${c.id}"><b>${esc(c.code)}${c.section ? ' · ' + esc(c.section) : ''}</b><span>${esc(c.name)}</span><small>${esc(fact(c))}</small>${(c.summary.outcomes || []).length ? `<small>ABET ${c.summary.outcomes.length > 1 ? 'outcomes' : 'outcome'} ${esc(R.and(c.summary.outcomes.map(String)))}</small>` : ''}<em class="stage ${stage(c)}">${icon({ done: 'ok', part: 'edit', new: 'minus' }[stage(c)])}${say[stage(c)]}</em></a>`).join('')}</div></section>`).join('')
    + (none.length ? `<details class="gone"${S.open.has('none') ? ' open' : ''} data-keep="none"><summary>Instructors with no course in ${t.semester} ${t.year} (${none.length})</summary><ul class="names">${none.map(p => `<li>${esc(p.name)}</li>`).join('')}</ul></details>` : '');
}

// ══ Add or edit a course ══════════════════════════════════════════════════
const Dlg = {
  book: null,
  open(o) {
    const c = o.edit ? S.course : null, now = C.today(), d = $('#dlg'), past = S.list.filter(x => !x.deleted), progs = [...new Set([...(S.programs || []), c ? c.program : S.me.program].filter(Boolean))], prog = c ? c.program : S.me.program || '';
    this.edit = !!o.edit; this.book = null; this.year = c ? c.year : o.year || now.year; const sem = c ? c.semester : o.sem || now.semester;
    $('#dlg-form').innerHTML = `<h2 id="dlg-title">${c ? 'Course details' : 'Add a course'}</h2><div class="grid2">
      <div><span class="lbl" id="l-y">Academic year</span><div class="stepper yearpick" role="group" aria-labelledby="l-y"><button type="button" data-y="-1" aria-label="Earlier year">${icon('back')}</button><output id="f-year" aria-live="polite">${this.year}</output><button type="button" data-y="1" aria-label="Later year">${icon('next')}</button></div></div>
      <div><span class="lbl" id="l-s">Semester</span><div class="two" role="radiogroup" aria-labelledby="l-s">${C.SEMESTERS.map(s => `<label><input class="vh" type="radio" name="sem" value="${s}"${s === sem ? ' checked' : ''}><span>${s}</span></label>`).join('')}</div></div>
      <div><label class="lbl" for="f-code">Course code</label><input class="in" id="f-code" maxlength="20" placeholder="e.g. POWE 342" list="codes" autocomplete="off" value="${esc(c ? c.code : '')}"><datalist id="codes">${[...new Set(past.map(x => x.code))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div><label class="lbl" for="f-sec">Section <i>(if more than one)</i></label><input class="in" id="f-sec" maxlength="20" value="${esc(c ? c.section : '')}"></div>
      <div class="wide"><label class="lbl" for="f-name">Course name</label><input class="in" id="f-name" maxlength="120" placeholder="e.g. Control Systems I" value="${esc(c ? c.name : '')}"></div>
      <div class="wide"><label class="lbl" for="f-prog">Program</label><select class="in" id="f-prog"><option value="">Not in the report</option>${progs.map(p => `<option${p === prog ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
      ${c ? '' : `<fieldset class="wide"><legend class="lbl">Start with</legend><div class="from">
        <label><input type="radio" name="from" value="empty" checked><span>An empty course</span></label>
        ${past.length ? `<label><input type="radio" name="from" value="copy"><span>The assessments and outcomes of an earlier course, without its students</span></label><div class="under" hidden><select class="in" id="f-copy" aria-label="Earlier course">${[...past].sort((a, b) => b.year.localeCompare(a.year)).map(x => `<option value="${x.id}">${esc(x.code)} ${esc(x.name)}, ${x.semester} ${x.year}${x.section ? ', ' + esc(x.section) : ''}</option>`).join('')}</select></div>` : ''}
        <label><input type="radio" name="from" value="book"><span>The ABET workbook (.xlsm) I filled for this course</span></label><div class="under" hidden><button type="button" class="btn-secondary" id="f-pick">${icon('up')}Choose the workbook</button> <span id="f-file" class="sub"></span><input type="file" id="f-book" accept=".xlsm,.xlsx" hidden></div></div></fieldset>`}
      </div><p class="msg bad" id="f-err" role="alert" style="margin-top:16px" hidden></p>
      <div class="foot">${c ? `<button type="button" class="btn-danger-line btn-secondary" id="f-del">${icon('trash')}Delete this course</button>` : ''}<div class="btns"><button type="button" class="btn-secondary" id="f-no">Cancel</button><button type="submit" class="btn-primary">${c ? 'Save details' : 'Add the course'}</button></div></div>`;
    d.showModal(); $('#f-code').focus();
  },
  error(t) { const e = $('#f-err'); e.hidden = !t; e.textContent = t || ''; },
  async workbook(file) {
    this.error(''); this.book = null; $('#f-file').textContent = 'Reading…';
    try { const b = await openFile(file); if (!X.isLegacy(b)) throw new Error('This is not the ABET workbook. It needs the sheets Class List, Grades and CLO_Results.'); const l = X.legacy(b); this.book = l; $('#f-file').textContent = `${file.name}: ${many(l.data.students.length, 'student')}, ${many(l.data.clos.length, 'course learning outcome')}`;
      if (!$('#f-code').value) $('#f-code').value = l.code; if (l.year) { this.year = l.year; $('#f-year').textContent = l.year; } $(`#dlg [name=sem][value=${l.semester}]`).checked = true; }
    catch (e) { $('#f-file').textContent = ''; this.error(e.message); }
  },
};
$('#dlg').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.y) { const y = C.shiftYear(Dlg.year, +b.dataset.y); if (+y.slice(0, 4) >= 2000 && +y.slice(0, 4) <= 2098) Dlg.year = y; $('#f-year').textContent = Dlg.year; }
  if (b.id === 'f-no') $('#dlg').close();
  if (b.id === 'f-pick') $('#f-book').click();
  if (b.id === 'f-del') { const c = S.course; b.disabled = true; const r = await api('cfDelete', S.token, c.id); b.disabled = false; if (!r.success) return Dlg.error(r.message); $('#dlg').close(); S.course = null; Save.reset(); location.hash = ''; toast(`${c.code} was deleted.`, { undo: async () => { await api('cfDelete', S.token, c.id, true); location.hash = '#/' + c.id; } }); }
});
$('#dlg').addEventListener('change', e => {
  if (e.target.name === 'from') { $$('#dlg .under').forEach(u => { u.hidden = !u.previousElementSibling.contains(e.target); }); Dlg.error(''); }
  if (e.target.id === 'f-book' && e.target.files[0]) Dlg.workbook(e.target.files[0]);
  if (e.target.id === 'f-code' && !$('#f-name').value) { const m = S.list.find(c => c.code === e.target.value.trim().toUpperCase()); if (m) $('#f-name').value = m.name; }
});
$('#dlg').addEventListener('input', () => Dlg.error(''));
$('#dlg-form').addEventListener('submit', async e => {
  e.preventDefault(); const v = q => $(q).value.trim(), c = { code: v('#f-code').toUpperCase(), name: v('#f-name'), section: v('#f-sec'), program: v('#f-prog'), year: Dlg.year, semester: $('#dlg [name=sem]:checked').value }; Dlg.error('');
  if (!c.code) { Dlg.error('Please enter the course code.'); $('#f-code').focus(); return; } if (!c.name) { Dlg.error('Please enter the course name.'); $('#f-name').focus(); return; }
  if (Dlg.edit) { Object.assign(S.course, c); $('#dlg').close(); touch(); shell(); paintSteps(); paint(); return; }
  const from = $('#dlg [name=from]:checked').value; if (from === 'book' && !Dlg.book) { Dlg.error('Please choose the workbook first.'); return; }
  const b = $('#dlg-form [type=submit]'); b.disabled = true; const r = await api('cfCreate', S.token, c, from === 'book' ? Dlg.book.data : C.blank(), from === 'copy' ? +$('#f-copy').value : null); b.disabled = false;
  if (r.expired) { $('#dlg').close(); showLogin('Your session has ended. Please sign in again.'); return; } if (!r.success) { Dlg.error(r.message); return; }
  $('#dlg').close(); location.hash = '#/' + r.course.id;
});

// ══ The course page ═══════════════════════════════════════════════════════
function shell() {
  const c = S.course; document.title = `${c.code} — Course File Evaluation`;
  $('#main').innerHTML = `<div class="c-top"><div><a class="btn-text back" href="${viewing() && S.term ? `#/all/${S.term.year}/${S.term.semester}` : '#'}">${icon('back')}${viewing() ? 'All courses' : 'My courses'}</a><h1>${esc(c.code)} ${esc(c.name)}</h1><p>${viewing() ? esc(c.instructor) + ', ' : ''}${c.semester} ${c.year}${c.section ? ', ' + esc(c.section) : ''}</p></div>${viewing() ? '<p class="only">You can read this course. Only its instructor can change it.</p></div>' : `<div class="btns"><span class="save" id="save" role="status"></span><button type="button" class="btn-secondary" data-do="edit">${icon('edit')}Course details</button></div></div>`}
    <div class="msg warn" id="banner" role="alert" style="margin-bottom:18px" hidden></div><nav class="steps panel${viewing() ? ' two-steps' : ''}" id="steps" aria-label="Steps"></nav><div id="step"></div>`; Save.show(); banner();
}
function paintSteps() {
  const nav = $('#steps'); if (!nav) return; const d = D(), r = C.results(d), n = r.students.length, linked = d.clos.filter(c => Object.values(d.links).some(l => l.includes(c.id))).length;
  const say = { students: [n ? many(n, 'student') : 'Add the class', n > 0], assessments: [d.assess.length ? many(d.assess.length, 'assessment') + ', 100%' : 'Set the weights', d.assess.length > 0],
    outcomes: [d.clos.length ? `${linked} of ${d.clos.length} CLOs linked` : 'Choose ABET outcomes', d.clos.length > 0 && linked === d.clos.length && d.outcomes.length > 0], grades: [r.cells ? Math.floor(r.share * 100) + '% filled' : viewing() ? 'Not set up yet' : 'Type or upload', r.complete && r.share >= .9], report: ['Word or PDF', false] };
  nav.innerHTML = steps().map(([k, t]) => `<a href="#/${S.course.id}/${k}"${k === S.step ? ' aria-current="step"' : ''}><b>${t}${say[k][1] ? icon('ok') : ''}</b><small>${say[k][0]}</small></a>`).join('');
  const on = $('[aria-current]', nav); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - 40;
}
function paint() { const box = $('#step'); if (!box) return; box.innerHTML = Steps[S.step]() + foot(); if (S.step === 'report') preview(true); }
function foot() { const i = steps().findIndex(s => s[0] === S.step), n = steps()[i + 1]; return n ? `<div class="step-foot"><a class="btn-primary" href="#/${S.course.id}/${n[0]}">Next: ${n[1]}${icon('next')}</a></div>` : ''; }
const need = (text, step, label) => `<div class="msg"><p>${text}</p><a class="btn-secondary" style="margin-top:10px" href="#/${S.course.id}/${step}">${label}</a></div>`;

const Steps = {
  students() {
    const s = D().students, rows = Math.max(s.length + 1, 12);
    return `<div class="step-head"><div><h2 class="sec">Students</h2><p class="sub">Type them below, or copy the ID and name columns from Excel and paste them into the first cell.</p></div><div class="btns"><button type="button" class="btn-secondary" data-do="class">${icon('up')}Upload a class list</button></div></div><div id="notice"></div>
      <div class="sheet roster" data-grid="students"><table><thead><tr><th class="n">No.</th><th>Student ID</th><th>Student name</th><th><span class="vh">Remove</span></th></tr></thead><tbody>${Array.from({ length: rows }, (_, i) => rosterRow(i)).join('')}</tbody></table></div>`;
  },
  assessments() {
    const d = D();
    return `<div class="step-head"><div><h2 class="sec">How many of each?</h2><p class="sub">Choose how the course is graded this semester. You can rename each one below.</p></div></div>
      <div class="panel pad count" style="margin-bottom:20px">${C.KINDS.map(k => { const n = d.assess.filter(a => a.kind === k.id).length; return `<div class="kind"><span id="k-${k.id}"><i style="--c:var(--k-${k.id})"></i>${k.many}</span><div class="stepper" role="group" aria-labelledby="k-${k.id}"><button type="button" data-do="count" data-kind="${k.id}" data-n="${n - 1}" aria-label="One less"${n ? '' : ' disabled'}>${icon('minus')}</button><output>${n}</output><button type="button" data-do="count" data-kind="${k.id}" data-n="${n + 1}" aria-label="One more"${k.single && n || d.assess.length >= C.LIMITS.assess ? ' disabled' : ''}>${icon('plus')}</button></div></div>`; }).join('')}</div>`
      + (!d.assess.length ? '' : `<div class="step-head"><div><h2 class="sec">Marks and weights</h2><p class="sub">Change any weight and the others adjust, so the total is always 100%. Lock the ones that must not move. Split an exam into questions if you want ABET results for each question.</p></div></div>
      <div class="weigh"><div class="panel">${d.assess.map(assessRow).join('')}<div class="note-live" id="w-note" role="status">The total is 100%.</div></div><div class="panel ring" id="ring">${ring(d.assess)}</div></div>`)
      + `<details class="panel more" style="margin-top:20px"${S.open.has('rules') ? ' open' : ''} data-keep="rules"><summary>Letter grades and rounding</summary><div><label class="lbl" for="round" style="margin-top:8px">Final marks are</label><select class="in" id="round" data-set="rounding" style="max-width:340px"><option value="up"${d.rounding === 'up' ? ' selected' : ''}>rounded up to the next whole mark</option><option value="near"${d.rounding === 'near' ? ' selected' : ''}>rounded to the nearest whole mark</option><option value="none"${d.rounding === 'none' ? ' selected' : ''}>kept with one decimal</option></select>
        <p class="lbl" style="margin-top:18px">Lowest mark of each letter</p><div class="scale">${C.SCALE.slice(0, -1).map((x, i) => `<label>${x[0]}<input class="in" type="number" min="1" max="100" step="0.5" data-scale="${i}" value="${d.scale[i]}"></label>`).join('')}</div><p class="msg bad" id="scale-err" style="margin-top:12px" hidden>Each letter needs a lower mark than the one before it. The last correct values are still used.</p></div></details>`;
  },
  outcomes() {
    const d = D(), r = C.results(d), qs = C.items(d);
    const abet = `<div class="panel pad"><h2 class="sec">ABET student outcomes</h2><p class="sub">Choose every outcome this course contributes to. Most courses have more than one.</p><div class="abet">${C.ABET.map(o => `<label><input class="vh" type="checkbox" data-abet="${o.n}"${d.outcomes.includes(o.n) ? ' checked' : ''}><span class="num">${o.n}</span><span><b>${o.short}</b><small>${o.text}</small></span></label>`).join('')}</div></div>`;
    const chips = (c, k) => d.outcomes.length ? `<div class="pick" role="group" aria-label="Student outcomes of CLO ${k + 1}">${d.outcomes.map(n => `<label title="${esc(C.ABET[n - 1].short)}"><input class="vh" type="checkbox" data-clo-out="${c.id}" value="${n}"${c.outcomes.includes(n) ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div>` : '<span></span>';
    const clos = `<div class="panel pad"><h2 class="sec">Course learning outcomes</h2><p class="sub">${d.outcomes.length ? 'Write what students can do after the course, then press the numbers of the ABET outcomes it supports. You can paste a whole list at once.' : 'Write what students can do after the course. Choose the ABET outcomes above first, so you can link each one.'}</p><div style="margin-top:10px">${d.clos.map((c, i) => `<div class="clo"><b>CLO ${i + 1}</b><textarea class="in" rows="1" data-clo="${c.id}" maxlength="400" aria-label="Course learning outcome ${i + 1}" placeholder="e.g. Evaluate the stability of linear feedback systems.">${esc(c.text)}</textarea>${chips(c, i)}<button type="button" class="btn-icon del" data-do="del-clo" data-id="${c.id}" aria-label="Remove CLO ${i + 1}" title="Remove">${icon('trash')}</button></div>`).join('')}</div>
      <button type="button" class="btn-secondary" style="margin-top:14px" data-do="add-clo"${d.clos.length >= C.LIMITS.clos ? ' disabled' : ''}>${icon('plus')}Add a course learning outcome</button></div>`;
    const ind = `<details class="panel more"${d.indicators.length || S.open.has('ind') ? ' open' : ''} data-keep="ind"><summary>Look at one outcome in detail (optional)</summary><div><p class="sub">Split an ABET outcome into parts, such as 2a, 2b and 2c. The report then shows a separate table and chart for them.</p>${d.outcomes.length ? '' : '<p class="msg" style="margin-top:12px">Choose the ABET outcomes above first.</p>'}
      <div style="margin-top:8px">${r.indicators.map(i => `<div class="clo"><b>${i.code}</b><textarea class="in" rows="1" data-ind="${i.goal.id}" maxlength="400" aria-label="Part ${i.code}">${esc(i.goal.text)}</textarea><div class="pick" role="group" aria-label="Outcome of part ${i.code}">${d.outcomes.map(n => `<label><input class="vh" type="radio" name="o-${i.goal.id}" data-ind-out="${i.goal.id}" value="${n}"${i.goal.outcome === n ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div><button type="button" class="btn-icon del" data-do="del-ind" data-id="${i.goal.id}" aria-label="Remove part ${i.code}" title="Remove">${icon('trash')}</button></div>`).join('')}</div>
      <button type="button" class="btn-secondary" style="margin-top:14px" data-do="add-ind"${d.outcomes.length && d.indicators.length < C.LIMITS.indicators ? '' : ' disabled'}>${icon('plus')}Add a part</button></div></details>`;
    const goals = [...r.clos.map((c, i) => ({ c, tag: 'CLO ' + (i + 1) })), ...r.indicators.map(c => ({ c, tag: c.code }))];
    const table = !goals.length ? '' : `<div class="panel pad"><h2 class="sec">Which grades measure each outcome?</h2><p class="sub">Tick the exams, questions and projects that test each outcome. The result is the share of students who scored 70/100 or better on them.</p>`
      + (!qs.length ? `<div style="margin-top:14px">${need('Add the exams, quizzes and projects first.', 'assessments', 'Go to Assessments')}</div>` : `<div class="sheet links" style="margin-top:14px"><table><thead><tr><th rowspan="2">Outcome</th>${d.assess.map(a => `<th colspan="${a.items.length}"${a.items.length === 1 ? ' rowspan="2"' : ''}>${esc(a.name)}</th>`).join('')}<th rowspan="2">Result</th></tr><tr>${d.assess.filter(a => a.items.length > 1).flatMap(a => a.items.map(i => `<th>${esc(i.name)}</th>`)).join('')}</tr></thead>
        <tbody>${goals.map(g => `<tr><th scope="row"><b>${g.tag}</b> <span data-text="${g.c.goal.id}">${esc(g.c.goal.text || 'Not written yet')}</span></th>${qs.map(q => `<td><label title="${esc(g.tag + ', ' + q.label)}"><input type="checkbox" data-link="${g.c.goal.id}" data-q="${q.id}" aria-label="${esc(g.tag + ', ' + q.label)}"${(d.links[q.id] || []).includes(g.c.goal.id) ? ' checked' : ''}></label></td>`).join('')}<td class="res" data-res="${g.c.goal.id}">${R.pc(g.c.pct)}</td></tr>`).join('')}</tbody></table></div>`) + '</div>';
    return `<div class="stack">${abet}${clos}${ind}${table}</div>`;
  },
  grades() {
    if (viewing()) return seeGrades();
    const d = D(); if (!d.assess.length) return need('Set the exams, quizzes and projects first. They become the columns of the grade sheet.', 'assessments', 'Go to Assessments');
    const empty = !d.students.some(s => s.sid || s.name.trim());
    return `<div class="tools panel"><div class="tool"><h3>Fill it in Excel or Google Sheets</h3><p>${empty ? 'The sheet has empty rows for the student names.' : 'The sheet has your students, the full marks, and formulas that work out the final marks.'}</p><button type="button" class="btn-primary" data-do="sheet">${icon('down')}Download the grade sheet</button></div>
      <div class="tool"><h3>Start a new Google Sheet</h3><p>Copies the same sheet and opens Google Sheets. Click the first cell, A1, and press Ctrl+V.</p><button type="button" class="btn-secondary" data-do="gsheet">${icon('copy')}Copy and open Google Sheets</button></div>
      <div class="tool"><h3>Upload the filled sheet</h3><p>Excel (.xlsx, .xlsm) or CSV. In Google Sheets, choose File, Download, Microsoft Excel first.</p><button type="button" class="btn-secondary" data-do="upload">${icon('up')}Upload grades</button></div></div>
      <div id="notice"></div>` + (empty ? need('To type the grades here, add the students first. You can also upload a filled sheet that has their names.', 'students', 'Go to Students') : `<div class="step-head" style="margin-bottom:12px"><div><h2 class="sec">Grades</h2><p class="sub" id="g-note"></p></div></div>${gradeTable()}`);
  },
  report() {
    if (viewing()) return `<div class="panel pad see"><div><h2 class="sec">Course assessment report</h2><div id="todo"></div></div><div class="btns"><button type="button" class="btn-primary" data-do="word">${icon('word')}Download Word</button><button type="button" class="btn-secondary" data-do="pdf">${icon('print')}Print or save as PDF</button></div></div><div id="paper" class="alone"></div>`;
    const n = D().notes, area = (k, label, hint, wand) => `<div class="f"><div><label for="n-${k}">${label}</label>${wand ? `<button type="button" class="btn-text" data-do="suggest" data-k="${k}">${icon('wand')}Write from results</button>` : ''}</div><textarea class="in" id="n-${k}" data-note="${k}" maxlength="8000" placeholder="${hint}">${esc(n[k])}</textarea></div>`;
    return `<div class="rep"><div class="rep-side"><div class="panel pad"><h2 class="sec">Course assessment report</h2><div id="todo"></div><div class="btns" style="margin-top:14px"><button type="button" class="btn-primary" data-do="word">${icon('word')}Download Word</button><button type="button" class="btn-secondary" data-do="pdf">${icon('print')}Print or save as PDF</button></div></div>
      <div class="panel pad"><h2 class="sec">Your comments</h2><p class="sub">One point per line. Anything left empty is not printed.</p><div class="f"><div><label for="n-date">Report date</label></div><input class="in" type="date" id="n-date" data-note="date" value="${esc(n.date)}" style="max-width:190px"></div>
      ${area('evidence', 'Evidence', 'e.g. Exam 1, Q3: design a system with a settling time of 3.9 seconds.')}${area('strengths', 'Strengths', 'What most students can do well', 1)}${area('deficient', 'Deficient outcomes', 'Outcomes below level 3', 1)}${area('insights', 'Insights', 'What the results show', 1)}${area('actions', 'Recommended actions', 'What to change next time', 1)}</div></div>
      <div id="paper"></div></div>`;
  },
};

// ── Students ──
function rosterRow(i) { const s = D().students[i] || { sid: '', name: '' }, twice = s.sid && D().students.some((o, k) => k !== i && o.sid === s.sid);
  return `<tr><th class="n" scope="row">${i + 1}</th><td><input data-r="${i}" data-c="0" value="${esc(s.sid)}" maxlength="20" inputmode="numeric" autocomplete="off" aria-label="Student ID, row ${i + 1}"${twice ? ' aria-invalid="true" title="This ID is in the list twice"' : ''}></td><td><input data-r="${i}" data-c="1" value="${esc(s.name)}" maxlength="120" autocomplete="off" aria-label="Student name, row ${i + 1}"></td><td>${s.sid || s.name ? `<button type="button" class="btn-icon del" data-do="del-stu" data-r="${i}" aria-label="Remove ${esc(s.name || s.sid)}" title="Remove">${icon('trash')}</button>` : ''}</td></tr>`; }
function studentAt(r) { const s = D().students; while (s.length <= r) s.push({ id: C.uid('s'), sid: '', name: '', extra: 0 }); return s[r]; }

// ── Assessments ──
function assessRow(a) {
  const n = a.items.length, k = esc(a.id), nm = esc(a.name);
  return `<div class="a-row" data-a="${k}"><div class="cell c-name"><label for="nm-${k}"><i class="dot" style="--c:var(--k-${a.kind})"></i>Name</label><input class="in" id="nm-${k}" data-aname="${k}" maxlength="60" value="${nm}"></div>
    <div class="cell c-max"><label for="mx-${k}">Out of</label><input class="in" id="mx-${k}" type="number" min="1" max="1000" step="any" data-amax="${k}" value="${C.maxOf(a)}"${n > 1 ? ' readonly title="The sum of its questions"' : ''}></div>
    <div class="cell c-qs"><span id="q-${k}">Questions</span><div class="stepper" role="group" aria-labelledby="q-${k}"><button type="button" data-do="qs" data-id="${k}" data-n="${n - 1}" aria-label="One question less in ${nm}"${n < 2 ? ' disabled' : ''}>${icon('minus')}</button><output style="min-width:58px;font-size:${n > 1 ? 16 : 14}px">${n > 1 ? n : 'not split'}</output><button type="button" data-do="qs" data-id="${k}" data-n="${n + 1}" aria-label="One question more in ${nm}"${n >= C.LIMITS.items ? ' disabled' : ''}>${icon('plus')}</button></div></div>
    <div class="cell c-w"><span>Weight</span><div class="share"><input type="range" min="0" max="100" step="1" data-w="${k}" value="${a.weight}" aria-label="Weight of ${nm}"><input class="in" type="number" min="0" max="100" step="0.5" data-wn="${k}" value="${a.weight}" aria-label="Weight of ${nm}, percent"><span>%</span><button type="button" class="btn-icon lock" data-do="lock" data-id="${k}" aria-pressed="${a.lock}" aria-label="Lock the weight of ${nm}" title="${a.lock ? 'Locked. Press to let it move' : 'Lock this weight'}">${icon(a.lock ? 'lock' : 'open')}</button></div></div>
    <button type="button" class="btn-icon del c-del" data-do="del-a" data-id="${k}" aria-label="Remove ${nm}" title="Remove">${icon('trash')}</button>
    ${n > 1 ? `<div class="qs">${a.items.map((i, j) => `<div class="q"><span>Question</span><span>Marks</span><input class="in" data-qname="${i.id}" maxlength="30" value="${esc(i.name)}" aria-label="Name of question ${j + 1} of ${nm}"><input class="in" type="number" min="0" max="1000" step="any" data-qmax="${i.id}" value="${i.max}" aria-label="Marks of question ${j + 1} of ${nm}"></div>`).join('')}</div>` : ''}</div>`;
}
function ring(list) {
  const cx = 130, r0 = 72, r1 = 104, P = (r, t) => [cx + r * Math.sin(t), cx - r * Math.cos(t)].map(v => v.toFixed(2)).join(' '), gap = r => 1.2 / r; let at = 0, s = '';
  const on = list.filter(a => a.weight > 0);
  on.forEach(a => { const t0 = at, t1 = at += a.weight / 100 * 2 * Math.PI, big = t1 - t0 > Math.PI ? 1 : 0, say = `<title>${esc(a.name)}, ${a.weight}%</title>`;
    if (on.length === 1) s += `<path data-seg="${a.id}" fill="var(--k-${a.kind})" fill-rule="evenodd" d="M${cx} ${cx - r1}a${r1} ${r1} 0 1 1-.01 0ZM${cx} ${cx - r0}a${r0} ${r0} 0 1 0 .01 0Z">${say}</path>`;
    else s += `<path data-seg="${a.id}" fill="var(--k-${a.kind})" d="M${P(r1, t0 + gap(r1))}A${r1} ${r1} 0 ${big} 1 ${P(r1, Math.max(t0 + gap(r1), t1 - gap(r1)))}L${P(r0, Math.max(t0 + gap(r0), t1 - gap(r0)))}A${r0} ${r0} 0 ${big} 0 ${P(r0, t0 + gap(r0))}Z">${say}</path>`;
    if (a.weight >= 5 && on.length > 1) { const m = (t0 + t1) / 2; s += `<text x="${(cx + 118 * Math.sin(m)).toFixed(1)}" y="${(cx - 118 * Math.cos(m) + 4.5).toFixed(1)}">${a.weight}</text>`; } });
  return `<svg viewBox="0 0 260 260" role="img" aria-label="Weights: ${esc(list.map(a => a.name + ' ' + a.weight + '%').join(', '))}">${s}<text class="big" x="${cx}" y="${cx + 8}">100%</text><text class="lab" x="${cx}" y="${cx + 29}">${many(list.length, 'assessment')}</text></svg>`;
}
function setWeight(id, v, from) {
  const d = D(), i = d.assess.findIndex(a => a.id === id), before = d.assess.map(a => a.weight), note = C.settle(d.assess, i, v); d.assess[i].set = true;
  d.assess.forEach(a => { $$(`[data-w="${a.id}"],[data-wn="${a.id}"]`).forEach(e => { if (e !== from || note) e.value = a.weight; }); }); $('#ring').innerHTML = ring(d.assess);
  const moved = d.assess.filter((a, k) => k !== i && a.weight !== before[k]).map(a => `${a.name} ${a.weight}%`), me = d.assess[i];
  $('#w-note').textContent = note === 'alone' ? (d.assess.length === 1 ? 'It is the only assessment, so it stays at 100%.' : `The others are locked, so ${me.name} stays at ${me.weight}%. Unlock one to change it.`) : (note === 'full' ? `${me.name} can take up to ${me.weight}%, because the others are locked. ` : '') + (moved.length ? `The total is 100%. Adjusted: ${R.and(moved)}.` : 'The total is 100%.');
  touch();
}

// ── Grades ──
function gradeTable() {
  const d = D(), qs = C.items(d), split = d.assess.some(a => a.items.length > 1), first = new Set(d.assess.map(a => a.items[0].id)), rows = d.students.map((s, i) => [s, i]).filter(x => x[0].sid || x[0].name.trim());
  const deep = split ? 3 : 2; // a row for the question names only if something is split into questions
  return `<div class="sheet grades${split ? '' : ' flat'}" data-grid="grades"><table><thead><tr><th class="who" rowspan="${deep}">Student</th>${d.assess.map(a => `<th class="first" colspan="${a.items.length}"${split && a.items.length === 1 ? ' rowspan="2"' : ''}>${esc(a.name)}${a.items.length === 1 ? '<br>' : ' '}<span class="wt">${a.weight}%</span></th>`).join('')}<th class="first" rowspan="${deep}">Extra<br>points</th><th rowspan="${deep}">Final<br>mark</th><th rowspan="${deep}">Letter</th></tr>
    ${split ? '<tr>' + d.assess.filter(a => a.items.length > 1).flatMap(a => a.items.map((i, k) => `<th class="${k ? '' : 'first'}">${esc(i.name)}</th>`)).join('') + '</tr>' : ''}<tr class="outof">${qs.map(q => `<th class="${first.has(q.id) ? 'first' : ''}">/ ${q.max}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([s, i], r) => `<tr data-s="${s.id}"><th class="who" scope="row" title="${esc(s.name + ' ' + s.sid)}">${esc(s.name || s.sid)}</th>${qs.map((q, c) => { const v = (d.marks[s.id] || {})[q.id]; return `<td class="${first.has(q.id) ? 'first' : ''}"><input data-r="${r}" data-c="${c}" data-m="${q.id}" inputmode="decimal" autocomplete="off" maxlength="7" value="${v === undefined ? '' : v}" aria-label="${esc((s.name || s.sid) + ', ' + q.label)}"></td>`; }).join('')}<td class="first"><input data-r="${r}" data-c="${qs.length}" data-extra inputmode="decimal" autocomplete="off" maxlength="5" value="${s.extra || ''}" aria-label="${esc((s.name || s.sid) + ', extra points')}"></td><td class="fin" data-f></td><td class="fin" data-l></td></tr>`).join('')}</tbody>
    <tfoot><tr><th class="who" scope="row">Average</th>${qs.map(q => `<td data-avg="${q.id}"></td>`).join('')}<td></td><td data-avg="final"></td><td></td></tr></tfoot></table></div>`;
}
function seeGrades() {
  const d = D(); if (!d.assess.length) return '<p class="msg">The instructor has not set the exams, quizzes and projects yet.</p>'; if (!d.students.some(s => s.sid || s.name.trim())) return '<p class="msg">The instructor has not added the students yet.</p>';
  return `<div class="step-head" style="margin-bottom:12px"><div><h2 class="sec">Grades</h2><p class="sub" id="g-note"></p></div><button type="button" class="btn-secondary" data-do="sheet">${icon('down')}Download the grade sheet</button></div>${gradeTable()}`;
}
let sumTimer = 0;
function sums() {
  const box = $('.grades'); if (!box) return; const d = D(), r = C.results(d), by = new Map(r.students.map(x => [x.s.id, x])), qs = C.items(d), max = new Map(qs.map(q => [q.id, q.max]));
  $$('tbody tr', box).forEach(tr => { const x = by.get(tr.dataset.s); if (!x) return; $('[data-f]', tr).textContent = x.final === null ? '–' : x.final; $('[data-l]', tr).textContent = x.letter || '–'; });
  qs.forEach(q => { const v = r.students.map(x => (d.marks[x.s.id] || {})[q.id]).filter(C.isNum); $(`[data-avg="${q.id}"]`, box).textContent = v.length ? R.f1(C.sum(v) / v.length) : ''; }); $('[data-avg="final"]', box).textContent = r.n ? R.f1(r.finals.mean) : '';
  $$('input[data-m]', box).forEach(e => { const bad = e.value.trim() !== '' && (num(e.value) === null || num(e.value) > max.get(e.dataset.m)); if (bad) { e.setAttribute('aria-invalid', 'true'); e.title = num(e.value) === null ? 'This is not a number, so it is not counted' : 'Higher than the full mark, ' + max.get(e.dataset.m); } else if (e.hasAttribute('aria-invalid')) { e.removeAttribute('aria-invalid'); e.title = ''; } });
  const n = $('#g-note'); if (n) n.textContent = (r.over.length ? `${many(r.over.length, 'grade is', 'grades are')} higher than the full mark. ` : '') + (!r.n ? viewing() ? 'No grades are filled in yet.' : 'Type a grade and press Enter to go to the next student. You can also paste a block copied from Excel.' : r.complete ? `Average ${R.f1(r.finals.mean)}, ${Math.round(r.passRate)}% passed. An empty cell counts as zero.` : `${r.weight}% of the course is graded so far, so the final marks are worked out from that part only.`);
}
const num = v => { const t = String(v).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? C.tidy(+t, 3) : null; };
function setGrade(sid, q, v) { const m = D().marks, n = num(v); if (n === null) { if (m[sid]) { delete m[sid][q]; if (!Object.keys(m[sid]).length) delete m[sid]; } } else (m[sid] = m[sid] || {})[q] = n; }
function setExtra(sid, v) { const s = D().students.find(x => x.id === sid), n = Number(String(v).trim().replace(',', '.')); s.extra = isFinite(n) ? Math.max(-100, Math.min(100, C.tidy(n))) : 0; }

// ══ Files ═════════════════════════════════════════════════════════════════
async function openFile(file) {
  if (file.size > 15e6) throw new Error('This file is larger than 15 MB.'); const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] === 0xD0 && b[1] === 0xCF) throw new Error('This is an old Excel file or it has a password. Open it in Excel and save it as .xlsx without a password, then upload it again.');
  if (b[0] === 0x50 && b[1] === 0x4B) { try { return await Office.readXlsx(b); } catch (e) { throw new Error('This file is not an Excel workbook, or it is damaged.'); } }
  if (/\.xls[xm]$/i.test(file.name)) throw new Error('This file is not an Excel workbook, or it is damaged.');
  if (/\.(pdf|docx?|png|jpe?g)$/i.test(file.name)) throw new Error('Please choose an Excel (.xlsx, .xlsm) or CSV file.');
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('windows-1256').decode(b); } return [{ name: file.name, rows: Office.readCsv(t) }];
}
function chooseFile() { return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xlsm,.csv,.tsv,.txt'; i.onchange = () => ok(i.files[0]); i.click(); }); }
function download(bytes, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
const fileName = (what, ext) => [S.course.code, S.course.section, S.course.semester, S.course.year, what].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, '-') + ext;
async function bring(file, grades) {
  if (!file) return; const box = $('#notice');
  try { const book = await openFile(file); review(X.isLegacy(book) ? { error: 'This is the ABET workbook. To bring it in, go to My courses, press Add a course and choose “The ABET workbook I filled”.' } : X.best(book, D(), grades), grades, file.name); }
  catch (e) { S.pending = null; box.innerHTML = `<div class="msg bad" role="alert" style="margin-bottom:18px">${esc(e.message)}</div>`; }
}
// Shows what a file would change, and waits for the instructor to agree
function review(r, grades, from) {
  const box = $('#notice'); S.pending = null;
  if (r.error) { box.innerHTML = `<div class="msg bad" role="alert" style="margin-bottom:18px">${esc(r.error)}</div>`; return; }
  if (grades && !r.grades && !r.added) { box.innerHTML = `<div class="msg warn" role="alert" style="margin-bottom:18px">${r.cols.length ? 'The headings match, but there are no grades in this file yet.' : 'No grade column matches this course. Download the grade sheet from here and fill that one, or give the columns the same names as your assessments.'}</div>`; return; }
  S.pending = { r, grades }; const few = (a, f) => a.slice(0, 4).map(f).join(', ') + (a.length > 4 ? ` and ${a.length - 4} more` : ''), li = [], w = t => li.push(`<li class="w">${esc(t)}</li>`), ok = t => li.push(`<li>${esc(t)}</li>`);
  if (r.matched) ok(`${many(r.matched, 'student')} already in this course`); if (r.added) ok(`${many(r.added, 'new student')} will be added`); if (grades && r.grades) ok(`${many(r.grades, 'grade')} will be filled in` + (r.changed ? `, ${r.changed} of them replacing a different grade` : ''));
  if (grades && r.missing.length && r.cols.length) ok(`Not in the file, so left as they are: ${few(r.missing, x => x)}`); if (r.over.length) w(`Higher than the full mark: ${few(r.over, x => `${x.who}, ${x.q}: ${x.v} out of ${x.max}`)}`); if (r.bad.length) w(`Not numbers, so left out: ${few(r.bad, x => `${x.who}, ${x.q}: “${x.v}”`)}`);
  if (r.maxDiff.length && grades) w(`Different full marks: ${few(r.maxDiff, x => `${x.q} is out of ${x.sheet} in the file and ${x.here} here`)}`); if (r.unknown.length && grades) w(`Columns that do not match an assessment, so not used: ${few(r.unknown, x => x)}`); if (r.twice.length) w(`Written twice, only the first is used: ${few(r.twice, x => x)}`);
  box.innerHTML = `<div class="panel preview" tabindex="-1"><h3 class="sec">${from ? 'Check before filling in: ' + esc(from) : 'Check before filling in'}</h3><ul>${li.join('')}</ul><div class="btns"><button type="button" class="btn-primary" data-do="apply">${grades && r.grades ? 'Fill in the grades' : 'Add the students'}</button><button type="button" class="btn-secondary" data-do="drop">Cancel</button></div></div>`; $('.preview', box).focus({ preventScroll: true }); box.scrollIntoView({ block: 'nearest' });
}

// ══ The report ════════════════════════════════════════════════════════════
const full = () => Object.assign({}, S.course, { instructor: viewing() ? S.course.instructor : S.me.name }); let prevTimer = 0;
function preview(now) {
  clearTimeout(prevTimer); prevTimer = setTimeout(() => { const box = $('#paper'); if (!box) return; const rep = R.blocks(full()); box.innerHTML = `<div class="paper report">${R.html(rep)}</div>`; todo(rep.results); }, now ? 0 : 350);
}
function todo(r) {
  const d = D(), go = (t, s) => `<li>${icon('warn')}<span>${t}${viewing() ? '' : ` <a href="#/${S.course.id}/${s}">Open</a>`}</span></li>`, l = [], names = a => R.and(a.length > 3 ? [...a.slice(0, 3), `${a.length - 3} more`] : a);
  if (!r.students.length) l.push(go('There are no students yet.', 'students')); if (!d.assess.length) l.push(go('There are no assessments yet.', 'assessments')); if (!d.outcomes.length) l.push(go('No ABET outcomes are chosen.', 'outcomes')); if (!d.clos.length) l.push(go('No course learning outcomes are written.', 'outcomes'));
  const wait = r.parts.filter(p => !p.live).map(p => esc(p.a.name)); if (r.n && wait.length) l.push(go(`No grades yet in ${names(wait)}.`, 'grades')); if (!r.n && r.students.length && d.assess.length) l.push(go('No grades are filled in yet.', 'grades'));
  const none = r.students.filter(x => !x.any).length; if (none && r.n) l.push(go(`${many(none, 'student has', 'students have')} no grades and ${none === 1 ? 'is' : 'are'} not counted.`, 'grades')); if (r.over.length) l.push(go(`${many(r.over.length, 'grade is', 'grades are')} higher than the full mark.`, 'grades'));
  const loose = r.clos.map((c, i) => [c, i + 1]); const a = loose.filter(x => !x[0].linked.length).map(x => 'CLO ' + x[1]), b = loose.filter(x => !x[0].goal.outcomes.length).map(x => 'CLO ' + x[1]), o = r.outcomes.filter(x => !x.clos.length).map(x => String(x.n));
  if (a.length) l.push(go(`${names(a)} ${a.length > 1 ? 'are' : 'is'} not linked to any grade.`, 'outcomes')); if (b.length && d.outcomes.length) l.push(go(`${names(b)} ${b.length > 1 ? 'have' : 'has'} no ABET outcome.`, 'outcomes')); if (o.length && d.clos.length) l.push(go(`No course learning outcome supports ABET outcome ${names(o)}.`, 'outcomes'));
  $('#todo').innerHTML = l.length ? `<p class="sub" style="margin-bottom:6px">${viewing() ? 'The instructor still has to complete:' : 'You can download it any time. Still open:'}</p><ul class="todo">${l.join('')}</ul>` : `<p class="sub">Everything the report needs is filled in.</p>`;
}
async function png(svg) { const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); const c = document.createElement('canvas'); c.width = i.width * 2.5; c.height = i.height * 2.5; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer()); }
async function word() {
  const c = full(), rep = R.blocks(c), pics = {}, l = await fetch('/assets/logo_meeting_report.png'); if (!l.ok) throw new Error('logo'); pics.logo = new Uint8Array(await l.arrayBuffer());
  for (const k of Object.keys(rep.figs)) pics[k] = await png(rep.figs[k]);
  download(await Office.writeDocx({ title: rep.title, author: c.instructor, header: rep.header, blocks: R.forWord(rep), png: pics }), fileName('Course Assessment Report', '.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
function paper() {
  const rep = R.blocks(full()), css = s => '"' + s.replace(/["\\\n<]/g, ' ') + '"', old = document.title;
  $('#print-foot').textContent = `@page { @bottom-left { content: ${css(rep.header)}; font: 9pt Calibri, Arial, sans-serif; color: #56677e; } @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 9pt Calibri, Arial, sans-serif; color: #56677e; } } @page :first { @bottom-left { content: none; } @bottom-right { content: none; } }`;
  $('#report-print').innerHTML = `<div class="report">${R.html(rep)}</div>`; document.title = fileName('Course Assessment Report', '');
  const go = () => { window.print(); document.title = old; }, im = $('#report-print img'); im.complete ? go() : im.decode().then(go, go);
}

// ══ Everything that can be pressed ════════════════════════════════════════
const Do = {
  add: b => Dlg.open({ year: b.dataset.year, sem: b.dataset.sem }), edit: () => Dlg.open({ edit: true }), again: () => route(),
  async restore(b) { const r = await api('cfDelete', S.token, +b.dataset.id, true); if (r.success) courses(); else toast(r.message, { bad: true }); },
  reload() { const id = S.course.id; Save.reset(); S.course = null; route(); }, force() { Save.dirty = true; Save.now(true); },
  'del-stu'(b) { const s = D().students[+b.dataset.r]; removing(`${s.name || s.sid} was removed.`, () => { D().students.splice(+b.dataset.r, 1); delete D().marks[s.id]; }); },
  async class() { bring(await chooseFile(), false); },
  count(b) { const k = b.dataset.kind, n = +b.dataset.n, have = D().assess.filter(a => a.kind === k); if (n < have.length) { const a = have[have.length - 1]; removing(`${a.name} was removed. The weights still total 100%.`, () => C.setCount(D(), k, n)); } else { C.setCount(D(), k, n); touch(); paint(); } $$(`[data-do=count][data-kind=${k}]`).find(x => !x.disabled && (+x.dataset.n > n) === (n >= have.length))?.focus(); },
  'del-a'(b) { const a = D().assess.find(x => x.id === b.dataset.id); removing(`${a.name} was removed. The weights still total 100%.`, () => C.removeAssess(D(), a.id)); },
  qs(b) { const a = D().assess.find(x => x.id === b.dataset.id), n = +b.dataset.n, less = n < a.items.length, up = !less, lost = less && a.items.slice(n).some(i => Object.values(D().marks).some(m => C.isNum(m[i.id]))), run = () => C.setQuestions(D(), a, n); if (lost) removing(`The last question of ${a.name} and its grades were removed.`, run); else { run(); touch(); paint(); } $$(`[data-do=qs][data-id="${a.id}"]`)[up ? 1 : 0]?.focus(); },
  lock(b) { const a = D().assess.find(x => x.id === b.dataset.id); a.lock = !a.lock; b.setAttribute('aria-pressed', a.lock); b.innerHTML = icon(a.lock ? 'lock' : 'open'); b.title = a.lock ? 'Locked. Press to let it move' : 'Lock this weight'; $('#w-note').textContent = a.lock ? `${a.name} stays at ${a.weight}%.` : `${a.name} can move again.`; touch(); },
  'add-clo'() { D().clos.push({ id: C.uid('c'), text: '', outcomes: D().outcomes.length === 1 ? [...D().outcomes] : [] }); touch(); paint(); $$('[data-clo]').pop().focus(); },
  'del-clo'(b) { const i = D().clos.findIndex(c => c.id === b.dataset.id); removing(`CLO ${i + 1} was removed.`, () => { D().clos.splice(i, 1); unlink(b.dataset.id); }); },
  'add-ind'() { const last = D().indicators[D().indicators.length - 1]; S.open.add('ind'); D().indicators.push({ id: C.uid('k'), outcome: last ? last.outcome : D().outcomes[0], text: '' }); touch(); paint(); $$('[data-ind]').pop().focus(); },
  'del-ind'(b) { removing('The part was removed.', () => { D().indicators = D().indicators.filter(c => c.id !== b.dataset.id); unlink(b.dataset.id); }); },
  async sheet() { download(await Office.writeXlsx(X.build(S.course)), fileName('Grades', '.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast('The grade sheet is in your downloads. It opens in Excel, and in Google Sheets with File, Import.'); },
  async gsheet() { const t = X.asText(S.course); if (!await copyText(t)) { toast('The browser did not allow copying. Download the grade sheet instead and open it in Google Sheets.', { bad: true }); return; } window.open('https://sheets.new', '_blank', 'noopener'); toast('Copied. In the new Google Sheet, click cell A1 and press Ctrl+V.'); },
  async upload() { bring(await chooseFile(), true); },
  apply() { const p = S.pending; if (!p) return; S.pending = null; const c = S.course, before = JSON.stringify(c.data); X.apply(p.r, c.data); touch(); paint(); if (S.step === 'grades') sums(); toast(p.grades && p.r.grades ? `${many(p.r.grades, 'grade')} filled in.` : 'The students were added.', { undo: () => { if (S.course !== c) return; c.data = JSON.parse(before); touch(); paint(); } }); },
  drop() { S.pending = null; $('#notice').innerHTML = ''; },
  suggest(b) { const k = b.dataset.k, t = R.suggest(full(), k); if (!t) { toast(k === 'actions' && C.results(D()).clos.some(c => c.level) ? 'Every outcome reached level 3 or 4, so there is nothing to suggest here.' : 'There are no results to write from yet.'); return; } const e = $('#n-' + k), old = e.value; const put = v => { e.value = v; D().notes[k] = v; touch(); preview(); }; put(t); toast('Written from the results. Please read it and edit it.', old.trim() ? { undo: () => { if ($('#n-' + k)) put(old); } } : {}); },
  async word(b) { b.disabled = true; try { await word(); toast('The Word report is in your downloads.'); } catch (e) { console.error(e); toast('The Word file could not be made. Please try again.', { bad: true }); } b.disabled = false; },
  pdf: () => paper(),
};
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* not allowed: use the older way */ }
  const a = document.createElement('textarea'); a.value = t; a.className = 'vh'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* told to the user below */ } a.remove(); return ok;
}
function unlink(goal) { const l = D().links; Object.keys(l).forEach(q => { l[q] = l[q].filter(g => g !== goal); if (!l[q].length) delete l[q]; }); }
$('#main').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled && (!viewing() || ['sheet', 'word', 'pdf'].includes(b.dataset.do))) Do[b.dataset.do](b); });
$('#main').addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.keep; if (k) S.open[e.target.open ? 'add' : 'delete'](k); }, true);

$('#main').addEventListener('input', e => {
  if (e.target.id === 'find') { S.find = e.target.value; found(); return; }
  const t = e.target, d = S.course && !viewing() && D(), v = t.value; if (!d) return; const g = t.dataset;
  if (g.r !== undefined && t.closest('.roster')) { const s = studentAt(+g.r); s[g.c === '0' ? 'sid' : 'name'] = g.c === '0' ? v.trim() : v; touch(); if (+g.r >= $$('.roster tbody tr').length - 1) $('.roster tbody').insertAdjacentHTML('beforeend', rosterRow(+g.r + 1)); return; }
  if (g.m || g.extra !== undefined && t.closest('.grades')) { const id = t.closest('tr').dataset.s; g.m ? setGrade(id, g.m, v) : setExtra(id, v); if (undoing) hideToast(); Save.soon(); clearTimeout(sumTimer); sumTimer = setTimeout(() => { sums(); paintSteps(); }, 120); return; }
  if (g.w) { setWeight(g.w, +v, t); return; } if (g.wn && v !== '') { setWeight(g.wn, +v, t); return; }
  const a = g.aname || g.amax ? d.assess.find(x => x.id === (g.aname || g.amax)) : null;
  if (g.aname) { a.name = v; touch(); return; } if (g.amax && +v > 0) { a.items[0].max = +v; touch(); return; }
  if (g.qname || g.qmax) { const as = d.assess.find(x => x.items.some(i => i.id === (g.qname || g.qmax))), i = as.items.find(x => x.id === (g.qname || g.qmax)); if (g.qname) i.name = v; else { i.max = Math.max(0, +v || 0); $(`[data-amax="${as.id}"]`).value = C.maxOf(as); } touch(); return; }
  if (g.scale) { const s = $$('[data-scale]').map(x => +x.value), good = s.every((x, i) => x > 0 && x <= 100 && (!i || x < s[i - 1])); $('#scale-err').hidden = good; if (good) { d.scale = [...s, 0]; touch(); } return; }
  if (g.clo || g.ind) { const c = (g.clo ? d.clos : d.indicators).find(x => x.id === (g.clo || g.ind)); c.text = v.replace(/\s*\n\s*/g, ' '); const s = $(`[data-text="${c.id}"]`); if (s) s.textContent = c.text || 'Not written yet'; touch(); return; }
  if (g.note) { d.notes[g.note] = v; touch(); preview(); }
});
$('#main').addEventListener('change', e => {
  if (e.target.dataset.prog !== undefined) { S.program = e.target.value; found(); return; }
  const t = e.target, g = t.dataset, d = S.course && !viewing() && D(); if (!d) return;
  if (g.set) { d[g.set] = t.value; touch(); }
  if (t.closest('.roster')) { const twice = new Set(d.students.map(s => s.sid).filter((x, i, a) => x && a.indexOf(x) !== i)); $$('.roster input[data-c="0"]').forEach(i => { twice.has(i.value.trim()) ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); }); const c = t.closest('tr').lastElementChild; if (!c.firstElementChild && t.value.trim()) c.innerHTML = `<button type="button" class="btn-icon del" data-do="del-stu" data-r="${g.r}" aria-label="Remove" title="Remove">${icon('trash')}</button>`; }
  if (g.wn) { const a = d.assess.find(x => x.id === g.wn); t.value = a.weight; } if (g.amax) { const a = d.assess.find(x => x.id === g.amax); t.value = C.maxOf(a); }
  if (g.aname && !t.value.trim()) { const a = d.assess.find(x => x.id === g.aname); a.name = t.value = C.kindOf(a.kind).one; touch(); } if (g.aname || g.qname) sameNames(t);
  if (g.abet) { const n = +g.abet; if (t.checked) { d.outcomes = [...d.outcomes, n].sort(); touch(); paint(); } else { const used = d.clos.some(c => c.outcomes.includes(n)) || d.indicators.some(i => i.outcome === n), run = () => { d.outcomes = d.outcomes.filter(x => x !== n); d.clos.forEach(c => { c.outcomes = c.outcomes.filter(x => x !== n); }); d.indicators.filter(i => i.outcome === n).forEach(i => unlink(i.id)); d.indicators = d.indicators.filter(i => i.outcome !== n); }; if (used) removing(`Outcome ${n} and its links were removed.`, run); else { run(); touch(); paint(); } } $(`[data-abet="${n}"]`).focus(); }
  if (g.cloOut) { const c = d.clos.find(x => x.id === g.cloOut), n = +t.value; c.outcomes = t.checked ? [...c.outcomes, n].sort() : c.outcomes.filter(x => x !== n); touch(); }
  if (g.indOut) { d.indicators.find(x => x.id === g.indOut).outcome = +t.value; touch(); paint(); $(`[data-ind-out="${g.indOut}"]:checked`).focus(); }
  if (g.link) { const l = d.links[g.q] || []; const n = t.checked ? [...l, g.link] : l.filter(x => x !== g.link); if (n.length) d.links[g.q] = n; else delete d.links[g.q]; touch(); const r = C.results(d), x = [...r.clos, ...r.indicators].find(c => c.goal.id === g.link); $(`[data-res="${g.link}"]`).textContent = R.pc(x.pct); }
});
// Two columns with the same heading could not be told apart when a sheet comes back
function sameNames(t) { const seen = new Set(); let hit = false; const fix = o => { let n = o.name.trim() || 'Q', k = 2; while (seen.has(n.toLowerCase())) n = `${o.name.trim()} (${k++})`; if (n !== o.name) { hit = hit || o.name.trim() !== n; o.name = n; } seen.add(n.toLowerCase()); };
  D().assess.forEach(fix); D().assess.forEach(a => { seen.clear(); if (a.items.length > 1) a.items.forEach(fix); }); if (hit) { touch(); paint(); toast('Two had the same name, so a number was added.'); } }

// Moving through a sheet with the keyboard, and pasting blocks from Excel
$('#main').addEventListener('keydown', e => {
  const t = e.target; if (!t.dataset || t.dataset.r === undefined || t.tagName !== 'INPUT') return; const box = t.closest('[data-grid]'), r = +t.dataset.r, c = +t.dataset.c, at = t.selectionStart, end = t.value.length; let to = null;
  if (e.key === 'ArrowDown' || e.key === 'Enter' && !e.shiftKey) to = [r + 1, c]; else if (e.key === 'ArrowUp' || e.key === 'Enter') to = [r - 1, c]; else if (e.key === 'ArrowRight' && at === end) to = [r, c + 1]; else if (e.key === 'ArrowLeft' && t.selectionEnd === 0) to = [r, c - 1];
  if (!to) return; const n = $(`input[data-r="${to[0]}"][data-c="${to[1]}"]`, box); e.preventDefault(); if (n) { n.focus(); n.select(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
});
$('#main').addEventListener('paste', e => {
  if (viewing()) return;
  const t = e.target, g = t.dataset || {}, text = (e.clipboardData || { getData: () => '' }).getData('text/plain');
  if (g.clo && /\n/.test(text.trim())) { const l = text.split(/\r?\n/).map(s => s.replace(/^\s*(?:CLO\s*\d+\s*[-:.)]?|\d+[.)]|[-•*])\s*/i, '').trim()).filter(Boolean).slice(0, C.LIMITS.clos - D().clos.length + 1); e.preventDefault(); const at = D().clos.findIndex(c => c.id === g.clo); D().clos[at].text = l[0]; D().clos.splice(at + 1, 0, ...l.slice(1).map(x => ({ id: C.uid('c'), text: x.slice(0, 400), outcomes: [] }))); touch(); paint(); return; }
  if (g.r === undefined || !/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; e.preventDefault();
  const rows = Office.readCsv(text.replace(/\r?\n$/, '')), r0 = +g.r, c0 = +g.c, c = S.course, before = JSON.stringify(c.data), undo = { undo: () => { if (S.course !== c) return; c.data = JSON.parse(before); touch(); paint(); } };
  const head = X.find(rows); if (head && head.r >= 0) { review(X.read(rows, D(), S.step === 'grades'), S.step === 'grades'); return; } // a whole sheet with its headings
  if (S.step === 'students') { let n = 0; rows.forEach((row, i) => { if (r0 + i >= C.LIMITS.students) return; const v = row.map(x => x.trim()); if (!v.some(Boolean)) return; if (v.length > 2 && /^\d{1,3}$/.test(v[0]) && /^\d{6,}$/.test(v[1])) v.shift(); const s = studentAt(r0 + i); if (c0 === 0) { if (v[0] && !/^\d+$/.test(v[0]) && /^\d{6,}$/.test(v[1] || '')) v.reverse(); if (v[0]) s.sid = v[0].slice(0, 20); if (v[1]) s.name = v[1].slice(0, 120); } else if (v[0]) s.name = v[0].slice(0, 120); n++; }); touch(); paint(); toast(`${many(n, 'student')} pasted.`, undo); return; }
  const inputs = new Map($$('.grades tbody input').map(i => [i.dataset.r + ':' + i.dataset.c, i])); let n = 0, lost = 0;
  rows.forEach((row, i) => row.forEach((v, k) => { const f = inputs.get((r0 + i) + ':' + (c0 + k)); if (!f) { if (v.trim()) lost++; return; } f.value = v.trim(); const id = f.closest('tr').dataset.s; f.dataset.m ? setGrade(id, f.dataset.m, v) : setExtra(id, v); n++; })); touch(); sums(); toast(`${many(n, 'cell')} pasted.` + (lost ? ` ${lost} did not fit in the table.` : ''), undo);
});
// A file can also be dropped anywhere on the Students or Grades page
['dragover', 'dragleave', 'drop'].forEach(k => window.addEventListener(k, e => { const s = $('#step'); if (!s || viewing() || !['students', 'grades'].includes(S.step) || ![...(e.dataTransfer || { types: [] }).types].includes('Files')) return; e.preventDefault(); s.classList.toggle('drop', k === 'dragover'); if (k === 'drop' && e.dataTransfer.files[0]) bring(e.dataTransfer.files[0], S.step === 'grades'); }));
// The row being looked at is the one that stands out on the ring
['pointerover', 'focusin'].forEach(k => $('#main').addEventListener(k, e => { const r = e.target.closest('[data-a],[data-seg]'), id = r && (r.dataset.a || r.dataset.seg); $$('#ring path').forEach(p => p.classList.toggle('on', p.dataset.seg === id)); }));

const basePaint = paint; paint = function () { basePaint(); if (S.step === 'grades') { sums(); if (viewing()) $$('.grades input').forEach(i => { i.readOnly = true; }); } };
$$('[data-ic]').forEach(e => { e.outerHTML = icon(e.dataset.ic); });
if (S.token && S.me) { $('#scr-login').classList.remove('active'); start(); } else showLogin();
