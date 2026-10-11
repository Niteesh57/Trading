"""
Valeyre-Grebenkov Anti-Cherry-Picking Optimal Trend Indicator (Python Backend Engine)

Paper: "Breaking the Trend: How to Avoid Cherry-Picked Signals"
Author: Sebastien Valeyre (August 13, 2026 / arXiv:2504.10914)
Foundations: Grebenkov and Serror (Physica A, 2014)

Mathematical model:
  Returns: r_t = ln(P_t / P_{t-1})
  Running Volatility: σ_t^2 = (1 - η) σ_{t-1}^2 + η r_t^2
  Normalized Drift (ϕ): ϕ_t = (1 - η) ϕ_{t-1} + √η (r_t / σ_{t-1})
  Continuous Weight: w_t ∝ ϕ_t / σ_{t-1}
  Smoothed Weight: w_t^{smooth} = (1 - ρ) w_{t-1}^{smooth} + ρ w_t  (ρ = 1/20)
"""

import math
import numpy as np
import pandas as pd
from typing import Dict, Any, Optional
from ..math_utils import compute_running_exponential_variance


def compute_grebenkov_theoretical_sharpe(period: int = 112, theta: float = 0.0) -> float:
    """
    Computes Grebenkov's Theoretical Annualized Sharpe ratio S(η):
    S(η) = [β0^2 √(2η) - (2/π) θ √η (λ + η)] / √[(λ + η)^2 + 2 β0^2 (λ + η)]
    with λ = 1/180, β0 = 0.12, annualized across 252 business days.
    """
    lambda_param = 1.0 / 180.0
    beta0 = 0.12
    eta = 1.0 / float(max(period, 5))

    numerator = (beta0 ** 2) * math.sqrt(2.0 * eta) - (2.0 / math.pi) * theta * math.sqrt(eta) * (lambda_param + eta)
    denominator = math.sqrt((lambda_param + eta) ** 2 + 2.0 * (beta0 ** 2) * (lambda_param + eta))

    if denominator <= 0:
        return 0.0
    daily_sharpe = numerator / denominator
    return round(daily_sharpe * math.sqrt(252.0), 3)


def compute_valeyre_trend(
    close_series: pd.Series,
    period: int = 112,
    smooth_period: int = 20,
    non_linear: bool = False,
    target_vol: float = 0.15
) -> Dict[str, Any]:
    """
    Vectorized computation of the Valeyre-Grebenkov normalized trend z-score,
    volatility scaling, and continuous linear position weights.
    """
    n = len(close_series)
    if n < 5:
        return {
            "phi": 0.0,
            "regime": "INSUFFICIENT_DATA",
            "signal": "neutral",
            "continuous_weight": 0.0,
            "weight_percent": 0.0,
            "period": period,
            "half_life_days": int(math.log(2) * period),
            "theoretical_sharpe": compute_grebenkov_theoretical_sharpe(period),
            "annualized_vol_pct": 0.0,
            "phi_series": [],
            "weight_series": []
        }

    prices = close_series.values.astype(float)
    # Log / percentage returns
    returns = np.zeros(n, dtype=float)
    for i in range(1, n):
        prev = prices[i - 1]
        returns[i] = (prices[i] - prev) / prev if prev > 0 else 0.0

    eta = 1.0 / float(period)
    rho = 1.0 / float(max(1, smooth_period))
    sqrt_eta = math.sqrt(eta)

    _, sigmas = compute_running_exponential_variance(returns, eta)

    phi_arr = np.zeros(n, dtype=float)
    damped_phi_arr = np.zeros(n, dtype=float)
    smooth_weights = np.zeros(n, dtype=float)

    running_phi = 0.0
    running_weight = 0.0

    for i in range(1, n):
        sigma = sigmas[i - 1] if sigmas[i - 1] > 0 else 0.01
        norm_r = returns[i] / sigma

        running_phi = (1.0 - eta) * running_phi + sqrt_eta * norm_r
        phi_arr[i] = running_phi

        damped_phi = math.tanh(running_phi)
        damped_phi_arr[i] = damped_phi

        active_phi = damped_phi if non_linear else running_phi
        annualized_sig = sigma * math.sqrt(252.0)
        raw_weight = active_phi * (target_vol / max(annualized_sig, 0.05))
        clamped_weight = max(-2.0, min(2.0, raw_weight))

        running_weight = (1.0 - rho) * running_weight + rho * clamped_weight
        smooth_weights[i] = running_weight

    latest_phi = float(phi_arr[-1])
    latest_weight = float(smooth_weights[-1])
    latest_sigma = float(sigmas[-1])
    annualized_vol_pct = latest_sigma * math.sqrt(252.0) * 100.0

    # Regime categorization
    if latest_phi >= 1.0:
        regime = "STRONG_BULL_DRIFT"
        signal = "bullish"
    elif latest_phi > 0.3:
        regime = "MODERATE_BULL_DRIFT"
        signal = "bullish"
    elif latest_phi <= -1.0:
        regime = "STRONG_BEAR_DRIFT"
        signal = "bearish"
    elif latest_phi < -0.3:
        regime = "MODERATE_BEAR_DRIFT"
        signal = "bearish"
    else:
        regime = "MARKET_CHOP_NOISE"
        signal = "neutral"

    return {
        "phi": round(latest_phi, 3),
        "damped_phi": round(float(damped_phi_arr[-1]), 3),
        "continuous_weight": round(latest_weight, 3),
        "weight_percent": round(latest_weight * 100.0, 1),
        "regime": regime,
        "signal": signal,
        "period": period,
        "half_life_days": int(math.log(2) * period),
        "theoretical_sharpe": compute_grebenkov_theoretical_sharpe(period),
        "annualized_vol_pct": round(annualized_vol_pct, 1),
        "phi_series": [round(float(x), 3) for x in phi_arr[-60:]],  # trailing 60 bars for fast preview
        "weight_series": [round(float(x), 3) for x in smooth_weights[-60:]]
    }
