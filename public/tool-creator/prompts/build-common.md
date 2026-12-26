# Write one engineering challenge tool for the AI Tool Creator

You are an engineering educator and an expert JavaScript developer. Write the complete file `tool.js` for the idea below. The page, the sign in, the marks, the certificate, the report and the instructor page already exist. You write only the science of the tool.

## The idea
- **Course and title:** {{TITLE}}
- **Description:** {{TEXT}}
- **Field:** {{FIELD}}
{{WISH}}
- **Tool id (use exactly this):** `{{ID}}`

## How to answer
- Answer with **one JavaScript code block** that holds the whole file, and nothing after it. No HTML, no artifact with a page, no shortened parts, no "rest unchanged".
- Make every decision yourself and do not ask questions. Write the design as a short comment at the top.
- Plain JavaScript only: no libraries, no `import`, no `fetch`, no `Math.random`, no access to the page outside the canvas you are given.
- Keep the file below 330 lines, so that the answer is not cut.
- All text for students is in clear, simple English.

## What the student does
1. Signs in next to an animated figure of the system.
2. Solves the textbook model of their own system by hand. The values come from the student ID.
{{STAGE}}
4. Runs a challenge of many cases. *Conventional* is the decision of the textbook formula, *ML* is the decision taken with the student's model, *Reference* is the exact decision from the true physics. Index = 100·(cost_conv − cost_ML)/(cost_conv − cost_ref).
5. Gets marks, a certificate and a report. The page does this.

## Design rules
- **Textbook model:** a closed-form relation taught in the course, solvable by hand.
- **Real system:** the textbook model plus 1 to 3 physically justified effects that it ignores. Write the true equations; numerical integration and bisection are fine. The textbook error changes with the inputs and reaches 10 to 40 % somewhere in the range. The truth is smooth and deterministic. Noise is added only to readings.
- **Values for each student:** drawn from `C.rng('AIENG|<tag>|' + id)`, realistic catalogue values. At least three answers of the sheet must differ from student to student. No answer may be zero.
- **Challenge:** a decision that a practising engineer takes. Every target must be reachable inside the ranges of the data. The cost is a meaningful engineering quantity.
- **Fast:** `run` takes less than 1.5 s for each mode, the exact decisions included. Cache what repeats.

## Helpers you can use
- `const C = root.Common`: `C.rng(text)` returns `R` with `R()` in 0..1, `R.uniform(a, b)`, `R.normal()`, `R.pick(array)`; `C.roundTo(x, step)` where step is a **step** such as 0.01, not a number of decimals; `C.fmt(x, digits)`; `C.linspace(a, b, n)`; `C.clamp(x, a, b)`.
- `const K = root.Kit`: `K.invert(f, lo, hi, target, { first: true, n: 280 })` finds the x where f(x) reaches the target; `K.mean(array)`{{KIT}}.

## The fields of `root.TOOL`
- `id, surveyTopic, configVersion: 1, courseLine` (capitals: "FIELD · COURSE")`, title, subtitle, dept` ("FACULTY OF ENGINEERING · PROGRAM")`, assessment, cover1, cover2, sketchLabel`
- `sketchSVG(col, accent)`: inner SVG of a clean line drawing for the certificate, viewBox 420×400, everything inside x 20 to 400 and y 40 to 360, labels centred and not overlapping.
- `hero(g, W, H, t)`: the **animated figure** of the sign in page. It draws one complete frame of the system of this tool on a canvas 2D context, with `t` in seconds, on white. It repeats smoothly forever, shows the machine or process itself in motion (not a chart), fits W from 280 to 620 and H from 210 to 330, and needs no student data. Main lines `#0d2b55`, highlight `#0b6bd3`, second colour `#a8843a`, at most three short labels in `600 12px IBM Plex Sans, sans-serif`. No text may be cut or overlap.
- `params(id)`, `systemHTML(p)` (lead paragraph and a `<table class="spec">` with the values)
- `sheets`: 1 or 2 objects `{ id, title, short, lead, keys: [{ key, label, unit }], answers: p => ({ key: number }), solution: p => html }`. Keys are unique in the whole tool and never `ml` or `sim`.
{{ML}}
- `challenge`: `{ title, short, convLabel, refLabel, indexLabel, costLabel, xlabel, settings, describe(p, s), run(p, s, mode), draw(g, W, H, p, trace, i), {{PLAY}}sceneHeight, animSeconds, minIndex, metrics, plots }`
  - `run` receives `mode` as `'conventional'`, `'reference'` or the model{{CALL}}. It returns `{ trace, cost, metrics }`. `trace` holds only arrays of finite numbers, all as long as `trace.t = [1..n]`. `metrics` has a finite number for every entry of `metrics`.
  - `settings: [{ key, label, unit, default, min, max, step }]`, `metrics: [{ key, label, unit, d }]` with d significant digits, `plots: [{ title, series: [{ key, label, color, dash }] }]` where every `key` is an array of the trace.
  - `draw` shows case `i` from the trace. Recompute paths inside `draw`.

## Traps
- Seed every random stream with a text that names its purpose and the index, for example `` `AIENG|tag|gen|${id}|${i}` ``.
- Trees and k-NN cannot extrapolate: the training data covers the full range that the challenge uses.
- The reference cost must be clearly below the conventional cost. If the decision is a target to hit, it is close to 0.
{{TRAPS}}

## What the AI Tool Creator checks
It runs your file for several student IDs, then a sample student clicks through every page: all answers finite and different, the models reach the `threshold`, the best model gets an index of at least `minIndex` + 10 for **every** ID, and the textbook decision costs at least 3 times as much as the best model's. Work the numbers through before you answer and tune the physics, the ranges or the targets until this holds.

## A finished tool: copy this structure exactly
This is another tool that works. Keep its structure and the way it uses the helpers, and replace the science, the texts, the drawings and the animation with those of the idea above.

```js
{{EXAMPLE}}
```
