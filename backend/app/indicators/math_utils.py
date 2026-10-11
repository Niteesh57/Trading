"""
Mathematical and statistical utility functions for quantitative indicators.
"""

import numpy as np
import pandas as pd
from typing import Tuple


def compute_running_exponential_variance(returns: np.ndarray, eta: float) -> Tuple[np.ndarray, np.ndarray]:
    """
    Computes running exponential variance and standard deviation of returns:
    σ_{t}^2 = (1 - η) σ_{t-1}^2 + η r_t^2
    
    Args:
        returns: 1D numpy array of returns
        eta: Smoothing parameter η (e.g. 1/112)
        
    Returns:
        (variances, sigmas) as 1D numpy arrays
    """
    n = len(returns)
    variances = np.zeros(n, dtype=float)
    sigmas = np.zeros(n, dtype=float)
    
    if n == 0 or eta <= 0:
        return variances, sigmas
        
    running_var = max(returns[0] ** 2 if returns[0] != 0 else 0.0001, 1e-8)
    
    for i in range(n):
        r = returns[i]
        running_var = (1.0 - eta) * running_var + eta * (r ** 2)
        safe_var = max(running_var, 1e-8)
        variances[i] = safe_var
        sigmas[i] = np.sqrt(safe_var)
        
    return variances, sigmas
