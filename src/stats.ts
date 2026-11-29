export const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

const LANCZOS = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
function lgamma(x: number): number {
  const t = x + 5.5;
  return (x + 0.5) * Math.log(t) - t + Math.log((2.5066282746310005 * (1.000000000190015 + LANCZOS.reduce((s, c, i) => s + c / (x + i + 1), 0))) / x);
}
/** P(X <= x) for X ~ Beta(a, b): the standard continued fraction, valid for fractional a and b. */
function betaCdf(x: number, a: number, b: number): number {
  if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaCdf(1 - x, b, a);
  let c = 1, d = 1 / (1 - ((a + b) * x) / (a + 1)), h = d;
  for (let m = 1; m <= 300; m++) {
    const even = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / (1 + even * d); c = 1 + even / c; h *= d * c;
    const odd = (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / (1 + odd * d); c = 1 + odd / c; h *= d * c;
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  return (Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)) * h) / a;
}
function betaQuantile(p: number, a: number, b: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (betaCdf(m, a, b) < p) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

/**
 * Clopper-Pearson 95% interval with templates as the trials. Repeats are averaged inside a template, so k can be
 * fractional. Unlike a bootstrap it never collapses to zero width when every template agrees.
 */
export function exactInterval(rates: number[]): [number, number] {
  const n = rates.length, k = rates.reduce((a, b) => a + b, 0);
  if (!n) return [NaN, NaN];
  return [k < 1e-9 ? 0 : betaQuantile(0.025, k, n - k + 1), n - k < 1e-9 ? 1 : betaQuantile(0.975, k + 1, n - k)];
}

/** Two-sided exact sign-flip test of "no difference", over paired template differences. `unit` is 1 / repeats. */
export function signFlipP(diffs: number[], unit: number): number {
  const steps = diffs.map((d) => Math.round(d / unit)).filter((d) => d !== 0);
  let dist = new Map([[0, 1]]);
  for (const s of steps) {
    const next = new Map<number, number>();
    for (const [sum, p] of dist) for (const v of [s, -s]) next.set(sum + v, (next.get(sum + v) ?? 0) + p / 2);
    dist = next;
  }
  const observed = Math.abs(steps.reduce((a, b) => a + b, 0));
  return Math.min(1, [...dist].reduce((n, [sum, p]) => n + (Math.abs(sum) >= observed ? p : 0), 0));
}

/** Holm's correction, in the order given. */
export function holm(ps: number[]): number[] {
  const order = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p), out: number[] = [];
  let worst = 0;
  order.forEach(({ p, i }, rank) => { worst = Math.max(worst, Math.min(1, p * (ps.length - rank))); out[i] = worst; });
  return out;
}
