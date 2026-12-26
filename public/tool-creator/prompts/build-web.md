STAGE:
3. Measures the real system on a bench with two sliders, lets the page complete the dataset to 1000 rows, trains models in the page and submits the best one. The instructor chose these models: {{MODELS}}.

KIT:
; `K.bench`, `K.mlBlock`, `K.playground` and `K.canvas` as used in the example

ML:
- `ml: K.mlBlock(SPEC, {...})` with the `SPEC` fields of the example: `toolId, nIn: 2, nHidden, minManual: 3, benchTitle, models, allModelsChecked, targets, features: { raw }, cols, csvHeader, genRows, hiddenSet, refs, intro, genNote, bench`. Exactly 2 inputs and 1 measured output, row = `[x1, x2, y]`. `SPEC.toolId` equals the tool id. `genRows(p, id, count, noise)` and `hiddenSet(p, id)` both return a plain array of such rows; the hidden rows have no noise and come from a stream of their own. `refs(p)` returns the textbook formula as `[{ name, f: x => [y] }]`, so that the page compares every model with it.
- Exact shapes, all of them as in the example: `targets: [{ key, label, unit, range: p => [lo, hi] }]`, `features: { raw: { label, short, f: x => [x[0], x[1]] } }`, `cols: [{ h, v: row => value, t: 'f' for an input or 'g' for the output }]`, `intro` and `genNote` are strings, `bench(el, ctx)` calls `K.bench(el, ctx, { tag, height, animMs, text, sliders: [{ key, label, min, max, step, def, unit }], measure: (v, R, noise) => row, readout: row => html, draw: (g, W, H, v, row, e) })`. In `draw`, `row` is null before the test and `e` runs from 0 to 1, or is undefined.
- The second argument of `K.mlBlock` is needed for the report: `{ title, toolText, predictors: [{ name, unit, desc }], response: { name, unit, desc }, explainHTML: () => html, threshold }`.
- `weights: { ml: 25, sim: 25 }`

PLAY:
playground(el, ctx), 

CALL:
, a function `x => [y]` that takes the array of the 2 inputs. ML decision: `K.invert(v => mode([..])[0], lo, hi, target, { first: true })`

TRAPS:
- `playground` calls `K.playground(el, ctx, { title, text, sliders, evaluate: (v, model) => ({ head: [4 titles], rows: [[label, decision, result, error], ...], draw: (g, W, H, e) => ... }) })`.
- The lab passes the noise as a fraction (setting / 100). The first challenge setting is `noise` in %, default 1.
- The ids `kb_<key>`, `kbt`, `kba`, `kbm`, `kbc`, `go`, `add`, `gen`, `train` and `pick` belong to the page.
- One of the two inputs is chosen by the decision, the other one and the target are drawn for each case.
