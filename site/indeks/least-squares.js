const RANK_TOLERANCE = 1e-10;
const LEVERAGE_LIMIT = 1e-10;

const reflect = (vector, { v, vv }, offset) => {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * vector[offset + i];
  const f = (2 * s) / vv;
  for (let i = 0; i < v.length; i++) vector[offset + i] -= f * v[i];
};

const householder = X => {
  const n = X.length,
    k = X[0].length,
    columns = Array.from({ length: k }, () => new Float64Array(n)),
    reflectors = [];
  if (n < k) return null;
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) columns[c][i] = X[i][c];
  const columnNorms = columns.map(column => Math.sqrt(column.reduce((s, x) => s + x * x, 0)));
  for (let j = 0; j < k; j++) {
    const pivot = columns[j];
    let tailSquares = 0;
    for (let i = j; i < n; i++) tailSquares += pivot[i] * pivot[i];
    const norm = Math.sqrt(tailSquares);
    if (norm <= RANK_TOLERANCE * columnNorms[j]) return null;
    const alpha = pivot[j] > 0 ? -norm : norm,
      v = pivot.slice(j);
    v[0] -= alpha;
    let vv = 0;
    for (let i = 0; i < v.length; i++) vv += v[i] * v[i];
    const reflector = { v, vv };
    for (let c = j; c < k; c++) reflect(columns[c], reflector, j);
    reflectors.push(reflector);
  }
  return { n, k, r: (row, column) => columns[column][row], reflectors };
};

const transposeTimes = (qr, y) => {
  const out = Float64Array.from(y);
  qr.reflectors.forEach((reflector, j) => reflect(out, reflector, j));
  return out;
};

const thinQ = qr => {
  const rows = Array.from({ length: qr.n }, () => new Float64Array(qr.k));
  for (let c = 0; c < qr.k; c++) {
    const e = new Float64Array(qr.n);
    e[c] = 1;
    for (let j = qr.k - 1; j >= 0; j--) reflect(e, qr.reflectors[j], j);
    for (let i = 0; i < qr.n; i++) rows[i][c] = e[i];
  }
  return rows;
};

const solveUpper = (r, b, k) => {
  const x = new Float64Array(k);
  for (let j = k - 1; j >= 0; j--) {
    let s = b[j];
    for (let c = j + 1; c < k; c++) s -= r(j, c) * x[c];
    x[j] = s / r(j, j);
  }
  return x;
};

export const olsCoefficients = (X, y) => {
  const qr = householder(X);
  return qr ? Array.from(solveUpper(qr.r, transposeTimes(qr, y), qr.k)) : null;
};

const hc3StandardErrors = (qr, residuals) => {
  const q = thinQ(qr),
    variance = Array.from({ length: qr.k }, () => new Float64Array(qr.k)),
    leverage = q.map(row => row.reduce((s, x) => s + x * x, 0));
  if (leverage.some(h => 1 - h < LEVERAGE_LIMIT)) return { leverage, se: null };
  q.forEach((row, i) => {
    const m = solveUpper(qr.r, row, qr.k),
      w = (residuals[i] / (1 - leverage[i])) ** 2;
    for (let j = 0; j < qr.k; j++) for (let l = 0; l < qr.k; l++) variance[j][l] += w * m[j] * m[l];
  });
  return { leverage, se: variance.map((row, j) => Math.sqrt(row[j])) };
};

export const ols = (X, y) => {
  const qr = householder(X);
  if (!qr) return null;
  const { n, k } = qr,
    coef = Array.from(solveUpper(qr.r, transposeTimes(qr, y), k)),
    residuals = y.map((yi, i) => yi - X[i].reduce((s, x, j) => s + x * coef[j], 0)),
    mean = y.reduce((s, v) => s + v, 0) / n,
    sse = residuals.reduce((s, e) => s + e * e, 0),
    sst = y.reduce((s, v) => s + (v - mean) ** 2, 0),
    { leverage, se } = hc3StandardErrors(qr, residuals);
  return {
    n,
    k,
    coef,
    se,
    residuals,
    leverage,
    rSquared: sst > 0 ? 1 - sse / sst : null,
    sigma: n > k ? Math.sqrt(sse / (n - k)) : null,
  };
};
