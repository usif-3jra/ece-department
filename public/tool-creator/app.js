/* AI Tool Creator: the conversation. One project = one tool; every answer is kept in this browser */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)], ic = window.icon, P = window.Parts;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const main = $('#main');
  $$('[data-ic]').forEach(e => { e.innerHTML = ic(e.dataset.ic); });

  const FIELDS = [['power', 'Electrical Power and Machines'], ['comm', 'Communication and Electronics'], ['comp', 'Computer Engineering'], ['bio', 'Biomedical Engineering'], ['mech', 'Mechanical Engineering'], ['civil', 'Civil and Environmental'], ['chem', 'Chemical Engineering'], ['oil', 'Petroleum Engineering'], ['sun', 'Renewable Energy'], ['ind', 'Industrial Engineering']];
  const FULL = { 'Electrical Power and Machines': 'Electrical Power and Machines Engineering', 'Communication and Electronics': 'Communication and Electronics Engineering', 'Civil and Environmental': 'Civil and Environmental Engineering', 'Renewable Energy': 'Renewable Energy Engineering' };
  const MODELS = [['linear', 'Linear regression', 'A straight line. Usually too simple, and it shows students why.'], ['poly2', 'Polynomial regression', 'A curve of degree 2.'], ['knn', 'k-nearest neighbours', 'The average of the 5 most similar cases.'], ['tree', 'Decision tree', 'A chain of if and then questions.'], ['forest', 'Random forest', 'The average of 30 trees. Usually among the best.'], ['nn', 'Neural network', '12 neurons, trained in a few seconds.']];
  const STEPS = [['field', 'Field'], ['idea', 'Idea'], ['ml', 'AI model'], ['build', 'Build'], ['test', 'Test'], ['use', 'Use']];

  // ten places with equal distances along the arc of an ellipse (500 wide, 238 high)
  const ARC = (() => { const L = [0]; for (let i = 1; i <= 1800; i++) { const a = i / 1800 * Math.PI; L.push(L[i - 1] + Math.hypot(500 * Math.sin(a), 238 * Math.cos(a))); } return FIELDS.map((_, k) => +(180 - L.findIndex(v => v >= L[1800] * k / 9 - 1e-6) / 10).toFixed(1)); })();

  // the same file can be chosen again after it was corrected
  document.addEventListener('click', e => { if (e.target.type === 'file') e.target.value = ''; });

  /* ---------- memory of this browser ---------- */
  const KEY = 'ai-tool-creator';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const db = Object.assign({ list: [], open: null, teacher: '' }, load());
  let p = db.list.find(x => x.key === db.open) || null, full = true;
  function save() {
    if (p) { p.at = Date.now(); if (!db.list.includes(p)) db.list.unshift(p); db.open = p.key; } else db.open = null;
    try { localStorage.setItem(KEY, JSON.stringify(db)); full = true; } catch { if (full) toast('This browser cannot keep your work. Download the tool before you close the page.'); full = false; }
  }
  const rnd = () => Math.random().toString(36).slice(2, 6);
  const make = field => ({ key: Date.now().toString(36) + rnd(), field, ideas: [], pick: null, ml: null, models: ['linear', 'knn', 'tree', 'forest', 'nn'], wish: '', instructor: db.teacher || '', code: null, check: null });
  const stage = () => !p ? 'field' : !p.pick ? 'idea' : !p.ml ? 'ml' : !p.code ? 'build' : 'test';
  const name = x => (x.pick ? x.pick.title : x.field);

  let tt; function toast(m) { const t = $('#toast'); t.textContent = m; try { t.hidePopover(); } catch {} t.showPopover(); clearTimeout(tt); tt = setTimeout(() => t.hidePopover(), Math.max(4000, m.length * 70)); }
  function copy(text) { // works at once, before the new tab takes the focus
    const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove();
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => toast('The browser did not allow copying. Use the button "Show the text" and copy it by hand.'));
  }
  const ready = {}; // the texts for ChatGPT and Claude are prepared before the button is pressed
  const modelNames = x => MODELS.filter(m => x.models.includes(m[0])).map(m => `\`${m[0]}\` (${m[1]})`).join(', ');

  /* ---------- pieces ---------- */
  const says = (html, cls = '') => `<section class="says ${cls}"><span class="who" aria-hidden="true">${ic('robot')}</span><div class="said">${html}</div></section>`;
  const you = (html, back) => `<div class="you"><div>${html}</div>${back ? `<button type="button" class="btn-text" data-back="${back}">Change</button>` : ''}</div>`;
  const three = (app, act, one, two, box) => `<ol class="three"><li><button type="button" class="btn-primary big" id="${act}">Open ${app} ${ic('go')}</button><p>${one}</p></li><li><p>${two}</p></li><li>${box}</li></ol>
    <details class="show"><summary>Show the text for ${app}</summary><textarea readonly rows="8" data-text="${act}" aria-label="Text for ${app}"></textarea><button type="button" class="btn-secondary" data-copy="${act}">${ic('copy')} Copy the text</button></details>`;
  const pasteBox = (id, label, ph, file) => `<div class="paste"><label for="${id}">${label}</label><textarea id="${id}" rows="4" placeholder="${ph}" spellcheck="false"></textarea><div class="btns"><button type="button" class="btn-secondary" data-paste="${id}">${ic('paste')} Paste</button>${file ? `<label class="btn-secondary filebtn">${ic('up')} Choose a file<input type="file" id="${file}" accept=".js,.txt,.md,.html" class="vh"></label>` : ''}</div><div class="err" id="${id}-err" role="alert"></div></div>`;
  const rail = now => { const at = STEPS.findIndex(s => s[0] === now); return `<ol class="rail" aria-label="Steps">${STEPS.map((s, i) => `<li class="${i < at ? 'past' : ''}" ${i === at ? 'aria-current="step"' : ''}><i>${i < at ? ic('check') : i + 1}</i><span>${s[1]}</span></li>`).join('')}</ol>`; };

  /* ---------- start ---------- */
  function start() {
    document.body.classList.add('at-start');
    main.innerHTML = `<div class="start"><div class="arc">
      <div class="ask"><h1>What do you teach?</h1><p>Get ideas for your course, choose one, and turn it into an interactive AI challenge for your students. No programming needed.</p>
        <form id="f"><label class="vh" for="fi">Your field, course or topic</label><input id="fi" autocomplete="off" maxlength="160" placeholder="For example: Biomechanics, second year"><button class="btn-accent" aria-label="Get ideas">${ic('send')}</button></form><div class="err" id="fe" role="alert"></div></div>
      ${FIELDS.map((f, i) => `<button type="button" class="fld" style="--a:${ARC[i]}deg;--i:${i}" data-f="${esc(f[1])}">${ic(f[0])}<span>${esc(f[1])}</span></button>`).join('')}</div>
      <div class="also"><button type="button" class="btn-sky" id="ex-web">${ic('play')} Try a finished tool</button><button type="button" class="btn-sky" id="ex-mat">${ic('matlab')} Try one with MATLAB</button><label class="btn-sky filebtn">${ic('up')} Open a tool file<input type="file" id="open" accept=".html,.js,.txt" class="vh"></label></div></div>`;
    const go = v => { v = v.trim(); if (v.length < 3) { $('#fe').textContent = 'Write your field or course, or choose one of the circles.'; $('#fi').focus(); return; } p = make(FULL[v] || v); save(); render(true); };
    $('#f').onsubmit = e => { e.preventDefault(); go($('#fi').value); };
    $$('.fld').forEach(b => b.onclick = () => go(b.dataset.f));
    $('#ex-web').onclick = () => example('web'); $('#ex-mat').onclick = () => example('matlab');
    $('#open').onchange = async e => { const f = e.target.files[0]; if (!f) return; const r = P.code(await f.text()); if (r.error) { $('#fe').textContent = r.error; return; } openCode(r, f.name); };
  }
  const EX = {
    web: { field: 'Physics I, all engineering programs', pick: { course: 'Physics I', title: 'Projectile Launcher Challenge', text: 'Students solve the drag free formulas, measure a real ball that feels the air, and train a model that aims 100 shots better than the textbook formula.' } },
    matlab: { field: 'Electrical Power and Machines Engineering', pick: { course: 'Electric Machines', title: 'Motor Efficiency Challenge', text: 'Students solve the equivalent circuit of their motor, train an efficiency model in MATLAB, and use it to set the flux of a drive over 24 hours.' } }
  };
  async function example(ml) {
    try { const code = await P.get(`examples/${ml}.js`); p = Object.assign(make(EX[ml].field), EX[ml], { ml, code, example: true, id: 'example-' + rnd() }); save(); render(true); } catch (e) { toast(e.message); }
  }
  function openCode(r, file) {
    const o = r.opts || {}, web = /mlBlock/.test(r.code), t = (r.code.match(/\btitle:\s*(['"`])((?:(?!\1).){4,80})\1[^\n]*subtitle/) || [])[2];
    p = Object.assign(make(o.field || 'A tool from a file'), { pick: o.pick || { course: '', title: o.name || t || file.replace(/\.\w+$/, ''), text: 'Opened from the file ' + file }, ml: o.ml || (web ? 'web' : 'matlab'), code: r.code, id: (r.code.match(/\bid:\s*'((?:gen|example|em)-[\w-]+)'/) || [])[1] || 'gen-' + rnd() });
    if (o.models) p.models = o.models; if (o.instructor) p.instructor = o.instructor; save(); render(true);
  }

  /* ---------- the conversation ---------- */
  function render(jump) {
    frames.stop(); if (!p) { start(); return; }
    document.body.classList.remove('at-start');
    const st = stage(), h = [rail(st === 'test' && p.check && !blocked() ? (p.used ? 'use' : 'test') : st), you(esc(p.field), 'field')];
    if (st === 'idea') h.push(ideaStep()); else h.push(you(`${p.pick.course ? `<small>${esc(p.pick.course)}</small>` : ''}<b>${esc(p.pick.title)}</b>`, 'idea'));
    if (st === 'ml') h.push(mlStep()); else if (p.ml && p.pick) h.push(you(p.ml === 'web' ? `<b>Models inside the web page</b><small>${esc(MODELS.filter(m => p.models.includes(m[0])).map(m => m[1]).join(', '))}</small>` : '<b>Models trained in MATLAB</b>', 'ml'));
    if (st === 'build') h.push(buildStep());
    if (st === 'test') h.push(testStep());
    main.innerHTML = `<div class="talk">${h.join('')}</div><div class="end" aria-hidden="true"></div>`;
    $$('[data-back]').forEach(b => b.onclick = () => back(b.dataset.back));
    $$('[data-paste]').forEach(b => b.onclick = async () => { const t = $('#' + b.dataset.paste); try { t.value = await navigator.clipboard.readText(); t.dispatchEvent(new Event('input')); } catch { t.focus(); toast('Press Ctrl and V to paste into the box.'); } });
    $$('[data-copy]').forEach(b => b.onclick = () => { copy(ready[b.dataset.copy] || ''); toast('Copied.'); });
    ({ idea: wireIdea, ml: wireMl, build: wireBuild, test: wireTest })[st]();
    if (jump) { const l = $$('.says').pop(); window.scrollTo({ top: 0 }); if (l) l.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); main.focus({ preventScroll: true }); }
  }
  /* going back never destroys a finished tool: the change continues in a copy */
  function back(to) {
    if (to === 'field') { p = null; save(); render(); return; }
    if (p.code) { const q = JSON.parse(JSON.stringify(p)); q.key = Date.now().toString(36) + rnd(); q.code = null; q.check = null; q.shot = null; q.example = false; q.used = false; q.id = null; p = q; toast('Your finished tool stays in My tools. You now work on a copy.'); }
    if (to === 'idea') { p.pick = null; p.ml = null; p.id = null; } if (to === 'ml') { p.lastMl = p.ml; p.ml = null; } save(); render(true);
  }
  /* put a prepared text behind a button that opens ChatGPT or Claude */
  async function prepare(id, makeText, url) {
    const b = $('#' + id); if (!b) return; b.disabled = true;
    try {
      const t = ready[id] = await makeText(); const show = $(`[data-text="${id}"]`); if (show) show.value = t;
      b.disabled = false; b.onclick = () => { const s = ready[id]; copy(s); const q = encodeURIComponent(s), w = window.open(q.length < 7000 && url.q ? url.q + q : url.home, '_blank', 'noopener'); toast(url.app + ' opens in a new tab. The text is copied too: if its box is empty, press Ctrl and V.'); return w; };
    } catch (e) { toast(e.message); }
  }
  const GPT = { app: 'ChatGPT', home: 'https://chatgpt.com/', q: 'https://chatgpt.com/?q=' }, CLAUDE = { app: 'Claude', home: 'https://claude.ai/new' };

  /* ---------- ideas ---------- */
  function ideaStep() {
    if (!p.ideas.length) return says(`<h2>Let ChatGPT suggest 5 ideas</h2><p>The question for <b>${esc(p.field)}</b> is ready. You only carry the answer back here.</p>
      ${three('ChatGPT', 'gpt', 'The question opens with it. Press send.', 'Wait for the answer, then press the <b>copy</b> button under it.', pasteBox('ans', 'Come back and paste the answer', 'Paste the whole answer of ChatGPT here'))}
      ${own()}`);
    return says(`<h2>Which idea do you like?</h2><p>Choose one. You can still change the details later.</p>
      <div class="ideas">${p.ideas.map((o, i) => `<article class="idea"><div><h3>${esc(o.title)}${o.fav ? ` <span class="fav">${ic('star')} ChatGPT's favourite</span>` : ''}</h3>${o.course ? `<p class="course">${esc(o.course)}</p>` : ''}<p>${esc(o.text)}</p></div><button type="button" class="btn-primary" data-pick="${i}">Choose<span class="vh"> ${esc(o.title)}</span></button></article>`).join('')}</div>
      <details class="more" ${p.moreOpen ? 'open' : ''}><summary>Ask for 5 more ideas</summary><div><label for="wish">What should be different? (optional)</label><input id="wish" class="field" maxlength="200" placeholder="For example: easier, first year, about pumps">
      ${three('ChatGPT', 'gpt', 'Use the same chat if it is still open, and press Ctrl and V. A new chat works too.', 'Wait for the answer, then press the <b>copy</b> button under it.', pasteBox('ans', 'Come back and paste the new ideas', 'Paste the whole answer of ChatGPT here'))}</div></details>${own()}`);
  }
  const own = () => `<details class="more"><summary>Use my own idea</summary><form id="own"><label for="ot">Title</label><input id="ot" class="field" maxlength="120" placeholder="For example: Pump Selection Challenge"><label for="ox">What do students do, and what does the AI model decide?</label><textarea id="ox" class="field" rows="4" maxlength="1200" placeholder="For example: students calculate the head loss of a pipe with the textbook formula. The real pipe is rough and old. The model learns the real head loss and chooses the pump speed."></textarea><button class="btn-primary">Use this idea</button><div class="err" id="oe" role="alert"></div></form></details>`;
  function wireIdea() {
    const more = p.ideas.length > 0, text = () => P.prompt(more ? 'more-ideas' : 'ideas', p, more ? { HAD: p.ideas.map(o => `- ${o.course ? o.course + ' — ' : ''}${o.title}`).join('\n'), WISH: $('#wish').value.trim() ? '\nWhat the instructor wishes: ' + $('#wish').value.trim() : '' } : {});
    prepare('gpt', text, more ? { ...GPT, q: null } : GPT); if (more) $('#wish').onchange = () => prepare('gpt', text, { ...GPT, q: null });
    $('#ans').oninput = () => {
      const v = $('#ans').value; if (!v.trim()) { $('#ans-err').textContent = ''; return; }
      const got = P.ideas(v).filter(o => !p.ideas.some(q => q.title === o.title));
      if (!got.length) { $('#ans-err').textContent = P.ideas(v).length ? 'These ideas are already in the list.' : 'No ideas found in this text. Copy the whole answer of ChatGPT, with its table, and paste it again.'; return; }
      p.ideas.forEach(o => { delete o.fav; }); p.ideas = [...got, ...p.ideas]; p.moreOpen = false; save(); render(true); toast(got.length + (got.length === 1 ? ' idea added.' : ' ideas added.'));
    };
    $$('[data-pick]').forEach(b => b.onclick = () => choose(p.ideas[+b.dataset.pick]));
    $('#own').onsubmit = e => { e.preventDefault(); const t = $('#ot').value.trim(), x = $('#ox').value.trim(); if (t.length < 4 || x.length < 30) { $('#oe').textContent = 'Write a title and one or two sentences about the idea.'; return; } choose({ course: '', title: t, text: x }); };
  }
  function choose(o) { p.pick = o; p.id = 'gen-' + P.slug(o.title).slice(0, 24).replace(/-$/, '') + '-' + rnd(); save(); render(true); }

  /* ---------- MATLAB or the page ---------- */
  function mlStep() {
    const v = p.lastMl || 'web';
    return says(`<h2>Where will students train the AI model?</h2><form id="mlf">
      <div class="two"><label class="opt"><input type="radio" name="ml" value="web" ${v === 'web' ? 'checked' : ''}><span>${ic('page')}<b>Inside the web page</b><small>Nothing to install. Students train simple models with one button. Good for any year.</small></span></label>
      <label class="opt"><input type="radio" name="ml" value="matlab" ${v === 'matlab' ? 'checked' : ''}><span>${ic('matlab')}<b>In MATLAB</b><small>Students download the data, train in the Learner app and upload the result. Good if they already have MATLAB.</small></span></label></div>
      <fieldset id="mods"><legend>Which models can students try?</legend><div class="mods">${MODELS.map(m => `<label><input type="checkbox" name="m" value="${m[0]}" ${p.models.includes(m[0]) ? 'checked' : ''}><span><b>${m[1]}</b><small>${m[2]}</small></span></label>`).join('')}</div></fieldset>
      <p id="matnote" class="msg">In MATLAB, students can compare all model types of the Regression Learner or the Classification Learner, so there is nothing to choose here.</p>
      <div class="pair"><div><label for="ins">Your name (on the certificate and the report)</label><input id="ins" class="field" maxlength="60" autocomplete="name" value="${esc(p.instructor)}" placeholder="For example: Dr. Rana Khoury"></div>
      <div><label for="wis">Anything special for this tool? (optional)</label><input id="wis" class="field" maxlength="400" value="${esc(p.wish)}" placeholder="For example: SI units, very easy sheet"></div></div>
      <div class="err" id="me" role="alert"></div><button class="btn-primary big">Continue ${ic('next')}</button></form>`);
  }
  function wireMl() {
    const f = $('#mlf'), sync = () => { const w = f.ml.value === 'web'; $('#mods').hidden = !w; $('#matnote').hidden = w; }; sync(); f.onchange = sync;
    f.onsubmit = e => {
      e.preventDefault(); const ms = $$('[name=m]:checked', f).map(x => x.value), w = f.ml.value === 'web';
      if (w && !ms.some(m => ['knn', 'forest', 'nn'].includes(m))) { $('#me').textContent = 'Keep at least one strong model: k-nearest neighbours, random forest or neural network. Without one, no student can pass the challenge.'; return; }
      p.ml = f.ml.value; if (w) p.models = ms; p.instructor = db.teacher = $('#ins').value.trim(); p.wish = $('#wis').value.trim(); if (!p.id) p.id = 'gen-' + P.slug(p.pick.title).slice(0, 24).replace(/-$/, '') + '-' + rnd(); save(); render(true);
    };
  }

  /* ---------- Claude writes the tool ---------- */
  const codeBox = l => pasteBox('code', l, 'Paste the code of Claude here', 'cfile');
  function buildStep() {
    return says(`<h2>Claude writes the tool</h2><p>All your choices are in the text for Claude. It writes the science of the tool. The pages, the marks, the certificate and the faculty building are added here.</p>
      ${three('Claude', 'cl', 'Press Ctrl and V to paste the text, then send. Choose the strongest model that you have.', 'Wait a few minutes until the code is complete, then press <b>copy</b> on the code block.', codeBox('Come back and paste the code'))}`);
  }
  const askClaude = (id, file, v) => prepare(id, () => P.prompt(file, p, v), CLAUDE);
  function wireBuild() { askClaude('cl', 'build', { MODELS: modelNames(p), WISH: p.wish ? `- **Wishes of the instructor:** ${p.wish}` : '' }); wireCode(); }
  function wireCode() {
    const take = t => {
      if (!t.trim()) { $('#code-err').textContent = ''; return; }
      const r = P.code(t), e = $('#code-err');
      if (r.error) {
        e.innerHTML = esc(r.error) + (r.code ? ` <button type="button" class="btn-text" id="again">${ic('copy')} Copy a message for Claude</button>` : '');
        if (r.code) $('#again').onclick = () => { copy(r.cut ? 'Your answer was cut before the end of the code. Write the complete file tool.js again in one JavaScript code block, shorter (below 280 lines), and nothing after it.' : `The code cannot start. JavaScript reports: "${r.detail}". Answer with the complete corrected file in one JavaScript code block, and nothing after it.`); toast('Copied. Paste it into the same chat with Claude, then bring the new code here.'); };
        return;
      }
      p.code = r.code; p.check = null; p.used = false; p.example = false; save(); render(true);
    };
    $('#code').oninput = () => take($('#code').value);
    $('#cfile').onchange = async e => { const f = e.target.files[0]; if (f) take(await f.text()); };
  }

  /* ---------- check, test, download ---------- */
  const failed = () => (p.check ? p.check.done.filter(d => !d.ok) : []);
  const blocked = () => failed().some(d => ['load', 'crash', 'slow', 'challenge', 'pages'].includes(d.key));
  const instead = (l, id) => three('Claude', id, 'Use the same chat, press Ctrl and V, then send.', 'Wait until the new code is complete, then press <b>copy</b> on the code block.', codeBox(l));
  function testStep() {
    if (!p.check) return says(`<h2>Checking your tool</h2><p>Five sample students go through it. This takes less than a minute.</p><div class="busy" role="status"><i></i><span id="now">Starting</span></div>`);
    const bad = failed(), list = `<ul class="checks">${p.check.done.map(d => `<li class="${d.ok ? 'ok' : 'bad'}">${ic(d.ok ? 'ok' : 'bad')}<span>${esc(d.text)}</span></li>`).join('')}</ul>`;
    const table = p.check.rows ? `<details class="show"><summary>Results of each model</summary><table class="res"><tr><th>Model</th><th>${p.check.what === 'accuracy' ? 'Accuracy' : 'R²'} (pass from ${p.check.thr})</th><th>Index (pass from ${p.check.minI})</th></tr>${p.check.rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.v.toFixed(3)}</td><td>${r.ix.toFixed(0)}</td></tr>`).join('')}</table><p>The weakest result of 5 sample students. The index is 0 for the textbook decision and 100 for a perfect one.${p.ml === 'matlab' ? ' These are sample models made here, not the models of MATLAB.' : ''}</p></details>` : '';
    const top = bad.length ? says(`<h2>${blocked() ? 'The tool does not work yet' : 'The tool works, but it is not good enough yet'}</h2>${list}${table}<p>Claude can correct this. The message for it is ready.</p>${instead('Come back and paste the corrected code', 'fx')}`)
      : says(`<h2>Your tool is ready to try</h2>${p.shot ? `<div class="ready"><img src="${p.shot}" alt="The figure of the sign in page" width="440" height="310">${list}</div>` : list}${table}`);
    if (blocked()) return top;
    return top + `<section class="bench" aria-label="Test the tool"><div class="bar"><div class="tabs" role="tablist"><button type="button" role="tab" id="tb-student" aria-controls="fr-student">${ic('student')} Student page</button><button type="button" role="tab" id="tb-admin" aria-controls="fr-admin">${ic('teacher')} Instructor page <em id="wait" hidden></em></button></div><button type="button" class="btn-secondary" id="again-t">${ic('again')} Start again</button><button type="button" class="btn-secondary" id="wide">${ic('full')} <span>Full screen</span></button></div>
      <p class="tip" id="tip"></p><div class="frames" id="frames"></div></section>
      ${says(`<h2>Do you like it?</h2><div class="last"><div><button type="button" class="btn-primary big" id="down">${ic('down')} Download the tool</button><p>One HTML file, <b>${esc(P.slug(p.pick.title))}.html</b>, with the student page and the instructor page.</p></div></div>
      <details class="more"><summary>Change something in the tool</summary><div><label for="chg">What should be different?</label><textarea id="chg" class="field" rows="3" maxlength="1500" placeholder="For example: make the questions easier, use 50 cases, show the pump bigger in the animation"></textarea>${instead('Come back and paste the new code', 'cg')}</div></details>
      <details class="more" id="put" ${p.used ? 'open' : ''}><summary>Put it online for your students</summary><ol class="how">
        <li>Open your GitHub repository and choose the folder for the tool, then <b>Add file</b> and <b>Upload files</b>.</li>
        <li>Drop the downloaded file there and press <b>Commit changes</b>.</li>
        <li>After a minute the tool is online. Students open <code>https://<i>your GitHub Pages address</i>/<i>folder</i>/${esc(P.slug(p.pick.title))}.html</code></li>
        <li>You open the same address with <code>#instructor</code> at the end. The first time, ask the administrator for an instructor account.</li></ol>
        <p>Opened from your computer, or with <code>?demo</code> at the end of the address, the file is a demo and sends nothing. Online, names, IDs and marks are saved in the faculty database of the AI for Engineering tools.</p>
        <details class="show"><summary>Add it to the AI for Engineering portal</summary><p>Put the file in the folder of its program in <b>bau-aitools</b>, then add this line to <b>portal/tools.js</b>, with the right program, code and folder:</p><textarea readonly rows="5" id="reg" aria-label="Line for the portal"></textarea></details></details>`)}`;
  }
  const portalLine = () => { const s = v => JSON.stringify(v); return `  { program: ${s(p.field)}, code: 'XX', course: ${s(p.pick.course || p.field)}, title: ${s(p.pick.title)}, path: 'programs/XX-folder/${P.slug(p.pick.title)}.html?', ml: ${s(p.ml === 'web' ? 'Trained in the page' : 'Trained in MATLAB')}, status: 'pilot' },`; };
  function wireTest() {
    if (!p.check) { const me = p; P.check(p, m => { const n = $('#now'); if (n && me === p) n.textContent = m.text; }).then(r => { me.shot = r.shot || null; delete r.shot; delete r.aitool; me.check = r; if (me === p) { save(); render(true); } else { const now = db.open; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} db.open = now; } }).catch(e => toast(e.message)); return; }
    if (failed().length) askClaude('fx', 'fix', { REPORT: failed().map(d => `- ${d.text} ${d.detail}`).join('\n') });
    if ($('#code')) wireCode();
    if (blocked()) return;
    const chg = () => askClaude('cg', 'change', { WISH: $('#chg').value.trim() || '(write here what you want to change)' }); chg(); $('#chg').oninput = () => { clearTimeout(chg.t); chg.t = setTimeout(chg, 300); }; $('#chg').onchange = chg;
    // two code boxes can stand on one page: the second one, inside "Change something", takes over its own fields
    const boxes = $$('[id="code"]'); if (boxes.length > 1) boxes.forEach((b, i) => { const w = b.closest('.paste'), er = $('.err', w), fi = $('input[type=file]', w); if (!i) return; b.id = 'code2'; $('label', w).htmlFor = 'code2'; $('[data-paste]', w).dataset.paste = 'code2'; const act = t => { const a = $('#code'); a.value = t; a.dispatchEvent(new Event('input')); er.textContent = $('#code-err').textContent; }; b.oninput = () => act(b.value); fi.onchange = async e => { const f = e.target.files[0]; if (f) act(await f.text()); }; });
    $('#reg').value = portalLine();
    $('#down').onclick = async () => { try { const h = await P.page({ ...p, name: p.pick.title }), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([h], { type: 'text/html' })); a.download = P.slug(p.pick.title) + '.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); p.used = true; save(); $('#put').open = true; const r = $('.rail'); if (r) r.outerHTML = rail('use'); toast('Downloaded. Open the file with a double click to see it as a demo.'); } catch (e) { toast(e.message); } };
    frames.go();
  }

  /* ---------- the two pages of the tool, side by side in one place, without access to this site ---------- */
  const frames = (() => {
    let all = {}, win = {}, live = 0;
    const TIP = { student: 'You are the student now. Use the yellow testing helpers to go faster, then let the student in from the instructor page.', admin: 'You are the instructor now. Open the control room and accept the student in the waiting room.' };
    function show(role) {
      for (const r of ['student', 'admin']) { const b = $('#tb-' + r), on = r === role; if (!b) return; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (win[r]) win[r].classList.toggle('hide', !on); }
      $('#tip').textContent = TIP[role];
    }
    function waiting() { const e = $('#wait'); if (!e) return; let n = 0; for (const v of Object.values(all)) { try { const s = JSON.parse(v).students || {}; n += Object.values(s).filter(r => r.profile && (r.status || 'pending') === 'pending').length; } catch {} } e.hidden = !n; e.textContent = n ? `${n} waiting` : ''; }
    async function go() {
      const box = $('#frames'), me = ++live; all = {}; win = {}; box.innerHTML = ''; waiting();
      for (const r of ['student', 'admin']) {
        const h = await P.page({ ...p, name: p.pick.title }, r); if (me !== live) return;
        const f = document.createElement('iframe'); f.id = 'fr-' + r; f.setAttribute('role', 'tabpanel'); f.setAttribute('sandbox', 'allow-scripts allow-forms allow-downloads allow-modals allow-popups'); f.title = r === 'student' ? 'Student page of the tool' : 'Instructor page of the tool'; f.srcdoc = h; box.appendChild(f); win[r] = f;
      }
      show('student');
    }
    addEventListener('message', e => {
      const from = Object.values(win).find(f => f.contentWindow === e.source), d = e.data; if (!from || !d) return;
      if (d.aitool === 'hello') e.source.postMessage({ aitool: 'data', all }, '*');
      if (d.aitool === 'set' && typeof d.k === 'string') { all[d.k] = String(d.v); Object.values(win).forEach(f => { if (f !== from) f.contentWindow.postMessage({ aitool: 'set', k: d.k, v: all[d.k] }, '*'); }); waiting(); }
      if (d.aitool === 'esc' && $('.bench.wide')) wide(false);
      if (d.aitool === 'role') show(d.role === 'admin' ? 'admin' : 'student');
    });
    const wide = on => { const b = $('.bench'); if (!b) return; b.classList.toggle('wide', on); document.documentElement.classList.toggle('locked', on); $('#wide').innerHTML = `${ic(on ? 'small' : 'full')} <span>${on ? 'Close full screen' : 'Full screen'}</span>`; };
    addEventListener('keydown', e => { if (e.key === 'Escape' && $('.bench.wide')) wide(false); });
    return { stop() { live++; win = {}; document.documentElement.classList.remove('locked'); }, go() { go(); for (const r of ['student', 'admin']) { const b = $('#tb-' + r); b.onclick = () => show(r); b.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const o = r === 'student' ? 'admin' : 'student'; show(o); $('#tb-' + o).focus(); } }; } $('#again-t').onclick = go; $('#wide').onclick = () => wide(!$('.bench').classList.contains('wide')); } };
  })();

  /* ---------- my tools ---------- */
  function mine() {
    const d = $('#dlg'); d.innerHTML = `<div class="dlg-top"><h2 id="dlg-title">My tools</h2><button type="button" class="btn-icon" id="dx" aria-label="Close">${ic('x')}</button></div>
      ${db.list.length ? `<ul class="mine">${db.list.map(x => `<li><button type="button" class="open" data-o="${x.key}">${x.shot ? `<img src="${x.shot}" alt="" width="88" height="62">` : `<span class="noimg">${ic('idea')}</span>`}<span><b>${esc(name(x))}</b><small>${esc(x.pick ? x.field + ' · ' : '')}${x.code ? 'tool written' : x.pick ? 'idea chosen' : x.ideas.length ? x.ideas.length + ' ideas' : 'started'} · ${new Date(x.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small></span></button><button type="button" class="btn-icon del" data-d="${x.key}" aria-label="Delete ${esc(name(x))}">${ic('trash')}</button></li>`).join('')}</ul>` : '<p>Nothing here yet. Choose your field and the first tool appears here.</p>'}
      <p class="kept">Kept in this browser only. To keep a tool safe, download it. You can open the file here again later.</p>`;
    $('#dx').onclick = () => d.close();
    $$('[data-o]', d).forEach(b => b.onclick = () => { p = db.list.find(x => x.key === b.dataset.o); d.close(); save(); render(true); });
    $$('[data-d]', d).forEach(b => b.onclick = () => { if (b.dataset.sure) { db.list = db.list.filter(x => x.key !== b.dataset.d); if (p && p.key === b.dataset.d) p = null; if (p) save(); else { db.open = null; save(); render(); } mine(); } else { b.dataset.sure = 1; b.classList.add('sure'); b.textContent = 'Delete?'; } });
    if (!d.open) d.showModal();
  }
  $('#btn-mine').onclick = mine; $('#dlg').onclick = e => { if (e.target === $('#dlg')) $('#dlg').close(); };
  $('#btn-new').onclick = () => { p = null; save(); render(); };
  render();
})();
