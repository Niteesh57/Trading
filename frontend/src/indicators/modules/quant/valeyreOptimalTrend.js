/**
 * Valeyre-Grebenkov Anti-Cherry-Picking Optimal Trend Indicator (ϕ_t)
 * 
 * Based on:
 * "Breaking the Trend: How to Avoid Cherry-Picked Signals"
 * Sebastien Valeyre (August 13, 2026 / arXiv:2504.10914)
 * & Grebenkov and Serror (Physica A, 2014)
 * 
 * Key Insights:
 * 1. Financial trends follow a single-timescale Ornstein-Uhlenbeck / AR(1) Gaussian
 *    mean-reverting drift process (λ = 1/180, β0 = 0.12).
 * 2. Complex baskets of 10+ indicators (RSI, MACD, BB, Stochastics) do not improve
 *    risk-adjusted returns and expose traders to severe backtesting cherry-picking.
 * 3. A single, volatility-normalized Exponential Moving Average with optimal parameter
 *    η_opt = 1/112 (half-life of 78 business days) is mathematically and empirically optimal.
 * 4. Positions should be sized continuously: w_t ∝ ϕ_t / σ_t with 20-day smoothing (ρ = 1/20).
 */

import { calcRunningExponentialVariance } from '../../math/normalizers';

export const VALEYRE_PRESETS = {
  OPTIMAL: { period: 112, label: 'Optimal Theoretical (112d / 78d Half-Life)', halfLife: 78 },
  AGILE: { period: 80, label: 'Agile Drift (80d / 55d Half-Life)', halfLife: 55 },
  MACRO: { period: 150, label: 'Macro Cycle (150d / 104d Half-Life)', halfLife: 104 },
};

/**
 * Computes Grebenkov's Theoretical Annualized Sharpe ratio S(η):
 * S(η) = [β0^2 √(2η) - (2/π) θ √η (λ + η)] / √[(λ + η)^2 + 2 β0^2 (λ + η)]
 */
export function calcGrebenkovTheoreticalSharpe(period = 112, theta = 0.0) {
  const lambda = 1.0 / 180.0;
  const beta0 = 0.12;
  const eta = 1.0 / period;

  const numerator = Math.pow(beta0, 2) * Math.sqrt(2 * eta) - (2.0 / Math.PI) * theta * Math.sqrt(eta) * (lambda + eta);
  const denominator = Math.sqrt(Math.pow(lambda + eta, 2) + 2 * Math.pow(beta0, 2) * (lambda + eta));

  if (denominator <= 0) return 0;
  const dailySharpe = numerator / denominator;
  // Annualize daily Sharpe across 252 business days
  return dailySharpe * Math.sqrt(252);
}

/**
 * Calculates the full time series of Valeyre-Grebenkov normalized trend values.
 * 
 * @param {Array<{close: number, time: any}>} candles 
 * @param {Object} options 
 * @returns {Object} Calculated series and summary
 */
export function calcValeyreOptimalTrend(candles, {
  period = 112,
  smoothPeriod = 20,
  nonLinear = false,
  targetVol = 0.15,
  summaryOnly = false,
} = {}) {
  const n = candles ? candles.length : 0;
  if (!candles || n < 5) {
    return {
      phiSeries: [],
      weightSeries: [],
      dampedPhiSeries: [],
      sigmaSeries: [],
      latest: null,
    };
  }

  const eta = 1.0 / period;
  const rho = 1.0 / Math.max(1, smoothPeriod);
  const sqrtEta = Math.sqrt(eta);

  // 1. Calculate percentage/log returns
  const returns = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const prev = candles[i - 1].close;
    returns[i] = prev > 0 ? (candles[i].close - prev) / prev : 0;
  }

  // 2. Running exponential variance σ_t^2 = (1 - η) σ_{t-1}^2 + η r_t^2
  const { sigmas } = calcRunningExponentialVariance(returns, eta);

  // 3. Recursive Normalized Trend Indicator ϕ_t
  let runningPhi = 0;
  let runningWeight = 0;
  let latestDamped = 0;

  // Allocate series arrays only if NOT in summaryOnly mode
  const phiSeries = summaryOnly ? null : new Array(n).fill(0);
  const dampedPhiSeries = summaryOnly ? null : new Array(n).fill(0);
  const smoothWeights = summaryOnly ? null : new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const sigma = sigmas[i - 1] || 0.01;
    const normalizedReturn = returns[i] / sigma;

    runningPhi = (1 - eta) * runningPhi + sqrtEta * normalizedReturn;
    const dampedPhi = Math.tanh(runningPhi);
    latestDamped = dampedPhi;

    const activePhi = nonLinear ? dampedPhi : runningPhi;
    const rawPos = (activePhi * (targetVol / Math.max(sigma * Math.sqrt(252), 0.05)));
    const clampedPos = Math.max(-2.0, Math.min(2.0, rawPos));

    runningWeight = (1 - rho) * runningWeight + rho * clampedPos;

    if (!summaryOnly) {
      phiSeries[i] = runningPhi;
      dampedPhiSeries[i] = dampedPhi;
      smoothWeights[i] = runningWeight;
    }
  }

  const latestIdx = n - 1;
  const latestPhi = runningPhi;
  const latestWeight = runningWeight;
  const latestSigma = sigmas[latestIdx] || 0.01;
  const annualizedVol = latestSigma * Math.sqrt(252);

  // Regime classification
  let regime = 'Market Chop / Noise';
  let signal = 'neutral';

  if (latestPhi >= 1.0) {
    regime = 'Strong Bullish Drift (> +1.0σ)';
    signal = 'bullish';
  } else if (latestPhi > 0.3) {
    regime = 'Moderate Bullish Drift';
    signal = 'bullish';
  } else if (latestPhi <= -1.0) {
    regime = 'Strong Bearish Drift (< -1.0σ)';
    signal = 'bearish';
  } else if (latestPhi < -0.3) {
    regime = 'Moderate Bearish Drift';
    signal = 'bearish';
  }

  const theoreticalSharpe = calcGrebenkovTheoreticalSharpe(period, 0.0);

  const latest = {
    phi: +latestPhi.toFixed(3),
    dampedPhi: +latestDamped.toFixed(3),
    continuousWeight: +latestWeight.toFixed(3),
    weightPercent: +(latestWeight * 100).toFixed(1),
    annualizedVolPercent: +(annualizedVol * 100).toFixed(1),
    regime,
    signal,
    period,
    halfLifeDays: Math.round(Math.log(2) * period),
    theoreticalSharpe: +theoreticalSharpe.toFixed(2),
  };

  if (summaryOnly) {
    return {
      phiSeries: [],
      dampedPhiSeries: [],
      weightSeries: [],
      sigmas: [],
      latest,
    };
  }

  return {
    phiSeries: candles.map((c, i) => ({ time: c.time, value: +phiSeries[i].toFixed(3) })),
    dampedPhiSeries: candles.map((c, i) => ({ time: c.time, value: +dampedPhiSeries[i].toFixed(3) })),
    weightSeries: candles.map((c, i) => ({ time: c.time, value: +smoothWeights[i].toFixed(3) })),
    sigmas: candles.map((c, i) => ({ time: c.time, value: +(sigmas[i] * Math.sqrt(252) * 100).toFixed(2) })),
    latest,
  };
}

/**
 * Indicator Engine Evaluator for Valeyre Optimal Trend
 */
export function calculateValeyreOptimalTrend(candles, customParams = {}) {
  const period = customParams.period || 112;
  const smoothPeriod = customParams.smooth || 20;
  const nonLinear = !!customParams.nonLinear;

  const result = calcValeyreOptimalTrend(candles, { period, smoothPeriod, nonLinear, summaryOnly: true });
  const latest = result.latest;

  if (!latest) {
    return {
      value: '—',
      detail: 'Insufficient price history',
      status: 'No Data',
      signal: 'neutral',
      metrics: null,
    };
  }

  const sign = latest.phi > 0 ? '+' : '';
  const phiDisplay = `${sign}${latest.phi.toFixed(2)}σ`;
  const sizingDisplay = `${latest.weightPercent > 0 ? '+' : ''}${latest.weightPercent}% Sized`;

  return {
    value: phiDisplay,
    detail: `${latest.regime} • ${sizingDisplay} (${latest.halfLifeDays}d Half-Life)`,
    status: latest.regime,
    signal: latest.signal,
    metrics: latest,
  };
}

/**
 * Chart Series Generator for TradingView Lightweight Charts
 */
export function getValeyreOptimalTrendChartSeries(candles, customParams = {}) {
  const period = customParams.period || 112;
  const smoothPeriod = customParams.smooth || 20;
  const nonLinear = !!customParams.nonLinear;

  const result = calcValeyreOptimalTrend(candles, { period, smoothPeriod, nonLinear });
  const toData = (arr) => arr.filter((d) => d.value !== null && !Number.isNaN(d.value));

  // Threshold lines: +1.0σ, 0.0 baseline, -1.0σ
  const plusOneBand = candles.map((c) => ({ time: c.time, value: 1.0 }));
  const zeroBand = candles.map((c) => ({ time: c.time, value: 0.0 }));
  const minusOneBand = candles.map((c) => ({ time: c.time, value: -1.0 }));

  return {
    type: 'oscillator',
    plots: [
      {
        title: `Valeyre Trend ϕ (${period}d)`,
        color: '#0284c7', // Sky Blue
        data: toData(result.phiSeries),
      },
      {
        title: 'Trend Drift Histogram',
        color: '#10b981',
        isHistogram: true,
        data: toData(result.phiSeries),
      },
      {
        title: '+1.0σ Significant Trend',
        color: 'rgba(245, 158, 11, 0.55)', // Amber dashed
        lineStyle: 'dashed',
        data: toData(plusOneBand),
      },
      {
        title: 'Zero Drift Baseline',
        color: 'rgba(148, 163, 184, 0.40)', // Slate subtle
        data: toData(zeroBand),
      },
      {
        title: '-1.0σ Significant Trend',
        color: 'rgba(239, 68, 68, 0.55)', // Red dashed
        lineStyle: 'dashed',
        data: toData(minusOneBand),
      },
    ],
  };
}
