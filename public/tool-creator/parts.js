/* AI Tool Creator: the work behind the page. Reads the answers of ChatGPT and Claude, fills in the prompts, and puts one HTML file together */
(function (root) {
  'use strict';

  /* ---------- ideas: ChatGPT's table, copied as Markdown, as cells, or as plain lines ---------- */
  const clean = s => String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
  function split(name) {
    const m = clean(name).replace(/^\d+[.)]\s*/, '').replace(/^\[|\]$/g, '').match(/^(.{2,90}?)\s*(?:\s[—–-]\s|—|:\s)\s*(.{3,140})$/);
    return m ? { course: m[1].replace(/^\[|\]$/g, ''), title: m[2].replace(/^\[|\]$/g, '') } : { course: '', title: clean(name) };
  }
  function ideas(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n'), out = [], add = (a, b) => { const s = split(a), t = clean(b); if (s.title.length > 3 && t.length > 20 && !/^(proposed idea|\[?one or two)/i.test(t) && !/^idea$/i.test(s.title) && !out.some(o => o.title === s.title)) out.push({ ...s, text: t }); };
    for (const l of lines) {
      if (/^\s*\|/.test(l) || (l.match(/\|/g) || []).length >= 2) { const c = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/); if (c.length >= 2 && !/^[\s:|-]+$/.test(l)) add(c[0], c.slice(1).join(' ').replace(/\\\|/g, '|')); }
      else if (l.includes('\t')) { const c = l.split('\t').filter(x => x.trim()); if (c.length >= 2) add(c[0], c.slice(1).join(' ')); }
    }
    if (!out.length) { // a heading line, then its description
      const L = lines.map(l => l.trim()).filter(Boolean);
      for (let i = 0; i < L.length - 1; i++) { const h = clean(L[i].replace(/^[#*\-•\d.)\s]+/, '')); if (h.length < 160 && /\s[—–-]\s/.test(h) && !/^most promising/i.test(h) && clean(L[i + 1]).length > 60) { add(h, L[i + 1]); i++; } }
    }
    const fav = lines.map(clean).find(l => /^most promising/i.test(l));
    if (fav) { const f = fav.toLowerCase(), hit = out.find(o => f.includes(o.title.toLowerCase())); if (hit) hit.fav = true; }
    return out;
  }

  /* ---------- code: Claude's answer, a .js file, or a tool made here before ---------- */
  const START = '/*TOOL-CODE-START*/', END = '/*TOOL-CODE-END*/';
  function code(text) {
    let s = String(text || '').replace(/\r\n/g, '\n').replace(/^\uFEFF/, ''), opts = null;
    if (s.includes(START)) {
      const m = s.match(/window\.AITOOL = (\{.*?\});\n/); try { opts = JSON.parse(m[1]); } catch { opts = null; }
      s = s.slice(s.indexOf(START) + START.length, s.indexOf(END)).replace(/<\\\/script/gi, '</script');
    } else if (s.includes('```')) {
      const parts = s.split(/^[ \t]*```[^\n]*\n?/m).filter((_, i) => i % 2 === 1), best = parts.filter(p => /TOOL/.test(p)).sort((a, b) => b.length - a.length)[0]; if (best) s = best;
    } else { const at = s.search(/\/\*|\/\/|\(function|\(\s*\(?\w*\)?\s*=>|\(root/); if (at > 0) s = s.slice(at); const e = s.lastIndexOf(');'); if (e > 0 && /\n\s*[A-Z][^\n;{}]*$/.test(s.slice(e + 2))) s = s.slice(0, e + 2); }
    s = s.trim();
    if (!s) return { error: 'Nothing was pasted yet.' };
    if (/^\s*</.test(s)) return { error: 'This is a web page, not the code of a tool. Copy only the code block from Claude.' };
    if (!/TOOL\s*=/.test(s) && !/root\.Common|sketchSVG|'use strict'/.test(s)) return { error: 'This does not look like the code of a tool. In Claude, press the copy button at the corner of the code block, then paste here.' };
    try { new Function(s); } catch (e) {
      const cut = !/^\s*\}\s*\)?\s*\(.*\)\s*\)?\s*;?$/.test(s.slice(s.lastIndexOf('\n') + 1));
      return { error: cut ? 'The code stops before its end, so Claude\'s answer was cut.' : 'The code has a writing mistake, so it cannot start.', cut, detail: e.message, code: s };
    }
    if (!/TOOL\s*=/.test(s)) return { error: 'This code does not hold a tool. Copy the whole code block from Claude and paste it again.' };
    return { code: s, opts };
  }

  /* ---------- prompts ---------- */
  const files = {};
  const get = async f => files[f] = files[f] || await fetch('/tool-creator/' + f).then(r => { if (!r.ok) throw new Error(f); return r.text(); }).then(t => t.replace(/\r\n/g, '\n')).catch(e => { delete files[f]; throw new Error('Part of the page could not load. Check the internet connection and try again.'); });
  const fill = (t, v) => t.replace(/\{\{([A-Z]+)\}\}/g, (_, k) => (v[k] === undefined ? '' : v[k])).replace(/\n{3,}/g, '\n\n').trim();
  const sections = t => Object.fromEntries(t.split(/^(?=[A-Z]+:$)/m).map(s => { const i = s.indexOf(':'); return [s.slice(0, i).trim(), s.slice(i + 1).replace(/^\n|\n+$/g, '')]; }));
  async function prompt(name, p, v = {}) {
    const base = { FIELD: p.field, ID: p.id, TITLE: p.pick ? (p.pick.course ? p.pick.course + ' — ' : '') + p.pick.title : '', TEXT: p.pick ? p.pick.text : '' };
    if (name !== 'build') return fill(await get(`prompts/${name}.md`), { ...base, ...v });
    const [common, part, ex] = await Promise.all([get('prompts/build-common.md'), get(p.ml === 'web' ? 'prompts/build-web.md' : 'prompts/build-matlab.md'), get(p.ml === 'web' ? 'examples/web.js' : 'examples/matlab.js')]);
    const s = sections(part); s.STAGE = fill(s.STAGE, { MODELS: v.MODELS });
    return fill(common, { ...base, ...v, ...s, EXAMPLE: ex.trim() });
  }

  /* ---------- one HTML file ---------- */
  const safe = js => js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
  const RUN = ['store', 'common', 'ui', 'report', 'ml', 'lab', 'kit', 'survey', 'predict', 'backend', 'student', 'admin'];
  const escHTML = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function page(p, test) {
    const logo = await getLogo(), js = await Promise.all(RUN.map(f => get(`engine/${f}.js`))), [boot, css, fb, m, svg] = await Promise.all([get('engine/boot.js'), get('engine/engine.css'), get('engine/firebase.json'), p.ml === 'matlab' ? get('engine/exportForWeb.m') : '', fetchScene()]);
    const A = { made: 'AI Tool Creator', name: p.name, ml: p.ml, models: p.ml === 'web' ? p.models : null, instructor: p.instructor || '', field: p.field, pick: p.pick, matlab: m, firebase: JSON.parse(fb), logo, ...(test ? { demo: true, bridge: true, role: test === 'pilot' ? 'student' : test } : {}) };
    const demo = test ? '' : "/* opened from a computer, or with ?demo at the end of the address: nothing is sent, everything stays in this browser */\nwindow.AITOOL.demo = location.protocol === 'file:' || /[?&]demo\\b/.test(location.search);\n";
    const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230a2342'/%3E%3Cpath d='M7 25V13l9-6 9 6v12z' fill='%23d4a72c'/%3E%3Cpath d='M13 25v-7h6v7z' fill='%230a2342'/%3E%3C/svg%3E";
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHTML(p.name)}</title>
<link rel="icon" href="${icon}">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&display=swap" rel="stylesheet">
<style>
${css}
:root { --campus: url("data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}"); }
</style>
</head>
<body>
<div id="app"><div class="login-wrap"><div class="mono muted">Loading…</div></div></div>
<script>
window.AITOOL = ${json(A)};
${demo}</script>
${test === 'pilot' ? `<script>${safe(await get('engine/pilot.js'))}</script>\n` : ''}${js.map((s, i) => `<script>/* ${RUN[i]} */\n${safe(s)}</script>`).join('\n')}
<script>
/* ===== The science of this tool ===== */
${START}
${safe(p.code)}
${END}
</script>
<script>${safe(boot)}</script>${test === 'pilot' ? '<script>const go = window.__start; window.__start = () => { go(); window.pilot(); };</script>' : ''}
</body>
</html>
`;
  }
  const getLogo = async () => files.logo = files.logo || await fetch('/tool-creator/engine/logo.webp').then(r => r.blob()).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.replace(/^data:[^;]*/, 'data:image/webp')); f.readAsDataURL(b); }));
  const fetchScene = async () => files.scene = files.scene || await fetch('/assets/faculty-bau.svg').then(r => r.text());

  /* ---------- the check: numbers in a worker, drawings on a canvas, all inside a closed window (no access to this site) ---------- */
  async function check(p, onStep) {
    const r = await numbers(p, onStep);
    if (!r.done.some(d => !d.ok && ['load', 'crash', 'slow', 'challenge'].includes(d.key))) { onStep({ text: 'A sample student is using every page' }); r.done.push(await walk(p)); }
    return r;
  }
  async function numbers(p, onStep) {
    const run = await Promise.all(['common', 'ml', 'lab', 'kit', 'predict', 'check'].map(f => get(`engine/${f}.js`)));
    const cfg = json({ ml: p.ml, models: p.models, n: 5 }), worker = `self.window = self; self.AITOOL = {};\n${run.slice(0, 5).join('\n;')}\n;${run[5]}\n;try {\n${p.code}\n} catch (e) { self.postMessage({ done: [{ key: 'crash', ok: false, text: 'The code stops with an error.', detail: String(e && e.stack || e).split('\\n').slice(0, 3).join(' | ') }] }); self.close(); }\nrunCheck(${cfg});`;
    const draw = `
      const parentSay = m => parent.postMessage(m, '*'), w = new Worker(URL.createObjectURL(new Blob([document.getElementById('w').textContent], { type: 'text/javascript' })));
      w.onmessage = e => { if (e.data.done) { w.terminate(); const d = e.data; if (!d.done.some(x => x.key === 'crash' || x.key === 'load')) d.done.push(pictures(d)); parentSay({ aitool: 'check', ...d }); } else parentSay({ aitool: 'check', ...e.data }); };
      w.onerror = e => { w.terminate(); parentSay({ aitool: 'check', done: [{ key: 'crash', ok: false, text: 'The code stops with an error.', detail: e.message + ' (line ' + e.lineno + ')' }] }); };
      function pictures(d) {
        try {
          const T = window.TOOL, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), size = (w, h) => { cv.width = w; cv.height = h; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; g.save(); };
          const ink = () => { g.restore(); const a = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0, h = 0; for (let i = 0; i < a.length; i += 4) if (a[i] < 235 || a[i + 1] < 235 || a[i + 2] < 235) { n++; h = (h * 31 + i) | 0; } return { n: n / (a.length / 4), h }; };
          const seen = []; for (const t of [0, .7, 1.9, 3.3, 7.1, 61]) { size(440, 310); T.hero(g, 440, 310, t); seen.push(ink()); }
          size(290, 212); T.hero(g, 290, 212, 1); ink();
          size(440, 310); T.hero(g, 440, 310, 1.2); g.restore(); d.shot = cv.toDataURL('image/png');
          if (seen.some(s => s.n < .004)) return { key: 'pictures', ok: false, text: 'The animated figure is empty.', detail: 'hero() draws almost nothing at some moments (tested t = 0, 0.7, 1.9, 3.3, 7.1, 61).' };
          if (new Set(seen.map(s => s.h)).size < 4) return { key: 'pictures', ok: false, text: 'The figure of the sign in page does not move.', detail: 'hero() draws the same picture at different t.' };
          const p = T.params('202300017'); p._id = '202300017'; const s = Common.defaultConfig(T).challenge, r = T.challenge.run(p, s, 'conventional'), n = r.trace.t.length;
          for (const i of [0, n >> 1, n - 1]) { size(820, T.challenge.sceneHeight || 300); T.challenge.draw(g, 820, T.challenge.sceneHeight || 300, p, r.trace, i, s); if (ink().n < .002) return { key: 'pictures', ok: false, text: 'The animation of the challenge is empty.', detail: 'challenge.draw() draws almost nothing for case ' + i }; }
          const x = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 400">' + T.sketchSVG('#000', '#00f') + '</svg>', 'image/svg+xml'); if (x.querySelector('parsererror')) return { key: 'pictures', ok: false, text: 'The drawing of the certificate has a mistake.', detail: 'sketchSVG is not valid SVG: ' + x.querySelector('parsererror').textContent.slice(0, 160) };
          return { key: 'pictures', ok: true, text: 'The animated figure and the drawings work.' };
        } catch (e) { return { key: 'pictures', ok: false, text: 'A drawing stops with an error.', detail: String(e && e.stack || e).split('\\n').slice(0, 3).join(' | ') }; }
      }`;
    const html = `<!DOCTYPE html><meta charset="utf-8"><body><script type="text/plain" id="w">${safe(worker)}</script><script>window.AITOOL = {};</script>${run.slice(0, 5).map(s => `<script>${safe(s)}</script>`).join('')}<script>try {\n${safe(p.code)}\n} catch (e) { console.error(e); }</script><script>${safe(draw)}</script>`;
    return new Promise(done => {
      const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.className = 'off-screen'; f.title = 'Automatic check'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
      const end = r => { clearTimeout(timer); removeEventListener('message', hear); f.remove(); done(r); };
      const timer = setTimeout(() => end({ done: [{ key: 'slow', ok: false, text: 'The code takes too long, so the check was stopped.', detail: 'The check of 5 student IDs did not finish in 120 s. Look for endless loops and make challenge.run faster (below 1.5 s for each mode).' }] }), 120000);
      const hear = e => { if (e.source !== f.contentWindow || !e.data || e.data.aitool !== 'check') return; if (e.data.done) end(e.data); else onStep(e.data); };
      addEventListener('message', hear); f.srcdoc = html; document.body.appendChild(f);
    });
  }
  /* a sample student uses every page: the parent plays the instructor and lets the student in */
  async function walk(p) {
    const html = await page({ ...p, name: p.pick.title }, 'pilot');
    return new Promise(done => {
      const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts allow-forms'); f.className = 'unseen'; f.title = 'Automatic check'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
      const end = (ok, detail) => { clearTimeout(timer); removeEventListener('message', hear); f.remove(); done({ key: 'pages', ok, text: ok ? 'A sample student finished every page.' : 'A sample student could not finish the pages.', detail: detail || '' }); };
      const timer = setTimeout(() => end(false, 'The pages did not finish in 90 s: training or challenge.run is too slow.'), 90000);
      const hear = e => {
        const d = e.data; if (e.source !== f.contentWindow || !d) return;
        if (d.aitool === 'hello') f.contentWindow.postMessage({ aitool: 'data', all: {} }, '*');
        if (d.aitool === 'set') { try { const o = JSON.parse(d.v); let hit = false; for (const s of Object.values(o.students || {})) if (s.profile && !s.status) { s.status = 'approved'; hit = true; } if (hit) f.contentWindow.postMessage({ aitool: 'set', k: d.k, v: JSON.stringify(o) }, '*'); } catch {} }
        if (d.aitool === 'pilot') end(d.ok, d.ok ? '' : 'On ' + d.where + ': ' + d.detail);
      };
      addEventListener('message', hear); f.srcdoc = html; document.body.appendChild(f);
    });
  }
  const slug = s => String(s || 'tool').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'tool';
  root.Parts = { ideas, code, prompt, page, check, slug, get };
})(window);
