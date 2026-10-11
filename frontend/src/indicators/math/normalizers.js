/**
 * Normalization & statistical scaling utilities for quantitative indicators.
 * Implements running exponential variance and standardized returns per Valeyre (2026).
 */

/**
 * Computes running exponential variance and standard deviation of returns:
 * σ_{t}^2 = (1 - η) σ_{t-1}^2 + η r_t^2
 * 
 * @param {number[]} returns - Array of returns (r_t)
 * @param {number} eta - Smoothing factor η (e.g. 1/112)
 * @returns {{ variances: number[], sigmas: number[] }}
 */
export function calcRunningExponentialVariance(returns, eta) {
  const n = returns.length;
  const variances = new Array(n).fill(null);
  const sigmas = new Array(n).fill(null);

  if (!returns || n === 0 || !eta || eta <= 0) {
    return { variances, sigmas };
  }

  // Seed variance from initial observations (or first valid return squared)
  let runningVar = Math.pow(returns[0] || 0.01, 2);
  // Ensure non-zero initial variance
  if (runningVar < 1e-8) runningVar = 0.0001;

  for (let i = 0; i < n; i++) {
    const r = returns[i] || 0;
    runningVar = (1 - eta) * runningVar + eta * Math.pow(r, 2);
    // Numerical floor to prevent division by zero
    const safeVar = Math.max(runningVar, 1e-8);
    variances[i] = safeVar;
    sigmas[i] = Math.sqrt(safeVar);
  }

  return { variances, sigmas };
}

/**
 * Standardizes an array of values into rolling z-scores using moving average and standard deviation.
 * 
 * @param {number[]} values 
 * @param {number} period 
 * @returns {number[]} z-scores
 */
export function calcRollingZScore(values, period = 20) {
  const n = values.length;
  const zScores = new Array(n).fill(null);
  if (!values || n < period) return zScores;

  for (let i = period - 1; i < n; i++) {
    const window = values.slice(i - period + 1, i + 1);
    const mean = window.reduce((a, b) => a + b, 0) / period;
    const variance = window.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
    const std = Math.sqrt(variance);
    zScores[i] = std > 1e-8 ? (values[i] - mean) / std : 0;
  }

  return zScores;
}
