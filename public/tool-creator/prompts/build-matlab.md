STAGE:
3. Downloads the dataset (3000 to 5000 rows of the real system), trains models in the Regression Learner or Classification Learner of MATLAB, and brings the best model back. The page handles all files.

KIT:


ML:
- `ml`: `{ title, task: 'regression' or 'classification', mode, predictors: [{ name, unit, desc, range }], axes, response: { name, unit, desc, range or classes }, defaultN: 4000, threshold, explainHTML, dataset(p, id, N), hiddenTest or predictSet }`
  - `mode: 'grid'` for regression with 2 to 4 predictors. `axes` has one array for each predictor name, fine enough that the true function sampled on the grid gives an index of at least 90; the product of the lengths stays below 12000. `hiddenTest(p, id)` returns `{ X, y }`. The grid includes every point, so the true function must be finite or the model simply interpolates there.
  - `mode: 'predict'` for classification. `predictSet(p, id)` returns `{ ids, X, y, hidden }`: 600 hidden test rows plus the rows of the challenge, shuffled, with ids such as `R0001`. No `axes` and no `hiddenTest`.
  - Predictor names are valid MATLAB names. `dataset` returns rows `[x1, x2, ..., y]` with realistic noise.
  - `threshold`: a random forest or a neural network must pass it for every ID.

PLAY:


CALL:
: in grid mode a function `model(x1, x2, ...)` of numbers, in predict mode a function `model(id)` of the row id

TRAPS:
- Challenge inputs stay inside the ranges of the predictors: a grid model stops at the edges.
- In the challenge, search the decision with the model over a list of possible settings, as in the example.
