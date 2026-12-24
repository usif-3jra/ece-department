'use strict';
/* FYP dashboard, Teamwork & Peer Eval, "Meetings Log": the supervisor's record of the meetings with each group.
   Warnings follow the attendance rule: 15% absence W1, 20% W2, 25% automatic withdrawal, counted out of the meetings
   planned for the semester. They are shown here, next to each student, and never written in the exported report. */

const Meetings = {
  RULES: [
    { at: 15, tag: 'W1', name: 'First warning', cls: 'w1', icon: 'fa-circle-exclamation' },
    { at: 20, tag: 'W2', name: 'Second warning', cls: 'w2', icon: 'fa-triangle-exclamation' },
    { at: 25, tag: 'Withdrawn', name: 'Automatic withdrawal', cls: 'aw', icon: 'fa-user-slash' },
  ],
  LENGTHS: [[30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']],
  groups: [], g: null, form: null, _start: '', _ask: 0,

  // ── Rules and words ─────────────────────────────────────────────────────
  _same(a, s) { return a.id === s.id || a.name.trim().toLowerCase() === s.name.trim().toLowerCase(); },
  _absent(s, meetings) { return meetings.filter(m => { const a = m.attendance.find(x => this._same(x, s)); return a && !a.present; }).length; },
  _level(n, total) { return this.RULES.filter(r => n * 100 >= r.at * total).pop() || null; },
  _total(meetings, planned) { return Math.max(planned, meetings.length); },
  _pct(n, total) { return (Math.round(n / total * 1000) / 10).toString() + '%'; },
  _date(d, o) { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', o || { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); },
  _span(min) { const h = Math.floor(min / 60), m = min % 60; return [h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ') || '0 min'; },
  _end(time, min) { const [h, m] = time.split(':').map(Number), t = (h * 60 + m + min) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); },
  _today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  _lines(s) { return String(s || '').split(/\r?\n/).map(t => t.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim()).filter(Boolean); },
  _many(n, one, more) { return `${n} ${n === 1 ? one : more || one + 's'}`; },

  // ── Loading ─────────────────────────────────────────────────────────────
  async open() {
    if (this.form && this._dirty()) return;
    const sel = document.getElementById('ml-group'), box = document.getElementById('ml-body');
    try {
      const r = await gsrAuth('fmGroups');
      if (!r.success) throw new Error(r.message);
      this.groups = r.groups;
    } catch (e) { box.innerHTML = this._failed('Your groups could not be loaded.', 'Meetings.open()'); return; }
    const isAdmin = Auth.supervisor && Auth.supervisor.isAdmin;
    document.getElementById('ml-pick').classList.toggle('d-none', !this.groups.length);
    if (!this.groups.length) {
      this.g = null;
      box.innerHTML = `<div class="ml-none"><h6>No groups yet</h6><p>${isAdmin ? 'Groups appear here once projects are registered.' : 'Groups appear here once you are the supervisor of a registered project.'}</p></div>`;
      return;
    }
    const keep = this.g && this.groups.some(x => x.id === this.g.id) ? this.g.id : this.groups.length === 1 ? this.groups[0].id : '';
    this._options(keep);
    if (keep) await this.load(keep); else { this.g = null; box.innerHTML = '<div class="ml-none"><h6>Choose a group</h6><p>Its meetings and attendance will appear here.</p></div>'; }
    sel.onchange = () => this.choose(sel.value);
  },
  _options(value) {
    const one = x => `<option value="${escHtml(x.id)}"${x.id === value ? ' selected' : ''}>${escHtml(x.title)} (${x.held ? this._many(x.held, 'meeting') : 'no meetings yet'})</option>`;
    document.getElementById('ml-group').innerHTML = '<option value="">Choose a group</option>' + ['FYP1', 'FYP2'].map(t => { const l = this.groups.filter(x => (x.type === 'FYP2' ? 'FYP2' : 'FYP1') === t); return l.length ? `<optgroup label="${t}">${l.map(one).join('')}</optgroup>` : ''; }).join('');
  },
  async choose(id) {
    if (!this._leave()) { document.getElementById('ml-group').value = this.g ? this.g.id : ''; return; }
    this.form = null;
    if (!id) { this.g = null; return this.open(); }
    await this.load(id);
  },
  async load(id) {
    const box = document.getElementById('ml-body'), ask = ++this._ask;
    if (!this.g || this.g.id !== id) box.innerHTML = '<div class="ml-wait" role="status"><span class="spinner-border spinner-border-sm"></span> Loading the meetings</div>';
    try {
      const r = await gsrAuth('fmGet', id);
      if (ask !== this._ask) return; // another group was chosen meanwhile
      if (!r.success) throw new Error(r.message);
      this._take(r.group);
    } catch (e) { if (ask === this._ask) box.innerHTML = this._failed(e.message && !/fetch|Server error/.test(e.message) ? e.message : 'The meetings could not be loaded.', `Meetings.load('${escHtml(id)}')`); }
  },
  _failed(msg, again) { return `<div class="ml-none"><h6>${escHtml(msg)}</h6><p>Check your connection, then try again.</p><button type="button" class="btn btn-outline-primary btn-sm" onclick="${again}">Try again</button></div>`; },
  _take(g) {
    this.g = g;
    const e = this.groups.find(x => x.id === g.id); if (e) { e.held = g.meetings.length; this._options(g.id); }
    this.render();
  },

  // ── The page ────────────────────────────────────────────────────────────
  render() {
    const g = this.g, n = g.meetings.length, sum = g.meetings.reduce((a, m) => a + m.minutes, 0);
    document.getElementById('ml-body').innerHTML = `
      ${g.readOnly ? '<div class="alert alert-info py-2 mb-3">You can read this log and export it. Only the supervisor of the group can change it.</div>' : ''}
      <div class="ml-grid">
        <section aria-labelledby="ml-h">
          <div class="ml-top"><div><h5 id="ml-h">Meetings</h5><p>${n ? `${n} held, ${this._span(sum)} in total` : 'None logged yet'}</p></div>
            <div class="ml-btns">${g.readOnly ? '' : '<button type="button" class="btn btn-primary" id="ml-add" onclick="Meetings.edit()"><i class="fas fa-plus me-2"></i>Add a meeting</button>'}
              ${n ? `<button type="button" class="btn btn-outline-primary" onclick="Meetings.give('word', 0, this)"><i class="fas fa-file-word me-2"></i>Word</button><button type="button" class="btn btn-outline-primary" onclick="Meetings.give('pdf', 0, this)"><i class="fas fa-print me-2"></i>Print or save as PDF</button>` : ''}</div></div>
          <div id="ml-form"></div>
          <div id="ml-list">${n ? g.meetings.map((m, i) => this._item(m, i)).reverse().join('') : g.readOnly ? '<div class="ml-none"><h6>No meetings logged yet</h6><p>They appear here as soon as the supervisor adds one.</p></div>' : '<div class="ml-none"><h6>No meetings logged yet</h6><p>After you meet the group, add the date, who attended and the points you covered.</p></div>'}</div>
        </section>
        <aside aria-labelledby="ml-a" id="ml-att">${this._attendance()}</aside>
      </div>`;
    if (this.form) this._drawForm();
  },

  _item(m, i) {
    const g = this.g, came = m.attendance.filter(a => a.present), away = m.attendance.filter(a => !a.present), last = i === g.meetings.length - 1;
    const pts = (title, l, none) => `<div><h6>${title}</h6>${l.length ? `<ul>${l.map(t => `<li dir="auto">${escHtml(t)}</li>`).join('')}</ul>` : `<p class="ml-dim">${none}</p>`}</div>`;
    return `<details class="ml-item" data-id="${m.id}"${last && !this.form ? ' open' : ''}><summary>
        <span class="ml-no" aria-hidden="true">${i + 1}</span>
        <span class="ml-when"><b><span class="visually-hidden">Meeting ${i + 1}, </span>${this._date(m.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b><span>${m.time} to ${this._end(m.time, m.minutes)}, ${this._span(m.minutes)}</span></span>
        <span class="ml-came${away.length ? ' some' : ''}"><i class="fas ${away.length ? 'fa-user-xmark' : 'fa-user-check'}" aria-hidden="true"></i>${away.length ? `${away.length} absent` : 'All present'}</span>
        <i class="fas fa-chevron-down ml-arrow" aria-hidden="true"></i></summary>
      <div class="ml-in"><p class="ml-who"><b>Attended:</b> ${came.map(a => escHtml(a.name)).join(', ') || 'nobody'}${away.length ? `<br><b>Absent:</b> ${away.map(a => escHtml(a.name)).join(', ')}` : ''}</p>
        <div class="ml-two">${pts('Points covered', m.covered, 'None written')}${pts('Upcoming points', m.upcoming, 'None written')}</div>
        <div class="ml-acts">${g.readOnly ? '' : `<button type="button" class="btn btn-outline-primary btn-sm" onclick="Meetings.edit(${m.id})"><i class="fas fa-pen me-1"></i>Edit</button>`}
          <button type="button" class="btn btn-outline-secondary btn-sm" onclick="Meetings.give('word', ${m.id}, this)"><i class="fas fa-file-word me-1"></i>Word</button>
          <button type="button" class="btn btn-outline-secondary btn-sm" onclick="Meetings.give('pdf', ${m.id}, this)"><i class="fas fa-print me-1"></i>Print or save as PDF</button>
          ${g.readOnly ? '' : `<button type="button" class="btn btn-outline-danger btn-sm ms-auto" onclick="Meetings.remove(${m.id}, this)"><i class="fas fa-trash me-1"></i>Delete</button>`}</div></div></details>`;
  },

  _attendance() {
    const g = this.g, total = this._total(g.meetings, g.planned), top = 30; // the scale ends a little after 25%
    const need = at => Math.ceil(at * total / 100 - 1e-9);
    return `<h5 id="ml-a">Attendance</h5>
      ${g.students.length ? `<ul class="ml-people">${g.students.map(s => {
        const n = this._absent(s, g.meetings), lv = this._level(n, total), pct = n / total * 100;
        const when = g.meetings.map((m, i) => { const a = m.attendance.find(x => this._same(x, s)); return a && !a.present ? i + 1 : 0; }).filter(Boolean);
        return `<li class="${lv ? lv.cls : ''}"><div class="ml-person"><span><b>${escHtml(s.name)}</b><small>${escHtml(s.id)}</small></span>${lv ? `<span class="ml-warn ${lv.cls}" title="${lv.name}"><i class="fas ${lv.icon}" aria-hidden="true"></i>${lv.cls === 'aw' ? lv.name : lv.tag}</span>` : '<span class="ml-warn ok"><i class="fas fa-circle-check" aria-hidden="true"></i>No warning</span>'}</div>
          <div class="ml-bar" aria-hidden="true"><i style="width:${Math.min(100, pct / top * 100).toFixed(1)}%"></i>${this.RULES.map(r => `<b style="left:${(r.at / top * 100).toFixed(1)}%"></b>`).join('')}</div>
          <p>${n ? `${this._pct(n, total)} absence. Missed ${when.length > 1 ? 'meetings' : 'meeting'} ${when.length > 1 ? when.slice(0, -1).join(', ') + ' and ' + when[when.length - 1] : when[0]}` : '0% absence'}</p></li>`; }).join('')}</ul>` : '<p class="ml-dim">No students are registered in this group.</p>'}
      <div class="ml-plan"><div><b id="ml-plan-l">Planned meetings</b><small>in the semester</small></div>
        ${g.readOnly ? `<output>${g.planned}</output>` : `<div class="ml-step" role="group" aria-labelledby="ml-plan-l"><button type="button" onmousedown="event.preventDefault()" onclick="Meetings.plan(-1)" aria-label="One less"${g.planned <= 4 ? ' disabled' : ''}><i class="fas fa-minus"></i></button><input type="text" id="ml-plan-n" inputmode="numeric" maxlength="2" autocomplete="off" value="${g.planned}" aria-labelledby="ml-plan-l" onfocus="this.select()" onclick="this.select()" onchange="Meetings.setPlan(this.value)"><button type="button" onmousedown="event.preventDefault()" onclick="Meetings.plan(1)" aria-label="One more"${g.planned >= 60 ? ' disabled' : ''}><i class="fas fa-plus"></i></button></div>`}</div>
      ${g.meetings.length > g.planned ? `<p class="ml-dim">More meetings were held than planned, so the percentages use the ${g.meetings.length} held.</p>` : ''}
      <table class="ml-rules"><caption>One absence is ${this._pct(1, total)}</caption><tbody>${this.RULES.map(r => `<tr><td>${r.at}%</td><td>${r.name}${r.cls === 'aw' ? '' : ` (${r.tag})`}</td><td>${this._many(need(r.at), 'absence')}</td></tr>`).join('')}</tbody></table>
      <p class="ml-dim">Warnings are shown here only. They are not written in the exported report.</p>`;
  },

  // The buttons count from the number in the box, even when it was just typed
  plan(step) {
    const box = document.getElementById('ml-plan-n'), typed = Number(box.value), from = Number.isInteger(typed) && typed >= 4 && typed <= 60 ? typed : this.g.planned;
    box.value = Math.min(60, Math.max(4, from + step));
    this._plan(Number(box.value), step > 0 ? 'One more' : 'One less');
  },
  setPlan(text) {
    const n = Number(text), ok = /^\s*\d+\s*$/.test(text) && n >= 4 && n <= 60;
    if (!ok) { document.getElementById('ml-plan-n').value = this.g.planned; Toast.show('Planned meetings must be a number from 4 to 60.', 'warning'); return; }
    this._plan(n);
  },
  _plan(n, focus) {
    const g = this.g;
    if (n === g.planned) { document.getElementById('ml-plan-n').value = n; return; }
    if (g.saved === undefined) g.saved = g.planned;
    g.planned = n; this._paintAttendance(focus);
    clearTimeout(g.timer);
    g.timer = setTimeout(async () => {
      const old = g.saved; g.saved = undefined;
      try { const r = await gsrAuth('fmPlan', g.id, g.planned); if (!r.success) throw new Error(r.message); }
      catch (e) { g.planned = old; if (this.g === g) this._paintAttendance(); Toast.show('The planned meetings were not saved. Please try again.', 'error'); }
    }, 600);
  },
  _paintAttendance(focus) {
    const box = document.getElementById('ml-att'); if (!box) return;
    box.innerHTML = this._attendance(); if (this.form) this._live();
    if (focus) { const b = box.querySelector(`[aria-label="${focus}"]`); if (b && !b.disabled) b.focus(); }
  },

  // ── Adding and editing ──────────────────────────────────────────────────
  edit(id) {
    if (!this._leave()) return;
    const g = this.g, m = g.meetings.find(x => x.id === id), last = g.meetings[g.meetings.length - 1], d = new Date();
    const now = `${String(d.getHours()).padStart(2, '0')}:${d.getMinutes() < 30 ? '00' : '30'}`;
    // Everyone starts as present. In an old meeting, a student who joined later has no mark until the supervisor gives one
    const people = m ? [...m.attendance.map(a => ({ ...a })), ...g.students.filter(s => !m.attendance.some(a => this._same(a, s))).map(s => ({ ...s, present: null }))] : g.students.map(s => ({ ...s, present: true }));
    this.form = { id: m ? m.id : 0, date: m ? m.date : this._today(), time: m ? m.time : last ? last.time : now, minutes: m ? m.minutes : last ? last.minutes : 60, people, covered: m ? m.covered.join('\n') : '', upcoming: m ? m.upcoming.join('\n') : '' };
    this.form.other = !this.LENGTHS.some(l => l[0] === this.form.minutes);
    this._start = JSON.stringify(this.form);
    document.querySelectorAll('.ml-item[open]').forEach(x => { x.open = false; });
    this._drawForm(); const box = document.getElementById('ml-form'); box.scrollIntoView({ block: 'nearest' }); document.getElementById('ml-h2').focus({ preventScroll: true });
  },
  _dirty() { return !!this.form && JSON.stringify(this.form) !== this._start; },
  _leave() { return !this._dirty() || confirm('This meeting has not been saved.\n\nLeave without saving it?'); },
  close() { if (!this._leave()) return; const id = this.form.id; this.form = null; this.render(); const b = id ? document.querySelector(`.ml-item[data-id="${id}"] summary`) : document.getElementById('ml-add'); if (b) b.focus(); },

  _drawForm() {
    const f = this.form, g = this.g, box = document.getElementById('ml-form'), no = f.id ? g.meetings.findIndex(m => m.id === f.id) + 1 : 0;
    const before = g.meetings.filter(m => m.id !== f.id && m.date <= f.date).pop(), was = before && before.upcoming.length ? before.upcoming : null;
    box.innerHTML = `<form class="ml-form" novalidate><h6 tabindex="-1" id="ml-h2">${f.id ? `Edit meeting ${no}` : 'New meeting'}</h6>
      <div class="ml-time"><div><label class="form-label" for="ml-date">Date</label><input class="form-control" type="date" id="ml-date" value="${f.date}" max="${this._today()}" required></div>
        <div><label class="form-label" for="ml-from">Started at</label><input class="form-control" type="time" id="ml-from" value="${f.time}" required></div>
        <fieldset><legend class="form-label">Duration</legend><div class="ml-chips">${this.LENGTHS.map(l => `<label><input type="radio" name="ml-len" value="${l[0]}"${!f.other && f.minutes === l[0] ? ' checked' : ''}><span class="ml-chip">${l[1]}</span></label>`).join('')}<label><input type="radio" name="ml-len" value="other"${f.other ? ' checked' : ''}><span class="ml-chip">Other</span></label>
          <span class="ml-other${f.other ? '' : ' d-none'}"><input class="form-control" type="number" id="ml-min" min="5" max="600" step="5" value="${f.minutes}" aria-label="Duration in minutes"> min</span></div></fieldset></div>
      <fieldset class="ml-roll"><legend class="form-label">Attendance</legend>${f.people.length ? f.people.map((s, i) => `<div class="ml-row"><span class="ml-name"><b>${escHtml(s.name)}</b><small>${escHtml(s.id)}</small></span><span class="ml-next" data-next="${i}"></span>
          <span class="ml-seg" role="radiogroup" aria-label="${escHtml(s.name)}"><label><input type="radio" name="ml-p${i}" value="1"${s.present === true ? ' checked' : ''}><span>Present</span></label><label class="no"><input type="radio" name="ml-p${i}" value="0"${s.present === false ? ' checked' : ''}><span>Absent</span></label></span></div>`).join('') : '<p class="ml-dim">No students are registered in this group.</p>'}</fieldset>
      <div class="ml-two"><div><label class="form-label" for="ml-cov">Points covered</label><textarea class="form-control" id="ml-cov" rows="4" dir="auto" aria-describedby="ml-tip">${escHtml(f.covered)}</textarea>${was ? `<button type="button" class="ml-link" id="ml-was"><i class="fas fa-arrow-down me-1" aria-hidden="true"></i>${was.length === 1 ? 'Add the point' : `Add the ${was.length} points`} planned on ${this._date(before.date, { day: 'numeric', month: 'long' })}</button>` : ''}</div>
        <div><label class="form-label" for="ml-up">Upcoming points</label><textarea class="form-control" id="ml-up" rows="4" dir="auto" aria-describedby="ml-tip">${escHtml(f.upcoming)}</textarea></div></div>
      <p class="ml-dim" id="ml-tip">Write one point per line.</p><div id="ml-err" class="alert alert-danger py-2 d-none" role="alert"></div>
      <div class="ml-btns"><button type="submit" class="btn btn-primary"><i class="fas fa-save me-2"></i>${f.id ? 'Save changes' : 'Save meeting'}</button><button type="button" class="btn btn-outline-secondary" onclick="Meetings.close()">Cancel</button></div></form>`;
    const $ = id => document.getElementById(id), fit = t => { t.style.height = 'auto'; t.style.height = Math.max(112, t.scrollHeight + 2) + 'px'; };
    $('ml-date').oninput = e => { f.date = e.target.value; }; $('ml-from').oninput = e => { f.time = e.target.value; };
    $('ml-min').oninput = e => { f.minutes = Number(e.target.value); };
    box.querySelectorAll('[name=ml-len]').forEach(r => { r.onchange = () => { f.other = r.value === 'other'; if (!f.other) f.minutes = Number(r.value); $('ml-min').value = f.minutes; $('ml-min').parentElement.classList.toggle('d-none', !f.other); if (f.other) $('ml-min').select(); }; });
    f.people.forEach((s, i) => box.querySelectorAll(`[name=ml-p${i}]`).forEach(r => { r.onchange = () => { s.present = r.value === '1'; this._live(); }; }));
    [['ml-cov', 'covered'], ['ml-up', 'upcoming']].forEach(([id, k]) => { $(id).oninput = e => { f[k] = e.target.value; fit(e.target); }; fit($(id)); });
    if (was) $('ml-was').onclick = () => { const have = this._lines(f.covered); f.covered = [...have, ...was.filter(t => !have.includes(t))].join('\n'); $('ml-cov').value = f.covered; fit($('ml-cov')); $('ml-was').remove(); $('ml-cov').focus(); };
    box.querySelector('form').onsubmit = e => { e.preventDefault(); this.save(); };
    this._live();
  },
  // Says at once when marking someone absent brings them to a warning
  _live() {
    const f = this.form, g = this.g, others = g.meetings.filter(m => m.id !== f.id), total = Math.max(g.planned, others.length + 1);
    f.people.forEach((s, i) => {
      const el = document.querySelector(`[data-next="${i}"]`); if (!el) return;
      const lv = s.present === false ? this._level(this._absent(s, others) + 1, total) : null;
      el.innerHTML = lv ? `<span class="ml-warn ${lv.cls}"><i class="fas ${lv.icon}" aria-hidden="true"></i>${lv.cls === 'aw' ? lv.name : lv.tag}</span>` : s.present === null ? '<small class="ml-dim">Not counted until marked</small>' : '';
    });
  },
  async save() {
    const f = this.form, g = this.g, err = document.getElementById('ml-err'), btn = document.querySelector('#ml-form [type=submit]');
    const stop = (m, id) => { err.textContent = m; err.classList.remove('d-none'); const el = id && document.getElementById(id); if (el) el.focus(); };
    if (btn.disabled) return;
    if (!f.date) return stop('Please choose the date of the meeting.', 'ml-date');
    if (f.date > this._today()) return stop('This date is in the future. A meeting is logged once it has been held.', 'ml-date');
    if (!f.time) return stop('Please choose the time the meeting started.', 'ml-from');
    if (!Number.isInteger(f.minutes) || f.minutes < 5 || f.minutes > 600) return stop('Please enter a duration between 5 and 600 minutes.', 'ml-min');
    if (f.people.length && f.people.every(s => s.present === null)) return stop('Please mark who attended.');
    btn.disabled = true; err.classList.add('d-none');
    try {
      const old = new Map(g.students.map(s => [s.id, this._level(this._absent(s, g.meetings), this._total(g.meetings, g.planned))]));
      const r = await gsrAuth('fmSave', g.id, { id: f.id, date: f.date, time: f.time, minutes: f.minutes, attendance: f.people.filter(s => s.present !== null).map(s => ({ id: s.id, present: s.present })), covered: this._lines(f.covered), upcoming: this._lines(f.upcoming) });
      if (!r.success) { stop(r.message); return; }
      this.form = null; this._take(r.group);
      const n = r.group, up = n.students.map(s => { const lv = this._level(this._absent(s, n.meetings), this._total(n.meetings, n.planned)), was = old.get(s.id); return lv && lv.at > (was ? was.at : 0) ? `${s.name}: ${lv.name.toLowerCase()}` : ''; }).filter(Boolean);
      Toast.show(up.length ? `Meeting saved. ${up.join('. ')}.` : 'Meeting saved.', up.length ? 'warning' : 'success');
      const add = document.getElementById('ml-add'); if (add) add.focus();
    } catch (e) { stop('The meeting was not saved. Check your connection and try again. What you wrote is still here.'); }
    finally { btn.disabled = false; }
  },
  async remove(id, btn) {
    if (!this._leave()) return;
    const m = this.g.meetings.find(x => x.id === id);
    if (!confirm(`Delete the meeting of ${this._date(m.date)}?\n\nIts attendance and points are removed. This cannot be undone.`)) return;
    btn.disabled = true;
    try {
      const r = await gsrAuth('fmDelete', this.g.id, id);
      if (!r.success) throw new Error(r.message);
      this.form = null; this._take(r.group); Toast.show('Meeting deleted.');
    } catch (e) { btn.disabled = false; Toast.show('The meeting was not deleted. Please try again.', 'error'); }
  },

  // ── The report: the whole log, or one meeting ───────────────────────────
  report(id) {
    const g = this.g, P = Papers, one = id ? g.meetings.findIndex(m => m.id === id) : -1, list = one < 0 ? g.meetings : [g.meetings[one]];
    const long = { day: 'numeric', month: 'long', year: 'numeric' }, title = one < 0 ? 'FYP Meetings Log' : 'FYP Meeting Report', first = list[0], last = list[list.length - 1];
    const b = [...P.letterhead(title, g.title)];
    b.push(P.facts([
      ['Project type', [g.type, [g.semester, g.year].filter(Boolean).join(' ')].filter(Boolean).join(', ')], ...(g.program ? [['Program', g.program]] : []),
      [g.supervisors.length > 1 ? 'Supervisors' : 'Supervisor', g.supervisors.join(', ')], ['Students', g.students.length ? g.students.map(s => `${s.name} (${s.id})`) : 'None registered'],
      ...(one < 0 ? [['Meetings', `${this._many(list.length, 'meeting')}, ${first.date === last.date ? this._date(first.date, long) : `${this._date(first.date, long)} to ${this._date(last.date, long)}`}`], ['Time in total', this._span(list.reduce((a, m) => a + m.minutes, 0))]] : []),
    ]));
    list.forEach((m, i) => {
      const names = p => m.attendance.filter(a => a.present === p).map(a => a.name).join(', '), lab = t => ({ r: t, b: true, top: true, fill: 'F5F8FC' }), pts = l => l.length ? { list: l } : { r: 'None written', color: '56677E' };
      b.push({ k: 'table', cols: [24, 76], after: 10, keep: [true, true, true, true, false], rows: [
        [{ r: [{ t: `Meeting ${(one < 0 ? i : one) + 1}`, sz: 12, color: '0A2342' }], b: true, fill: P.HEAD }, { r: [{ t: this._date(m.date), b: true, color: '0A2342' }, `, ${m.time} to ${this._end(m.time, m.minutes)} (${this._span(m.minutes)})`], fill: P.HEAD }],
        [lab('Attended'), { r: names(true) || 'Nobody' }], [lab('Absent'), { r: names(false) || 'None' }], [lab('Points covered'), pts(m.covered)], [lab('Upcoming points'), pts(m.upcoming)]] });
    });
    return { title: `${title}, ${g.title}`, header: `${title}, ${g.title.length > 70 ? g.title.slice(0, 68).trim() + '…' : g.title}`, file: P.fileName(title, one < 0 ? '' : String(one + 1), g.title), author: g.supervisors.join(', '), blocks: b };
  },
  give(kind, id, btn) { Papers.give(kind, this.report(id), btn); },
};
