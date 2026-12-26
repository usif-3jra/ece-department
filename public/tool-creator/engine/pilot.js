/* A sample student that goes through every page of a new tool, faster than a person, before the instructor sees it. Never part of the downloaded file */
(function () {
  'use strict';
  let now = 0; performance.now = () => now;
  window.requestAnimationFrame = f => setTimeout(() => { now += 150; f(now); }, 6); window.cancelAnimationFrame = id => clearTimeout(id); window.scrollTo = () => {};
  const err = [], note = e => { const s = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); if (err.length < 3 && !err.includes(s)) err.push(s); };
  addEventListener('error', e => note(e.error || e.message)); addEventListener('unhandledrejection', e => note(e.reason)); console.error = (...a) => note(a.find(x => x instanceof Error) || a.join(' '));
  const $ = s => document.querySelector(s), sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, what, s = 25) => { for (let i = 0; i < s * 20; i++) { if (err.length) throw new Error('page error'); const v = f(); if (v) return v; await sleep(50); } throw new Error('"' + what + '" did not appear'); };
  const press = async (s, what) => { const b = await until(() => { const e = $(s); return e && !e.disabled && e; }, what || s); b.click(); await sleep(60); };
  let where = 'the sign in page';
  const words = () => { const m = document.getElementById('app').innerText.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object \w+\]).{0,20}/); if (m) throw new Error('the page prints "' + m[0].trim() + '"'); };
  const survey = async () => { await until(() => $('#sv-go'), 'survey'); document.querySelectorAll('.sq').forEach(q => { const r = q.querySelector('input[type=radio]'); if (r) r.click(); }); await press('#sv-go'); await sleep(150); };
  window.pilot = async () => {
    try {
      await press('.demo-help button', 'sign in'); await press('#go'); await until(() => $('#sv-go') || $('#stage'), 'first page'); if ($('#sv-go')) await survey();
      await until(() => $('#stage') && $('#stage').children.length, 'first stage');
      for (let k = 0; k < 6; k++) {
        await sleep(120); const kind = $('#bench') ? 'lab' : $('#mf') ? 'matlab' : $('#rc') ? 'challenge' : $('#postsv') ? 'end' : $('input[data-k]') ? 'sheet' : '';
        if (!kind) throw new Error('unknown page'); if (kind === 'end') break;
        if (kind === 'sheet') { where = 'the questions, stage ' + (k + 1); words(); await press('.demo-help button', 'answers'); await press('#sub'); if (await until(() => $('#msg').innerText.trim(), 'marks') && document.querySelectorAll('input[data-k]:not(:disabled)').length) throw new Error('correct answers are not accepted'); }
        if (kind === 'lab') { where = 'the model stage'; await press('#kbt', 'bench test button'); await press('#kba', 'bench reading'); words(); await press('#bench .demo-help button', 'readings'); await press('#gen'); await press('#train'); await until(() => $('#pick'), 'trained models'); words(); await press('#go'); await until(() => $('#mlres .metric'), 'result of the model'); }
        if (kind === 'matlab') { where = 'the MATLAB stage'; words(); await press('#mlres ~ .demo-help button, .demo-help button', 'sample model'); await until(() => /passed|✔|✘/.test($('#mlres').innerText), 'result of the model', 40); }
        if (kind === 'challenge') { where = 'the challenge'; words(); if ($('#kpt')) { await press('#kpt'); await until(() => $('#kpo').innerText.trim(), 'result of the single case'); } await press('#rc'); await press('#rm'); await until(() => /index/i.test($('#out').innerText), 'result of the challenge'); await sleep(1200); }
        words(); if (err.length) throw new Error('page error');
        await until(() => $('[data-next]'), 'button to the next stage', 8); [...document.querySelectorAll('[data-next]')].pop().click();
      }
      where = 'the results'; await survey(); await until(() => /Total/.test(document.body.innerText), 'marks'); words();
      if ($('#gen')) { await press('#gen'); await until(() => $('#certificate svg'), 'certificate'); }
      where = 'the report'; let rep = null; window.Report.open = (T, rec, cfg) => { rep = window.Report.build(T, rec, cfg, null); }; await press('#rep'); await until(() => rep, 'report', 10); const rm = new DOMParser().parseFromString(rep, 'text/html'); rm.querySelectorAll('script,style').forEach(e => e.remove()); const bad = rm.body.textContent.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object \w+\]).{0,20}/); if (bad) throw new Error('the report prints "' + bad[0].trim() + '"');
      if (err.length) throw new Error('page error');
      parent.postMessage({ aitool: 'pilot', ok: true }, '*');
    } catch (e) { parent.postMessage({ aitool: 'pilot', ok: false, where, detail: err.length ? err.join(' || ') : e.message }, '*'); }
  };
})();
