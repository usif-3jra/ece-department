/* AI for Engineering — student experience survey (v1.0, Y. Ajra)
   Pre-survey in the waiting room (Q1–Q2, baseline), post-survey before results (Q1–Q5 + optional comment).
   Same Q1–Q2 before and after → learning gain; Q3–Q5 → tool quality; Q5 = faculty KPI K5 ("AI task helpful").
   Used by every tool's student page and by the instructor "Survey" tab. Plain script → window.Survey. */
(function (root) {
  'use strict';
  const SCALE = ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree'];
  const Q = topic => [
    { k: 'q1', dim: 'Topic understanding', pre: true, text: `I can confidently apply ${topic} to solve engineering problems.` },
    { k: 'q2', dim: 'AI understanding', pre: true, text: 'I understand how machine learning can be used to solve an engineering problem.' },
    { k: 'q3', dim: 'Style', pre: false, text: 'The tool\'s design (layout, visuals, animations) is clear and engaging.' },
    { k: 'q4', dim: 'Ease of use', pre: false, text: 'The tool was easy to use: the steps and instructions were clear.' },
    { k: 'q5', dim: 'Learning benefit', pre: false, text: 'This AI-based activity helped me learn something new in this course.' }
  ];
  const topicOf = T => T.surveyTopic || T.subtitle || T.title;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- student form ---------- */
  function formHTML(T, kind) {
    const qs = Q(topicOf(T)).filter(q => kind === 'post' || q.pre);
    return `<div class="survey"><style>.survey .sq{margin:14px 0}.survey .sq p{margin:0 0 6px}.survey .opts{display:flex;gap:6px;flex-wrap:wrap}
      .survey .opts label{border:1.5px solid #c9d3e1;padding:6px 10px;cursor:pointer;font-size:12.5px;background:#fff}.survey .opts input{margin-right:5px}
      .survey .opts label:has(input:checked){border-color:#0d2b55;background:#eef4fb}</style>
      ${qs.map((q, i) => `<div class="sq"><p><b>${i + 1}.</b> ${esc(q.text)}</p><div class="opts">${SCALE.map((s, v) => `<label><input type="radio" name="${q.k}" value="${v + 1}">${v + 1} · ${s}</label>`).join('')}</div></div>`).join('')}
      ${kind === 'post' ? '<div class="sq"><p>Any comment or suggestion to improve the tool? <span class="muted small">(optional)</span></p><textarea id="sv-c" rows="3" maxlength="500" style="width:100%;font:inherit;padding:8px;border:1.5px solid #c9d3e1"></textarea></div>' : ''}
      <div id="sv-msg"></div><button class="btn primary" id="sv-go">SUBMIT SURVEY</button></div>`;
  }
  function wire(el, T, kind, onSubmit) {
    const qs = Q(topicOf(T)).filter(q => kind === 'post' || q.pre), b = el.querySelector('#sv-go');
    b.onclick = async () => {
      const out = { at: Date.now() };
      for (const q of qs) { const v = el.querySelector(`input[name="${q.k}"]:checked`); if (!v) { el.querySelector('#sv-msg').innerHTML = '<div class="msg warn">Please answer every question.</div>'; return; } out[q.k] = Number(v.value); }
      const c = el.querySelector('#sv-c'); if (c && c.value.trim()) out.comment = c.value.trim().slice(0, 500);
      b.disabled = true;
      try { await onSubmit(out); } catch (e) { b.disabled = false; el.querySelector('#sv-msg').innerHTML = `<div class="msg bad">${esc(e.message)}</div>`; }
    };
  }

  /* ---------- KPIs ---------- */
  const mean = a => a.length ? a.reduce((u, v) => u + v, 0) / a.length : null;
  function kpis(list) { // list: [{survey:{pre,post}, finished:bool}]
    const pre = list.filter(r => r.survey && r.survey.pre), post = list.filter(r => r.survey && r.survey.post), fin = list.filter(r => r.finished);
    const both = list.filter(r => r.survey && r.survey.pre && r.survey.post);
    const dim = k => { const v = post.map(r => r.survey.post[k]); return { n: v.length, mean: mean(v), agree: v.length ? 100 * v.filter(x => x >= 4).length / v.length : null }; };
    const gain = k => {
      const a = both.map(r => r.survey.pre[k]), b = both.map(r => r.survey.post[k]), mPre = mean(a), mPost = mean(b);
      return { n: both.length, pre: mPre, post: mPost, delta: mPre === null ? null : mPost - mPre, g: mPre === null || mPre >= 5 ? null : (mPost - mPre) / (5 - mPre), improved: both.length ? 100 * both.filter(r => r.survey.post[k] > r.survey.pre[k]).length / both.length : null };
    };
    const q3 = dim('q3'), q4 = dim('q4'), q5 = dim('q5'), exp = post.length ? mean(post.map(r => (r.survey.post.q3 + r.survey.post.q4 + r.survey.post.q5) / 3)) : null;
    return { registered: list.length, preN: pre.length, postN: post.length, finished: fin.length, preRate: list.length ? 100 * pre.length / list.length : null, postRate: fin.length ? 100 * post.length / fin.length : null,
      topic: gain('q1'), ai: gain('q2'), style: q3, ease: q4, benefit: q5, k5: q5.agree, tei: exp === null ? null : 100 * (exp - 1) / 4 };
  }

  /* ---------- instructor pane ---------- */
  const f = (v, d = 2) => v === null || v === undefined || !isFinite(v) ? '—' : (+v).toFixed(d);
  function card(title, big, sub, cls) { return `<div class="metric ${cls || ''}"><span>${title}</span><b>${big}</b><div class="small muted">${sub}</div></div>`; }
  function pane(el, T, list, opt = {}) {
    const K = kpis(list), qs = Q(topicOf(T)), tgt = opt.k5Target ?? 70;
    const dist = (k, kind) => { const c = [0, 0, 0, 0, 0]; list.forEach(r => { const s = r.survey && r.survey[kind]; if (s && s[k]) c[s[k] - 1]++; }); return c; };
    const bar = (c, col) => { const t = c.reduce((u, v) => u + v, 0) || 1; return `<div style="display:flex;height:14px;width:220px;border:1px solid #c9d3e1">${c.map((v, i) => `<div title="${SCALE[i]}: ${v}" style="width:${100 * v / t}%;background:${col[i]}"></div>`).join('')}</div>`; };
    const pal = ['#b8322a', '#e0a39e', '#c9d3e1', '#8fb3e0', '#0d2b55'];
    const gainCell = g => `${f(g.pre)} → ${f(g.post)} <span class="muted small">(Δ ${g.delta === null ? '—' : (g.delta >= 0 ? '+' : '') + f(g.delta)}, g = ${f(g.g)})</span>`;
    el.innerHTML = `<section class="sheet"><div class="sheet-label">STUDENT SURVEY — KPIs</div><h2>How useful is this tool?</h2>
      <p class="lead">Before the tool (waiting room) students answer Q1–Q2; after the challenge and before their results they answer Q1–Q5 again with an optional comment. All answers are on a 1–5 agreement scale. Gains are self-reported; they complement, and do not replace, the marks.</p>
      <div class="grid3">
        ${card('K5 · AI ACTIVITY HELPFUL', K.k5 === null ? '—' : f(K.k5, 1) + ' %', `students answering 4–5 to Q5 · target ≥ ${tgt} %`, K.k5 === null ? '' : K.k5 >= tgt ? 'ok' : 'warn')}
        ${card('TOOL EXPERIENCE INDEX', K.tei === null ? '—' : f(K.tei, 1) + ' / 100', 'mean of style, ease of use and learning benefit, rescaled 1–5 → 0–100')}
        ${card('RESPONSE RATE', `${K.preN} pre · ${K.postN} post`, `${f(K.preRate, 0)} % of ${K.registered} registered · ${f(K.postRate, 0)} % of ${K.finished} who finished`)}
        ${card('TOPIC UNDERSTANDING (Q1)', K.topic.n ? (K.topic.delta >= 0 ? '+' : '') + f(K.topic.delta) : '—', `pre ${f(K.topic.pre)} → post ${f(K.topic.post)} · normalized gain g = ${f(K.topic.g)} · ${f(K.topic.improved, 0)} % improved (n = ${K.topic.n})`)}
        ${card('AI UNDERSTANDING (Q2)', K.ai.n ? (K.ai.delta >= 0 ? '+' : '') + f(K.ai.delta) : '—', `pre ${f(K.ai.pre)} → post ${f(K.ai.post)} · normalized gain g = ${f(K.ai.g)} · ${f(K.ai.improved, 0)} % improved (n = ${K.ai.n})`)}
        ${card('STYLE · EASE OF USE', `${f(K.style.mean)} · ${f(K.ease.mean)}`, `mean of 5 · agree (4–5): ${f(K.style.agree, 0)} % · ${f(K.ease.agree, 0)} %`)}
      </div>
      <h3>Answers by question</h3><div class="tbl-wrap"><table class="spec"><tr><th>#</th><th>DIMENSION</th><th>QUESTION</th><th>BEFORE</th><th>AFTER</th><th>MEAN</th></tr>
      ${qs.map((q, i) => { const a = dist(q.k, 'post'), b = q.pre ? dist(q.k, 'pre') : null, g = q.k === 'q1' ? K.topic : q.k === 'q2' ? K.ai : null, d = [K.style, K.ease, K.benefit][i - 2];
        return `<tr><td class="mono">Q${i + 1}</td><td>${q.dim}</td><td class="small">${esc(q.text)}</td><td>${b ? bar(b, pal) : '<span class="muted small">after only</span>'}</td><td>${bar(a, pal)}</td><td class="num">${g ? gainCell(g) : f(d.mean)}</td></tr>`; }).join('')}
      </table></div><p class="small muted">Bars: red = strongly disagree … navy = strongly agree; hover a segment for its count. g = (post − pre)/(5 − pre), class means of students who answered both surveys.</p>
      <h3>Responses</h3><div class="row"><button class="btn" id="sv-csv">⬇ SURVEY (CSV)</button></div>
      <div class="tbl-wrap"><table class="spec"><tr><th>STUDENT</th><th>ID</th><th>PRE Q1</th><th>PRE Q2</th>${qs.map((q, i) => `<th>POST Q${i + 1}</th>`).join('')}<th>MARK %</th><th>COMMENT</th></tr>
      ${list.filter(r => r.survey && (r.survey.pre || r.survey.post)).map(r => { const a = r.survey.pre || {}, b = r.survey.post || {};
        return `<tr><td>${esc(r.name)}</td><td class="mono">${esc(r.id)}</td><td class="num">${a.q1 ?? '—'}</td><td class="num">${a.q2 ?? '—'}</td>${qs.map(q => `<td class="num">${b[q.k] ?? '—'}</td>`).join('')}<td class="num">${r.pct === null || r.pct === undefined ? '—' : f(r.pct, 1)}</td><td class="small">${esc(b.comment || '')}</td></tr>`; }).join('') || '<tr><td colspan="11" class="muted">No responses yet.</td></tr>'}
      </table></div></section>`;
    el.querySelector('#sv-csv').onclick = () => {
      const rows = [['name', 'id', 'pre_q1', 'pre_q2', 'pre_at', 'post_q1', 'post_q2', 'post_q3', 'post_q4', 'post_q5', 'post_at', 'mark_pct', 'comment']].concat(list.map(r => { const a = (r.survey && r.survey.pre) || {}, b = (r.survey && r.survey.post) || {};
        return [r.name, r.id, a.q1 ?? '', a.q2 ?? '', a.at ? new Date(a.at).toISOString() : '', b.q1 ?? '', b.q2 ?? '', b.q3 ?? '', b.q4 ?? '', b.q5 ?? '', b.at ? new Date(b.at).toISOString() : '', r.pct ?? '', (b.comment || '').replace(/"/g, '""')]; }));
      const csv = rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? `"${v}"` : v).join(',')).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `${T.id || 'tool'}_survey.csv`; a.click();
    };
  }
  root.Survey = { questions: Q, topicOf, formHTML, wire, kpis, pane, SCALE };
})(typeof window !== 'undefined' ? window : globalThis);
