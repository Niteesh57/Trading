/**
 * Pure calculations shared by the options chain and the options graphs.
 * No React, no styling.
 */

export const STRATEGIES = [
  { id: 'long_call', name: 'Long Call', sentiment: 'Bullish', desc: 'Buy a call to profit from a rise, with risk capped at the premium.' },
  { id: 'long_put', name: 'Long Put', sentiment: 'Bearish', desc: 'Buy a put to profit from a drop or hedge a long position.' },
  { id: 'bull_call_spread', name: 'Bull Call Spread', sentiment: 'Moderate bull', desc: 'Buy a lower call and sell a higher call to cut the premium.' },
  { id: 'bear_put_spread', name: 'Bear Put Spread', sentiment: 'Moderate bear', desc: 'Buy a higher put and sell a lower put to cut the premium.' },
  { id: 'straddle', name: 'Long Straddle', sentiment: 'High volatility', desc: 'Buy an ATM call and ATM put to profit from a large move either way.' },
  { id: 'strangle', name: 'Long Strangle', sentiment: 'High volatility', desc: 'Buy an OTM put and OTM call; cheaper than a straddle, needs a bigger move.' },
  { id: 'covered_call', name: 'Covered Call', sentiment: 'Neutral / bull', desc: 'Hold 100 shares and sell an OTM call to collect premium.' },
  { id: 'cash_secured_put', name: 'Cash-Secured Put', sentiment: 'Neutral / bull', desc: 'Sell an OTM put to collect premium or buy the stock lower.' },
  { id: 'iron_condor', name: 'Iron Condor', sentiment: 'Range-bound', desc: 'Sell OTM call and put spreads to collect a credit if price stays in range.' },
];

/** Merge calls and puts into rows keyed by strike, sorted ascending. */
export function buildStrikeRows(calls = [], puts = []) {
  const map = new Map();
  calls.forEach((c) => {
    if (typeof c.strike === 'number') {
      if (!map.has(c.strike)) map.set(c.strike, { strike: c.strike });
      map.get(c.strike).call = c;
    }
  });
  puts.forEach((p) => {
    if (typeof p.strike === 'number') {
      if (!map.has(p.strike)) map.set(p.strike, { strike: p.strike });
      map.get(p.strike).put = p;
    }
  });
  return Array.from(map.values()).sort((a, b) => a.strike - b.strike);
}

/** Strike closest to spot. */
export function findAtmStrike(rows, spot) {
  if (!rows.length || !spot) return 100;
  return rows.reduce((prev, curr) => (Math.abs(curr.strike - spot) < Math.abs(prev.strike - spot) ? curr : prev)).strike;
}

/** Call wall / put floor, falling back to volume when open interest has not settled (0-OI daily contracts). */
export function computeMarketStructure(rows) {
  if (!rows.length) return { callWall: null, putFloor: null, maxVolStrike: null, isVolumeBased: false };

  let maxCallOI = 0;
  let callWallStrike = null;
  let maxPutOI = 0;
  let putFloorStrike = null;
  let maxCallVol = 0;
  let callVolWallStrike = null;
  let maxPutVol = 0;
  let putVolFloorStrike = null;
  let maxTotalVol = 0;
  let maxVolStrike = null;

  rows.forEach((d) => {
    const cOI = d.call?.openInterest || 0;
    const pOI = d.put?.openInterest || 0;
    const cVol = d.call?.volume || 0;
    const pVol = d.put?.volume || 0;
    if (cOI > maxCallOI) {
      maxCallOI = cOI;
      callWallStrike = d.strike;
    }
    if (pOI > maxPutOI) {
      maxPutOI = pOI;
      putFloorStrike = d.strike;
    }
    if (cVol > maxCallVol) {
      maxCallVol = cVol;
      callVolWallStrike = d.strike;
    }
    if (pVol > maxPutVol) {
      maxPutVol = pVol;
      putVolFloorStrike = d.strike;
    }
    if (cVol + pVol > maxTotalVol) {
      maxTotalVol = cVol + pVol;
      maxVolStrike = d.strike;
    }
  });

  const isZeroOI = maxCallOI === 0 && maxPutOI === 0;
  return {
    callWall: isZeroOI ? callVolWallStrike : callWallStrike,
    maxCallOI: isZeroOI ? maxCallVol : maxCallOI,
    putFloor: isZeroOI ? putVolFloorStrike : putFloorStrike,
    maxPutOI: isZeroOI ? maxPutVol : maxPutOI,
    isVolumeBased: isZeroOI,
    maxVolStrike,
    maxTotalVol,
  };
}

/** Max pain strike (OI-weighted, or volume-weighted when `useVolume`). Falls back to `fallback` with no data. */
export function computeMaxPain(rows, { useVolume = false, fallback = null } = {}) {
  if (!rows.length) return null;
  let minLoss = Infinity;
  let maxPainStrike = fallback;
  let hasValidData = false;

  rows.forEach(({ strike: testPrice }) => {
    let totalLoss = 0;
    rows.forEach(({ strike, call, put }) => {
      const cWeight = useVolume ? call?.volume || 0 : call?.openInterest || 0;
      const pWeight = useVolume ? put?.volume || 0 : put?.openInterest || 0;
      if (cWeight > 0 || pWeight > 0) hasValidData = true;
      if (testPrice > strike && cWeight > 0) totalLoss += (testPrice - strike) * cWeight;
      if (testPrice < strike && pWeight > 0) totalLoss += (strike - testPrice) * pWeight;
    });
    if (totalLoss < minLoss) {
      minLoss = totalLoss;
      maxPainStrike = testPrice;
    }
  });

  return hasValidData ? maxPainStrike : fallback;
}

/** Strikes shown in the bar charts for a given scope ('tight' | 'active' | 'broad' | 'all' | 'slider'). */
export function selectVisibleStrikes(rows, spot, mode, sliderCount) {
  if (!rows.length) return [];
  if (!spot) return rows;
  if (mode === 'all') return rows;

  const byDistance = () => [...rows].sort((a, b) => Math.abs(a.strike - spot) - Math.abs(b.strike - spot));

  if (mode === 'slider') {
    return byDistance()
      .slice(0, Math.min(sliderCount, rows.length))
      .sort((a, b) => a.strike - b.strike);
  }

  let maxDiffRatio = 0.1;
  if (mode === 'tight') maxDiffRatio = 0.05;
  else if (mode === 'broad') maxDiffRatio = 0.22;

  const filtered = rows.filter((d) => Math.abs(d.strike - spot) / spot <= maxDiffRatio);

  // Keep at least 10 strikes when available so the chart is never too sparse.
  if (filtered.length < 10 && rows.length >= 10) {
    return byDistance()
      .slice(0, Math.min(16, rows.length))
      .sort((a, b) => a.strike - b.strike);
  }
  return filtered.length > 0 ? filtered : rows;
}

/** Calendar days to a YYYY-MM-DD expiration (4pm ET close). Returns a number or null. */
export function daysToExpiration(expDateStr) {
  if (!expDateStr) return null;
  const parts = expDateStr.split('-');
  if (parts.length !== 3) return null;
  const expDate = new Date(Date.UTC(+parts[0], +parts[1] - 1, +parts[2], 21, 0, 0));
  return Math.ceil((expDate - new Date()) / (1000 * 60 * 60 * 24));
}

/** Short DTE label: "12d", "0DTE", "Expired" or ''. */
export function dteLabel(expDateStr) {
  const d = daysToExpiration(expDateStr);
  if (d == null) return '';
  if (d > 0) return `${d}d`;
  if (d === 0) return '0DTE';
  return 'Expired';
}

/** Average of call and put IV at the ATM strike (decimal, e.g. 0.32). */
export function atmImpliedVol(rows, atmStrike) {
  const row = rows.find((r) => r.strike === atmStrike);
  if (!row) return null;
  const ivs = [row.call?.impliedVolatility, row.put?.impliedVolatility].filter((v) => typeof v === 'number' && v > 0.01 && v < 3);
  if (!ivs.length) return null;
  return ivs.reduce((a, b) => a + b, 0) / ivs.length;
}

/**
 * Expiration payoff for a preset strategy.
 * Returns { points, maxProfit, maxLoss, breakevens, netCost, currentPnl, minP, maxP }.
 */
export function computeStrategyPayoff({
  strategy,
  spot,
  rows,
  atmStrike,
  otmCallStrike,
  otmPutStrike,
  farOtmCallStrike,
  farOtmPutStrike,
  qty,
  target,
}) {
  const cp = spot || 100;
  const findContract = (strike, type) => {
    const row = rows.find((d) => d.strike === strike);
    return type === 'call' ? row?.call : row?.put;
  };
  const getPremium = (strike, type) => {
    const c = findContract(strike, type);
    const px = c?.lastPrice || c?.ask || c?.bid;
    if (px && px > 0) return px;
    const intrinsic = type === 'call' ? Math.max(0, cp - strike) : Math.max(0, strike - cp);
    return +(intrinsic + cp * 0.02).toFixed(2);
  };

  let pnlFormula = () => 0;
  let maxProfit = 0;
  let maxLoss = 0;
  let breakevens = [];
  let netCost = 0;

  const k1 = atmStrike;
  const k2 = otmCallStrike;
  const k3 = otmPutStrike;
  const k4 = farOtmCallStrike;

  const pCallK1 = getPremium(k1, 'call');
  const pPutK1 = getPremium(k1, 'put');
  const pCallK2 = getPremium(k2, 'call');
  const pPutK3 = getPremium(k3, 'put');
  const pCallK4 = getPremium(k4, 'call');
  const pPutK4 = getPremium(farOtmPutStrike, 'put');

  switch (strategy) {
    case 'long_call': {
      netCost = pCallK1;
      pnlFormula = (st) => Math.max(0, st - k1) - netCost;
      maxProfit = 'Unlimited';
      maxLoss = -netCost * 100;
      breakevens = [+(k1 + netCost).toFixed(2)];
      break;
    }
    case 'long_put': {
      netCost = pPutK1;
      pnlFormula = (st) => Math.max(0, k1 - st) - netCost;
      maxProfit = +((k1 - netCost) * 100).toFixed(2);
      maxLoss = -netCost * 100;
      breakevens = [+(k1 - netCost).toFixed(2)];
      break;
    }
    case 'bull_call_spread': {
      netCost = Math.max(0.1, pCallK1 - pCallK2);
      const width = Math.max(0, k2 - k1);
      pnlFormula = (st) => Math.max(0, Math.min(width, st - k1)) - netCost;
      maxProfit = +((width - netCost) * 100).toFixed(2);
      maxLoss = -netCost * 100;
      breakevens = [+(k1 + netCost).toFixed(2)];
      break;
    }
    case 'bear_put_spread': {
      netCost = Math.max(0.1, pPutK1 - pPutK3);
      const width = Math.max(0, k1 - k3);
      pnlFormula = (st) => Math.max(0, Math.min(width, k1 - st)) - netCost;
      maxProfit = +((width - netCost) * 100).toFixed(2);
      maxLoss = -netCost * 100;
      breakevens = [+(k1 - netCost).toFixed(2)];
      break;
    }
    case 'straddle': {
      netCost = pCallK1 + pPutK1;
      pnlFormula = (st) => Math.max(0, st - k1) + Math.max(0, k1 - st) - netCost;
      maxProfit = 'Unlimited';
      maxLoss = -netCost * 100;
      breakevens = [+(k1 - netCost).toFixed(2), +(k1 + netCost).toFixed(2)];
      break;
    }
    case 'strangle': {
      netCost = pCallK2 + pPutK3;
      pnlFormula = (st) => Math.max(0, st - k2) + Math.max(0, k3 - st) - netCost;
      maxProfit = 'Unlimited';
      maxLoss = -netCost * 100;
      breakevens = [+(k3 - netCost).toFixed(2), +(k2 + netCost).toFixed(2)];
      break;
    }
    case 'covered_call': {
      netCost = cp - pCallK2;
      pnlFormula = (st) => st - cp + pCallK2 - Math.max(0, st - k2);
      maxProfit = +((k2 - cp + pCallK2) * 100).toFixed(2);
      maxLoss = -((cp - pCallK2) * 100).toFixed(2);
      breakevens = [+(cp - pCallK2).toFixed(2)];
      break;
    }
    case 'cash_secured_put': {
      const credit = pPutK3;
      pnlFormula = (st) => credit - Math.max(0, k3 - st);
      maxProfit = +(credit * 100).toFixed(2);
      maxLoss = -((k3 - credit) * 100).toFixed(2);
      breakevens = [+(k3 - credit).toFixed(2)];
      break;
    }
    case 'iron_condor': {
      const credit = Math.max(0.2, pPutK3 - pPutK4 + (pCallK2 - pCallK4));
      const wingWidth = Math.max(k2 - k3, 5);
      pnlFormula = (st) => {
        let loss = 0;
        if (st > k2) loss += Math.min(wingWidth, st - k2);
        if (st < k3) loss += Math.min(wingWidth, k3 - st);
        return credit - loss;
      };
      maxProfit = +(credit * 100).toFixed(2);
      maxLoss = -((wingWidth - credit) * 100).toFixed(2);
      breakevens = [+(k3 - credit).toFixed(2), +(k2 + credit).toFixed(2)];
      break;
    }
    default:
      break;
  }

  const minP = Math.max(1, +(cp * 0.75).toFixed(0));
  const maxP = +(cp * 1.25).toFixed(0);
  const stepPx = (maxP - minP) / 60;
  const points = [];
  for (let p = minP; p <= maxP; p += stepPx) {
    const totalPnl = pnlFormula(p) * 100 * qty;
    points.push({ price: +p.toFixed(2), pnl: +totalPnl.toFixed(2) });
  }

  const currentPnl = pnlFormula(target) * 100 * qty;

  return {
    points,
    maxProfit,
    maxLoss,
    breakevens,
    netCost: +(netCost * 100 * qty).toFixed(2),
    currentPnl: +currentPnl.toFixed(2),
    minP,
    maxP,
  };
}
