/* General Engineering — Physics I / Engineering Mechanics — Projectile Launcher Challenge (AI for Engineering)
   Sheet: drag-free projectile formulas. Bench: a real ball with air drag. The ML model learns range(angle, speed) from
   the student's launches; the challenge aims 100 shots at targets — textbook formula versus the trained model. */
(function (root) {
  'use strict';
  const C = root.Common, K = root.Kit, g0 = 9.81, RHO = 1.2;
  const BALLS = [{ name: 'baseball', m: 0.145, d: 0.074, Cd: 0.35 }, { name: 'cricket ball', m: 0.16, d: 0.072, Cd: 0.45 }, { name: 'softball', m: 0.19, d: 0.097, Cd: 0.40 }, { name: 'tennis ball', m: 0.058, d: 0.067, Cd: 0.55 }];
  const TH = [10, 80], VV = [5, 30], NHID = 300;
  const rad = d => d * Math.PI / 180, f2 = x => C.fmt(x, 4);

  function params(id) {
    const R = C.rng('AIENG|proj|' + id), b = R.pick(BALLS), p = { ball: b.name, m: b.m, d: b.d, Cd: b.Cd };
    p.k = RHO * b.Cd * Math.PI * b.d * b.d / 4 / (2 * b.m); // drag constant [1/m]: a_drag = k·v²
    p.v1 = R.pick([12, 14, 16, 18, 20, 22]); p.th1 = R.pick([25, 30, 35, 40, 50, 55, 60]); p.D1 = R.pick([20, 25, 30, 35, 40]);
    p.seed = Math.floor(R() * 1e9); return p;
  }
  /* ---------- physics: point mass with quadratic drag, RK4 ---------- */
  function fly(p, th, v0, path) {
    let x = 0, y = 0, vx = v0 * Math.cos(rad(th)), vy = v0 * Math.sin(rad(th)), t = 0; const dt = 0.01, k = p.k;
    const acc = (vx, vy) => { const s = Math.hypot(vx, vy); return [-k * s * vx, -g0 - k * s * vy]; };
    if (path) path.push([0, 0]);
    for (let i = 0; i < 20000; i++) {
      const a1 = acc(vx, vy), a2 = acc(vx + a1[0] * dt / 2, vy + a1[1] * dt / 2), a3 = acc(vx + a2[0] * dt / 2, vy + a2[1] * dt / 2), a4 = acc(vx + a3[0] * dt, vy + a3[1] * dt);
      const nx = x + dt * (vx + dt / 6 * (a1[0] + a2[0] + a3[0])), ny = y + dt * (vy + dt / 6 * (a1[1] + a2[1] + a3[1]));
      vx += dt / 6 * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]); vy += dt / 6 * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]); t += dt;
      if (ny < 0 && i > 0) { const f = y / (y - ny), X = x + f * (nx - x); if (path) path.push([X, 0]); return { R: X, T: t - dt + f * dt }; }
      x = nx; y = ny; if (path && i % 3 === 0) path.push([x, y]);
    }
    return { R: x, T: t };
  }
  const rangeTrue = (p, th, v0) => fly(p, th, v0).R;
  const rangeFormula = (th, v0) => v0 * v0 * Math.sin(2 * rad(th)) / g0;
  const thFormula = (D, v0) => { const s = g0 * D / (v0 * v0); return s >= 1 ? 45 : 0.5 * Math.asin(s) * 180 / Math.PI; };
  function maxRange(p, v0) { let b = 0; for (let th = 15; th <= 55; th += 1) b = Math.max(b, rangeTrue(p, th, v0)); return b; }

  function rowOf(p, th, v0, R, noise) { const r = rangeTrue(p, th, v0); return [th, v0, C.roundTo(r * (1 + noise * R.normal()), 0.01)]; }
  function genRows(p, id, n, noise) { const out = []; for (let i = 0; i < n; i++) { const R = C.rng(`AIENG|proj|gen|${id}|${i}`); out.push(rowOf(p, C.roundTo(R.uniform(...TH), 1), C.roundTo(R.uniform(...VV), 0.1), R, noise)); } return out; }
  function hiddenSet(p, id, noise) { const out = []; for (let i = 0; i < NHID; i++) { const R = C.rng(`AIENG|proj|hidden|${id}|${i}`); out.push(rowOf(p, R.uniform(...TH), R.uniform(...VV), R, noise)); } return out; }

  /* ---------- sheet ---------- */
  const sh1 = {
    id: 'proj', title: 'Projectile motion without air resistance', short: 'R, H, T, launch speed',
    lead: p => `Your launcher fires a ${p.ball} from ground level at v<sub>0</sub> = ${p.v1} m/s and θ = ${p.th1}°. Ignore air resistance and use g = 9.81 m/s².`,
    keys: [{ key: 'R', label: 'Horizontal range R', unit: 'm' }, { key: 'H', label: 'Maximum height H', unit: 'm' }, { key: 'T', label: 'Time of flight T', unit: 's' }, { key: 'V', label: p => `Launch speed to reach ${p.D1} m at 45°`, unit: 'm/s' }],
    answers: p => { const s = Math.sin(rad(p.th1)); return { R: rangeFormula(p.th1, p.v1), H: p.v1 * p.v1 * s * s / (2 * g0), T: 2 * p.v1 * s / g0, V: Math.sqrt(g0 * p.D1) }; },
    solution: p => { const a = sh1.answers(p); return `<p>R = v<sub>0</sub>² sin 2θ / g = <b>${f2(a.R)} m</b>; H = v<sub>0</sub>² sin²θ / (2g) = <b>${f2(a.H)} m</b>; T = 2v<sub>0</sub> sin θ / g = <b>${f2(a.T)} s</b>; at 45°, R = v<sub>0</sub>²/g, so v<sub>0</sub> = √(g·${p.D1}) = <b>${f2(a.V)} m/s</b>.</p>`; }
  };
  sh1.keys[3].label = 'Launch speed to reach the target distance D at 45°';
  const lead1 = sh1.lead; sh1.lead = p => lead1(p) + ` The target distance for question 4 is D = ${p.D1} m.`;

  /* ---------- drawings ---------- */
  /* animated figure: one shot after another, textbook against real ball ---------- */
  function hero(g, W, H, t) {
    const h = Math.min(H, W * 0.56); g.translate(0, (H - h) / 2); H = h;
    const T = 3.6, n = Math.floor(t / T), th = [45, 32, 58][n % 3], v0 = 24, p = { k: 0.0075 }, e = Math.min(1, (t % T) / 2.4), real = [], book = [];
    fly(p, th, v0, real);
    const Tb = 2 * v0 * Math.sin(rad(th)) / g0; for (let i = 0; i <= 60; i++) { const q = i / 60 * Tb; book.push([v0 * Math.cos(rad(th)) * q, v0 * Math.sin(rad(th)) * q - g0 * q * q / 2]); }
    scene(g, W, H, { xmax: 66, ymax: 30, th, target: real[real.length - 1][0], e, paths: [{ path: book, color: '#8a99ad', dash: [6, 5] }, { path: real, color: '#0b6bd3' }] });
    g.font = '600 12px IBM Plex Sans, sans-serif'; g.fillStyle = '#5a7293'; g.fillText('textbook, no air', 14, 20); g.fillStyle = '#0b6bd3'; g.fillText('real ball', 14, 38);
  }
  function sketchSVG(col) {
    return `<g fill="none" stroke="${col}" stroke-width="1.6"><path d="M20 300 H400"/><path d="M40 300 l18 -26 l10 6 l-14 22"/><path d="M60 276 Q190 60 330 300" stroke-dasharray="6 5"/>
      <path d="M60 276 Q200 120 300 300"/><path d="M330 300 V250 l26 9 l-26 9"/></g><g fill="${col}"><circle cx="300" cy="300" r="6"/></g>
      <g font-family="IBM Plex Mono,monospace" font-size="12.5" fill="${col}" text-anchor="middle"><text x="215" y="110">textbook (no air)</text><text x="230" y="205">real ball</text><text x="340" y="240">target</text></g>`;
  }
  function systemHTML(p) {
    return `<p class="lead">A launcher fires a ball at an angle θ and speed v<sub>0</sub>. The textbook formula ignores air; your real ball feels air drag, so it lands short — by an amount that depends on the angle and the speed. You will measure the real ball, let a model learn its range, and then use the model to hit targets.</p>
      <table class="spec"><tr><th>ITEM</th><th>YOUR LAUNCHER</th></tr><tr><td>Ball</td><td>${p.ball} (${p.m * 1000} g, Ø ${p.d * 1000} mm)</td></tr><tr><td>Launch angle θ</td><td>${TH[0]}° … ${TH[1]}°</td></tr><tr><td>Launch speed v<sub>0</sub></td><td>${VV[0]} … ${VV[1]} m/s</td></tr>
      <tr><td>Measured</td><td>landing distance R (tape measure)</td></tr><tr><td>Model input → output</td><td class="mono">θ, v<sub>0</sub> → R</td></tr></table>`;
  }
  // scene: ground, launcher, optional target flag, trajectory path (portion e)
  function scene(g, W, H, o) {
    const xm = o.xmax, pad = 34, sx = (W - pad - 20) / xm, base = H - 30, sy = Math.min(sx, (H - 50) / Math.max(5, o.ymax || xm * 0.5));
    const X = x => pad + x * sx, Y = y => base - y * sy;
    g.strokeStyle = '#0d2b55'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(10, base); g.lineTo(W - 6, base); g.stroke();
    g.fillStyle = '#556'; g.font = '10.5px IBM Plex Mono, monospace';
    for (let d = 0; d <= xm; d += xm > 60 ? 20 : 10) { g.fillRect(X(d), base, 1, 5); g.fillText(d + ' m', X(d) - 8, base + 17); }
    g.save(); g.translate(X(0), base); g.rotate(-rad(o.th || 45)); g.fillStyle = '#0d2b55'; g.fillRect(-4, -5, 26, 10); g.restore();
    if (o.target != null) { g.strokeStyle = '#b8322a'; g.beginPath(); g.moveTo(X(o.target), base); g.lineTo(X(o.target), base - 30); g.stroke(); g.fillStyle = '#b8322a'; g.beginPath(); g.moveTo(X(o.target), base - 30); g.lineTo(X(o.target) + 14, base - 25); g.lineTo(X(o.target), base - 20); g.fill(); }
    (o.paths || []).forEach(pp => {
      const pts = pp.path, n = Math.max(1, Math.floor(pts.length * (o.e ?? 1)));
      g.strokeStyle = pp.color; g.setLineDash(pp.dash || []); g.lineWidth = 1.8; g.beginPath(); for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](X(pts[i][0]), Y(pts[i][1])); g.stroke(); g.setLineDash([]);
      const q = pts[n - 1]; g.fillStyle = pp.color; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 4, 0, 7); g.fill();
    });
    return { X, Y, base };
  }

  /* ---------- bench ---------- */
  function bench(el, ctx) {
    const p = ctx.p;
    K.bench(el, ctx, {
      tag: 'proj', height: 250, animMs: 1300,
      text: `Your ${p.ball} on the launcher. Set the angle and the speed, press RUN TEST and read the landing distance on the tape.`,
      sliders: [{ key: 'th', label: 'Angle θ', min: TH[0], max: TH[1], step: 1, def: 45, unit: '°' }, { key: 'v', label: 'Speed v<sub>0</sub>', min: VV[0], max: VV[1], step: 0.5, def: 18, unit: 'm/s' }],
      measure: (v, R, noise) => rowOf(p, v.th, v.v, R, noise),
      readout: r => `θ = ${r[0]}°, v<sub>0</sub> = ${r[1]} m/s → the ball lands at <b>R = ${r[2]} m</b> (the drag-free formula says ${f2(rangeFormula(r[0], r[1]))} m)`,
      draw: (g, W, H, v, row, e) => {
        const path = []; fly(p, v.th, v.v, path); const fp = []; for (let k = 0; k <= 40; k++) { const t = k / 40 * 2 * v.v * Math.sin(rad(v.th)) / g0; fp.push([v.v * Math.cos(rad(v.th)) * t, v.v * Math.sin(rad(v.th)) * t - g0 * t * t / 2]); }
        const xm = Math.max(20, Math.ceil(rangeFormula(45, VV[1]) / 10) * 10 * 0.75);
        scene(g, W, H, { xmax: xm, ymax: xm * 0.45, th: v.th, e: e ?? 1, paths: row || e !== undefined ? [{ path: fp, color: '#9aa7b8', dash: [5, 4] }, { path, color: '#0b6bd3' }] : [] });
        g.fillStyle = '#0d2b55'; g.font = '11px IBM Plex Mono, monospace'; g.fillText('dashed = textbook (no air) · blue = your real ball', 40, 16);
      }
    });
  }
  const SPEC = {
    toolId: 'example-projectile', nIn: 2, nHidden: NHID, minManual: 3, benchTitle: 'Bench — your launcher',
    models: ['linear', 'knn', 'tree', 'forest', 'nn'], allModelsChecked: true,
    targets: [{ key: 'R', label: 'Landing distance R', unit: 'm', range: p => [0, rangeFormula(45, VV[1]) * 0.8] }],
    features: { raw: { label: 'Angle and speed', short: 'θ, v0', f: x => [x[0], x[1]] } },
    cols: [{ h: 'θ [°]', v: r => r[0], t: 'f' }, { h: 'v<sub>0</sub> [m/s]', v: r => r[1], t: 'f' }, { h: 'R [m]', v: r => r[2], t: 'g' }],
    csvHeader: ['angle_deg', 'speed_mps', 'range_m'], genRows, hiddenSet,
    refs: () => [{ name: 'Textbook formula v₀² sin2θ / g', f: x => [rangeFormula(x[0], x[1])] }],
    intro: 'Everything in this stage runs in your browser. <b>1</b> launch your ball at different angles and speeds and record at least three landings, <b>2</b> let the tool complete the dataset, <b>3</b> train the models and compare them with the textbook formula, <b>4</b> submit your best model.',
    genNote: `Generated rows are more launches of the same ball at random angles (${TH[0]}–${TH[1]}°) and speeds (${VV[0]}–${VV[1]} m/s), measured like yours.`,
    bench
  };

  /* ---------- challenge: hit 100 targets ---------- */
  function targets(p, s) {
    const R = C.rng(`AIENG|proj|targets|${p.seed}`), cache = {};
    return Array.from({ length: s.targets || 100 }, () => { const v = C.roundTo(R.uniform(14, 30), 0.5), key = v.toFixed(1); cache[key] = cache[key] || maxRange(p, v); return { v, D: C.roundTo(cache[key] * R.uniform(0.5, 0.9), 0.1) }; });
  }
  function aim(mode, p, t) {
    if (mode === 'conventional') return thFormula(t.D, t.v);
    if (mode === 'reference') return K.invert(th => rangeTrue(p, th, t.v), TH[0], 60, t.D, { first: true, n: 50 });
    return K.invert(th => mode([th, t.v])[0], TH[0], TH[1], t.D, { first: true, n: 280 });
  }
  function run(p, s, mode) {
    const tr = { t: [], D: [], L: [], miss: [], th: [], v: [] };
    targets(p, s).forEach((t, i) => { const th = aim(mode, p, t), L = rangeTrue(p, th, t.v); tr.t.push(i + 1); tr.D.push(t.D); tr.L.push(L); tr.miss.push(Math.abs(L - t.D)); tr.th.push(th); tr.v.push(t.v); });
    const n = tr.t.length, mm = K.mean(tr.miss);
    return { trace: tr, cost: mm, metrics: { miss: mm, hits: 100 * tr.miss.filter(m => m <= 1).length / n, worst: Math.max(...tr.miss), short: 100 * tr.L.filter((L, i) => L < tr.D[i] - 1).length / n } };
  }
  function draw(ctx, W, H, p, tr, i) {
    const path = []; fly(p, tr.th[i], tr.v[i], path); const xm = Math.max(...tr.D) * 1.2;
    scene(ctx, W, H, { xmax: xm, ymax: xm * 0.4, th: tr.th[i], target: tr.D[i], paths: [{ path, color: tr.miss[i] <= 1 ? '#0f7a55' : '#b8322a' }] });
    ctx.fillStyle = '#0d2b55'; ctx.font = '600 13px IBM Plex Mono, monospace';
    ctx.fillText(`shot ${tr.t[i]} / ${tr.t.length} · v0 ${tr.v[i]} m/s · aim ${tr.th[i].toFixed(1)}° · target ${tr.D[i]} m · landed ${tr.L[i].toFixed(1)} m`, 16, 20);
    const hits = tr.miss.slice(0, i + 1).filter(m => m <= 1).length; ctx.fillStyle = '#0f7a55'; ctx.fillText(`hits so far: ${hits} / ${i + 1}`, 16, 40);
  }
  function playground(el, ctx) {
    const p = ctx.p;
    K.playground(el, ctx, {
      title: 'Aim at any target', text: 'Choose a target distance and the launcher speed. Your model picks the angle; the textbook formula picks its own. Then both balls fly.',
      sliders: [{ key: 'D', label: 'Target D', min: 5, max: 60, step: 0.5, def: 25, unit: 'm' }, { key: 'v', label: 'Speed v<sub>0</sub>', min: 12, max: 30, step: 0.5, def: 22, unit: 'm/s' }],
      evaluate: (v, model) => {
        const t = { D: v.D, v: v.v }, reach = maxRange(p, v.v), thm = aim(model, p, t), thf = aim('conventional', p, t), Lm = rangeTrue(p, thm, v.v), Lf = rangeTrue(p, thf, v.v);
        const pm = [], pf = []; fly(p, thm, v.v, pm); fly(p, thf, v.v, pf);
        return { head: ['', 'angle', 'lands at', 'miss'], rows: [['Your model', thm.toFixed(1) + '°', Lm.toFixed(2) + ' m', Math.abs(Lm - v.D).toFixed(2) + ' m'], ['Textbook formula', thf.toFixed(1) + '°', Lf.toFixed(2) + ' m', Math.abs(Lf - v.D).toFixed(2) + ' m'], ...(v.D > reach ? [['Note', '—', `max reach ${reach.toFixed(1)} m`, 'out of range']] : [])],
          draw: (g, W, H, e) => { const xm = Math.max(v.D, Lm, Lf) * 1.2; scene(g, W, H, { xmax: xm, ymax: xm * 0.45, th: thm, target: v.D, e, paths: [{ path: pf, color: '#9aa7b8', dash: [5, 4] }, { path: pm, color: '#0b6bd3' }] }); g.fillStyle = '#0d2b55'; g.font = '11px IBM Plex Mono, monospace'; g.fillText('blue = your model · dashed = textbook formula', 40, 16); } };
      }
    });
  }

  root.TOOL = {
    id: 'example-projectile', surveyTopic: 'projectile motion', configVersion: 1, courseLine: 'GENERAL ENGINEERING · PHYSICS I', title: 'Projectile Launcher Challenge', subtitle: 'Hitting targets when air resistance is real',
    dept: 'FACULTY OF ENGINEERING · GENERAL ENGINEERING', assessment: 'Physics I Technical Assessment',
    cover1: 'covering projectile motion, the limits of the drag-free model,', cover2: 'and machine-learning models trained in the browser to aim a real launcher.',
    sketchLabel: 'LAUNCHER AND TARGET', sketchSVG, hero, params, systemHTML, sheets: [sh1],
    weights: { ml: 25, sim: 25 },
    ml: K.mlBlock(SPEC, {
      title: 'Learning the real ball', toolText: 'Trained in the browser (AI-for-Engineering ML library): linear regression, k-NN, decision tree, random forest, neural network; 80/20 split',
      predictors: [{ name: 'angle_deg', unit: '°', desc: 'launch angle' }, { name: 'speed_mps', unit: 'm/s', desc: 'launch speed' }], response: { name: 'range_m', unit: 'm', desc: 'landing distance' },
      explainHTML: () => 'The student launched the real ball at several angles and speeds, completed the dataset, and trained regression models of the landing distance. The models were compared with the drag-free textbook formula.'
    }),
    challenge: {
      title: 'Target practice: 100 shots', short: '100 targets', convLabel: 'Textbook formula (no air)', refLabel: 'Perfect aim (true physics)', indexLabel: 'Accuracy Index', costLabel: 'mean miss [m]', xlabel: 'shot',
      settings: [{ key: 'noise', label: 'Tape-measure noise (1σ)', unit: '%', default: 1, min: 0, max: 5, step: 0.5 }, { key: 'targets', label: 'Targets', unit: '', default: 100, min: 20, max: 200, step: 10 }],
      describe: (p, s) => `${s.targets || 100} targets are placed at random distances; for each one the launcher speed is fixed and only the angle can be set. <b>Conventional</b>: the textbook angle ½·asin(gD/v<sub>0</sub>²), which ignores air. <b>ML</b>: the angle at which your model predicts the ball lands on the target. A hit is a landing within 1 m. The Accuracy Index shows how much of the textbook miss your model removes (100 = perfect).`,
      run, draw, playground, sceneHeight: 260, animSeconds: 10, minIndex: 50,
      metrics: [{ key: 'miss', label: 'Mean miss', unit: 'm', d: 4 }, { key: 'hits', label: 'Hits (±1 m)', unit: '%', d: 3 }, { key: 'worst', label: 'Worst miss', unit: 'm', d: 3 }, { key: 'short', label: 'Shots short', unit: '%', d: 3 }],
      plots: [{ title: 'target vs landing [m]', series: [{ key: 'D', label: 'target', color: '#0d2b55' }, { key: 'L', label: 'landing', color: '#a8843a', dash: [4, 3] }] }, { title: 'miss per shot [m]', series: [{ key: 'miss', label: 'miss', color: '#b8322a' }] }]
    },
    _internal: { genRows, hiddenSet, run, rangeTrue, rangeFormula, SPEC }
  };
})(typeof window !== 'undefined' ? window : globalThis);
