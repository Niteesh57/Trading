import React, { useState, useMemo } from 'react';
import {
  Layers,
  BarChart2,
  Activity,
  Target,
  Shield,
  TrendingUp,
  TrendingDown,
  Info,
  Maximize2,
  Sliders,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Crosshair
} from 'lucide-react';
import { formatCurrency, formatPercent, formatVolume } from '../../utils/formatters';
import OptionGeminiButton from '../Agent/OptionGeminiButton';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';
import { GlassDropdown } from '../ui_layouts/GlassDropdown';
import { GlassSlider } from '../ui_layouts/GlassSlider';

const STRATEGIES = [
  { id: 'long_call', name: 'Long Call', sentiment: 'Bullish', desc: 'Buy Call option to profit from upward price expansion with capped risk.' },
  { id: 'long_put', name: 'Long Put', sentiment: 'Bearish', desc: 'Buy Put option to profit from downward price drop or hedge stock portfolio.' },
  { id: 'bull_call_spread', name: 'Bull Call Spread', sentiment: 'Moderate Bull', desc: 'Buy lower Call & sell higher Call to reduce premium cost.' },
  { id: 'bear_put_spread', name: 'Bear Put Spread', sentiment: 'Moderate Bear', desc: 'Buy higher Put & sell lower Put to lower entry cost.' },
  { id: 'straddle', name: 'Long Straddle', sentiment: 'High Volatility', desc: 'Buy ATM Call + ATM Put to profit from massive moves in either direction.' },
  { id: 'strangle', name: 'Long Strangle', sentiment: 'High Volatility', desc: 'Buy OTM Put + OTM Call at lower cost for huge directional breakouts.' },
  { id: 'covered_call', name: 'Covered Call', sentiment: 'Neutral / Bull', desc: 'Hold 100 shares and sell an OTM Call to collect cash premium income.' },
  { id: 'cash_secured_put', name: 'Cash-Secured Put', sentiment: 'Neutral / Bull', desc: 'Sell an OTM Put to generate immediate cash yield or buy stock at discount.' },
  { id: 'iron_condor', name: 'Iron Condor', sentiment: 'Range-Bound', desc: 'Collect credit from selling out-of-the-money Call & Put spreads.' },
];

export default function OptionsGraphs({
  calls = [],
  puts = [],
  currentPrice = 100,
  selectedExpiration = '',
  summary = {},
  onAnalyzeOption,
}) {
  const [activeGraph, setActiveGraph] = useState('open_interest'); // 'open_interest', 'volume', 'iv_smile', 'payoff'
  const [layoutMode, setLayoutMode] = useState('diverging'); // 'diverging' (Calls Up / Puts Down), 'side_by_side', 'stacked'
  const [strikeRangeMode, setStrikeRangeMode] = useState('active'); // 'tight' (±5%), 'active' (±10%), 'broad' (±20%), 'all', 'slider'
  const [strikeCountSlider, setStrikeCountSlider] = useState(20);
  const [hoveredStrike, setHoveredStrike] = useState(null);

  // Check if Open Interest is completely 0 for this expiration (typical of intraday daily index contracts pending overnight OCC clearing)
  const hasZeroOI = useMemo(() => {
    const callOI = summary?.total_call_open_interest ?? 0;
    const putOI = summary?.total_put_open_interest ?? 0;
    return callOI === 0 && putOI === 0;
  }, [summary]);

  // Strategy payoff state
  const [selectedStrategy, setSelectedStrategy] = useState('long_call');
  const [contractQty, setContractQty] = useState(1);
  const [customPriceTarget, setCustomPriceTarget] = useState(currentPrice || 100);

  const strategyOptions = useMemo(() => {
    return STRATEGIES.map((st) => ({
      value: st.id,
      label: st.name,
      badge: st.sentiment,
    }));
  }, []);

  // Combine and sort unique strikes
  const strikesData = useMemo(() => {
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
  }, [calls, puts]);

  // Closest strike to spot price (ATM)
  const atmStrike = useMemo(() => {
    if (!strikesData.length || !currentPrice) return 100;
    return strikesData.reduce((prev, curr) => {
      return Math.abs(curr.strike - currentPrice) < Math.abs(prev.strike - currentPrice) ? curr : prev;
    }).strike;
  }, [strikesData, currentPrice]);

  // Market Structure & Wall calculations (with intelligent Volume fallback for 0-OI daily contracts)
  const marketStructure = useMemo(() => {
    if (!strikesData.length) return { callWall: null, putFloor: null, maxVolStrike: null, isVolumeBased: false };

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

    strikesData.forEach((d) => {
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

    const isZeroOI = (maxCallOI === 0 && maxPutOI === 0);

    return {
      callWall: isZeroOI ? callVolWallStrike : callWallStrike,
      maxCallOI: isZeroOI ? maxCallVol : maxCallOI,
      putFloor: isZeroOI ? putVolFloorStrike : putFloorStrike,
      maxPutOI: isZeroOI ? maxPutVol : maxPutOI,
      isVolumeBased: isZeroOI,
      maxVolStrike,
      maxTotalVol,
    };
  }, [strikesData]);

  // Calculate Max Pain strike (OI-based with Volume-weighted fallback for intraday 0-OI contracts)
  const maxPain = useMemo(() => {
    if (!strikesData.length) return null;
    let minLoss = Infinity;
    let maxPainStrike = currentPrice;
    let hasValidData = false;

    // Use volume weighting if open interest has not settled yet
    const useVolume = marketStructure.isVolumeBased;

    strikesData.forEach(({ strike: testPrice }) => {
      let totalLoss = 0;
      strikesData.forEach(({ strike, call, put }) => {
        const cWeight = useVolume ? (call?.volume || 0) : (call?.openInterest || 0);
        const pWeight = useVolume ? (put?.volume || 0) : (put?.openInterest || 0);
        if (cWeight > 0 || pWeight > 0) hasValidData = true;

        if (testPrice > strike && cWeight > 0) {
          totalLoss += (testPrice - strike) * cWeight;
        }
        if (testPrice < strike && pWeight > 0) {
          totalLoss += (strike - testPrice) * pWeight;
        }
      });
      if (totalLoss < minLoss) {
        minLoss = totalLoss;
        maxPainStrike = testPrice;
      }
    });

    return hasValidData ? maxPainStrike : atmStrike;
  }, [strikesData, currentPrice, atmStrike, marketStructure.isVolumeBased]);

  // Flexible Strike Filtering: user can choose tight ±5%, active ±10%, broad ±20%, slider count, or all
  const visibleStrikes = useMemo(() => {
    if (!strikesData.length) return [];
    if (!currentPrice) return strikesData;

    if (strikeRangeMode === 'all') {
      return strikesData;
    }

    if (strikeRangeMode === 'slider') {
      const sortedByDistance = [...strikesData].sort(
        (a, b) => Math.abs(a.strike - currentPrice) - Math.abs(b.strike - currentPrice)
      );
      const chosen = sortedByDistance.slice(0, Math.min(strikeCountSlider, strikesData.length));
      return chosen.sort((a, b) => a.strike - b.strike);
    }

    let maxDiffRatio = 0.10; // active ±10%
    if (strikeRangeMode === 'tight') maxDiffRatio = 0.05; // tight ±5%
    else if (strikeRangeMode === 'broad') maxDiffRatio = 0.22; // broad ±22%

    const filtered = strikesData.filter((d) => {
      const diff = Math.abs(d.strike - currentPrice) / currentPrice;
      return diff <= maxDiffRatio;
    });

    // Safeguard: Ensure at least 10 strikes if available so chart is never too sparse
    if (filtered.length < 10 && strikesData.length >= 10) {
      const sortedByDistance = [...strikesData].sort(
        (a, b) => Math.abs(a.strike - currentPrice) - Math.abs(b.strike - currentPrice)
      );
      return sortedByDistance.slice(0, Math.min(16, strikesData.length)).sort((a, b) => a.strike - b.strike);
    }

    return filtered.length > 0 ? filtered : strikesData;
  }, [strikesData, currentPrice, strikeRangeMode, strikeCountSlider]);

  const maxVol = useMemo(() => {
    const peak = Math.max(
      1,
      ...visibleStrikes.map((d) => Math.max(d.call?.volume || 0, d.put?.volume || 0))
    );
    return peak * 1.15;
  }, [visibleStrikes]);

  // Scales for Open Interest: if hasZeroOI, scale by Volume so bars are beautifully proportioned
  const maxOI = useMemo(() => {
    if (hasZeroOI) {
      return maxVol;
    }
    const peak = Math.max(
      1,
      ...visibleStrikes.map((d) => Math.max(d.call?.openInterest || 0, d.put?.openInterest || 0))
    );
    return peak * 1.15; // 15% headroom for clean breathing room
  }, [visibleStrikes, hasZeroOI, maxVol]);

  // Coordinates helper for Bar Charts
  const svgWidth = 1000;
  const svgHeight = 390;
  const leftMargin = 68;
  const rightMargin = 32;
  const chartWidth = svgWidth - leftMargin - rightMargin;
  const numBars = visibleStrikes.length;
  const step = numBars > 0 ? chartWidth / numBars : 10;

  // Exact Spot Price X-Coordinate Interpolation
  const getSpotX = () => {
    if (!currentPrice || !visibleStrikes.length) return null;
    const firstStrike = visibleStrikes[0].strike;
    const lastStrike = visibleStrikes[visibleStrikes.length - 1].strike;
    if (currentPrice < firstStrike || currentPrice > lastStrike) return null;

    let prevIdx = 0;
    for (let i = 0; i < visibleStrikes.length - 1; i++) {
      if (visibleStrikes[i].strike <= currentPrice && visibleStrikes[i + 1].strike >= currentPrice) {
        prevIdx = i;
        break;
      }
    }
    const s1 = visibleStrikes[prevIdx].strike;
    const s2 = visibleStrikes[prevIdx + 1]?.strike ?? s1;
    const ratio = s2 === s1 ? 0 : (currentPrice - s1) / (s2 - s1);
    const cx1 = leftMargin + (prevIdx + 0.5) * step;
    const cx2 = leftMargin + (prevIdx + 1.5) * step;
    return cx1 + ratio * (cx2 - cx1);
  };

  const spotX = getSpotX();

  // Max Pain X-coordinate
  const maxPainIdx = visibleStrikes.findIndex((d) => d.strike === maxPain);
  const maxPainX = maxPainIdx >= 0 ? leftMargin + (maxPainIdx + 0.5) * step : null;

  // Dynamic pixel-based stride calculation for X-axis labels to strictly prevent collisions
  const labelStride = useMemo(() => {
    if (numBars <= 0) return 1;
    // Each 4-5 digit strike label needs ~62px of horizontal clearance
    const minSpacingPx = 62;
    const stride = Math.ceil(minSpacingPx / Math.max(step, 1));
    return Math.max(1, stride);
  }, [numBars, step]);

  // Mouse hover handler
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const svgX = (mouseX / rect.width) * svgWidth;

    if (svgX >= leftMargin && svgX <= svgWidth - rightMargin && numBars > 0) {
      const idx = Math.floor((svgX - leftMargin) / step);
      if (idx >= 0 && idx < numBars) {
        setHoveredStrike({
          ...visibleStrikes[idx],
          idx,
          cx: leftMargin + (idx + 0.5) * step,
          clientX: e.clientX,
          clientY: e.clientY,
        });
        return;
      }
    }
    setHoveredStrike(null);
  };

  // Strategy payoff setup
  const otmCallStrike = useMemo(() => {
    const higher = strikesData.filter((d) => d.strike > currentPrice);
    return higher.length ? higher[Math.min(1, higher.length - 1)].strike : atmStrike;
  }, [strikesData, currentPrice, atmStrike]);

  const otmPutStrike = useMemo(() => {
    const lower = strikesData.filter((d) => d.strike < currentPrice);
    return lower.length ? lower[Math.max(0, lower.length - 2)].strike : atmStrike;
  }, [strikesData, currentPrice, atmStrike]);

  const farOtmCallStrike = useMemo(() => {
    const higher = strikesData.filter((d) => d.strike > otmCallStrike);
    return higher.length ? higher[Math.min(2, higher.length - 1)].strike : otmCallStrike + 5;
  }, [strikesData, otmCallStrike]);

  const farOtmPutStrike = useMemo(() => {
    const lower = strikesData.filter((d) => d.strike < otmPutStrike);
    return lower.length ? lower[Math.max(0, lower.length - 2)].strike : Math.max(1, otmPutStrike - 5);
  }, [strikesData, otmPutStrike]);

  const strategyPayoff = useMemo(() => {
    const cp = currentPrice || 100;
    const findContract = (strike, type) => {
      const row = strikesData.find((d) => d.strike === strike);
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

    switch (selectedStrategy) {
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
        pnlFormula = (st) => (st - cp) + pCallK2 - Math.max(0, st - k2);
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
        const credit = Math.max(0.2, (pPutK3 - pPutK4) + (pCallK2 - pCallK4));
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
      const pnlPerShare = pnlFormula(p);
      const totalPnl = pnlPerShare * 100 * contractQty;
      points.push({ price: +p.toFixed(2), pnl: +totalPnl.toFixed(2) });
    }

    const currentPnl = pnlFormula(customPriceTarget) * 100 * contractQty;

    return {
      points,
      maxProfit,
      maxLoss,
      breakevens,
      netCost: +(netCost * 100 * contractQty).toFixed(2),
      currentPnl: +currentPnl.toFixed(2),
      minP,
      maxP,
    };
  }, [
    selectedStrategy,
    currentPrice,
    strikesData,
    atmStrike,
    otmCallStrike,
    otmPutStrike,
    farOtmCallStrike,
    farOtmPutStrike,
    contractQty,
    customPriceTarget,
  ]);

  return (
    <div className="options-graphs-wrapper" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 1. Master View Selector Bar */}
      {/* 1. Master View Selector Bar & Institutional Structure Cards */}
      <div className="stats-card" style={{ padding: '0.65rem 1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem', flexWrap: 'wrap' }}>
          {/* Left: Options Analysis Segmented Controller */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Options Analysis:
            </span>
            <div className="timeframe-button-group glass-segmented-control">
              <button
                className={`timeframe-btn ${activeGraph === 'open_interest' ? 'active' : ''}`}
                onClick={() => setActiveGraph('open_interest')}
                title="Open Interest Profile"
              >
                <Layers size={13} style={{ marginRight: '4px' }} />
                Open Interest
              </button>
              <button
                className={`timeframe-btn ${activeGraph === 'volume' ? 'active' : ''}`}
                onClick={() => setActiveGraph('volume')}
                title="Volume Profile"
              >
                <BarChart2 size={13} style={{ marginRight: '4px' }} />
                Volume Profile
              </button>
              <button
                className={`timeframe-btn ${activeGraph === 'iv_smile' ? 'active' : ''}`}
                onClick={() => setActiveGraph('iv_smile')}
                title="Implied Volatility Smile & Skew"
              >
                <Activity size={13} style={{ marginRight: '4px' }} />
                IV Smile
              </button>
              <button
                className={`timeframe-btn ${activeGraph === 'payoff' ? 'active' : ''}`}
                onClick={() => setActiveGraph('payoff')}
                title="Strategy Payoff Simulator"
              >
                <Target size={13} style={{ marginRight: '4px' }} />
                Payoff Simulator
              </button>
            </div>
          </div>

          {/* Right (To the side): Institutional Market Structure Cards with iOS Glass Finish */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {/* Spot Price */}
            <div className="glass-wall-stat-card blue compact">
              <IosGlassIcon icon={Crosshair} variant="blue" size={20} flat={true} />
              <div>
                <span className="glass-wall-label" style={{ color: '#a1a1aa' }}>Spot Price</span>
                <div className="glass-wall-val" style={{ color: '#38bdf8' }}>
                  {formatCurrency(currentPrice)}
                </div>
              </div>
            </div>

            {/* Call Wall (Major Resistance) */}
            {marketStructure.callWall && (
              <div
                className="glass-wall-stat-card green compact"
                title={marketStructure.isVolumeBased ? 'Volume-derived call resistance wall for daily intraday contract' : 'Institutional Open Interest call wall'}
              >
                <IosGlassIcon icon={TrendingUp} variant="green" size={20} flat={true} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span className="glass-wall-label" style={{ color: '#a1a1aa' }}>
                      Call Wall {marketStructure.isVolumeBased ? '(Vol)' : ''}
                    </span>
                    <span className="glass-wall-tag green">
                      +{(((marketStructure.callWall - currentPrice) / currentPrice) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="glass-wall-val" style={{ color: '#22c55e' }}>
                    ${marketStructure.callWall.toFixed(1)}
                  </div>
                </div>
              </div>
            )}

            {/* Put Floor (Major Support) */}
            {marketStructure.putFloor && (
              <div
                className="glass-wall-stat-card red compact"
                title={marketStructure.isVolumeBased ? 'Volume-derived put support floor for daily intraday contract' : 'Institutional Open Interest put floor'}
              >
                <IosGlassIcon icon={TrendingDown} variant="red" size={20} flat={true} />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span className="glass-wall-label" style={{ color: '#a1a1aa' }}>
                      Put Floor {marketStructure.isVolumeBased ? '(Vol)' : ''}
                    </span>
                    <span className="glass-wall-tag red">
                      {(((marketStructure.putFloor - currentPrice) / currentPrice) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="glass-wall-val" style={{ color: '#ef4444' }}>
                    ${marketStructure.putFloor.toFixed(1)}
                  </div>
                </div>
              </div>
            )}

            {/* Max Pain */}
            {maxPain && (
              <div
                className="glass-wall-stat-card amber compact"
                title={marketStructure.isVolumeBased ? 'Volume-weighted theoretical strike for intraday daily contract' : 'Expiration Max Pain Target'}
              >
                <IosGlassIcon icon={Target} variant="amber" size={20} flat={true} />
                <div>
                  <span className="glass-wall-label" style={{ color: '#a1a1aa' }}>
                    Max Pain {marketStructure.isVolumeBased ? '(Vol)' : ''}
                  </span>
                  <div className="glass-wall-val" style={{ color: '#f59e0b' }}>
                    ${maxPain.toFixed(1)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. OPEN INTEREST GRAPH */}
      {activeGraph === 'open_interest' && (
        <div className="stats-card" style={{ padding: '1.25rem' }}>
          {/* Card Header & Dynamic Profile Controls */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Layers size={18} color="var(--primary)" />
                {hasZeroOI ? 'Call vs. Put Active Liquidity Flow' : 'Call vs. Put Open Interest Profile'}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                {hasZeroOI
                  ? `Active intraday trading flow across strikes for ${selectedExpiration || 'current expiry'}. Tallest bars highlight concentrated volume floors and resistance ceilings.`
                  : `Outstanding open contracts across strikes for ${selectedExpiration || 'current expiry'}. Tallest bars highlight dominant support floors and resistance walls.`}
              </p>
            </div>

            {/* Legend */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', fontSize: '0.75rem', fontWeight: 600, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '12px', background: 'linear-gradient(to bottom, #34d399, #10b981)', borderRadius: '3px' }} />
                <span>
                  {hasZeroOI
                    ? `Call Flow (${formatVolume(summary.total_call_volume)} vol)`
                    : `Call OI (${formatVolume(summary.total_call_open_interest)})`}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '12px', background: 'linear-gradient(to bottom, #f87171, #ef4444)', borderRadius: '3px' }} />
                <span>
                  {hasZeroOI
                    ? `Put Flow (${formatVolume(summary.total_put_volume)} vol)`
                    : `Put OI (${formatVolume(summary.total_put_open_interest)})`}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '16px', height: '2px', backgroundColor: '#2563eb', borderTop: '2px dashed #2563eb' }} />
                <span>Spot ${currentPrice?.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Intraday 0-OI Notice Banner */}
          {hasZeroOI && (
            <div style={{
              margin: '0.25rem 0 1rem',
              padding: '0.65rem 1rem',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08), rgba(251, 191, 36, 0.04))',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#92400e' }}>
                <Sparkles size={16} color="#d97706" style={{ flexShrink: 0 }} />
                <span>
                  <strong>Intraday Daily Option (Pending Overnight OCC Clearing):</strong> CBOE daily contracts settle open interest overnight at OCC. Outstanding trading liquidity is plotted below from <strong>Active Volume Flow</strong> ({formatVolume(summary.total_call_volume + summary.total_put_volume)} total contracts).
                </span>
              </div>
              <button
                type="button"
                className="timeframe-btn"
                style={{ background: '#f59e0b', color: '#fff', border: 'none', fontWeight: 600, padding: '4px 10px', fontSize: '0.75rem' }}
                onClick={() => setActiveGraph('volume')}
              >
                <BarChart2 size={12} style={{ marginRight: '4px' }} />
                View Full Volume Profile
              </button>
            </div>
          )}

          {/* Interactive Free-Flowing Controls Strip (Strike Range & Layout Style) */}
          <div className="options-controls-strip">
            {/* Layout Mode Selector */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Layout Style:</span>
              <div className="timeframe-button-group">
                <button
                  className={`timeframe-btn ${layoutMode === 'diverging' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('diverging')}
                  title="Institutional Bidirectional View: Calls UP, Puts DOWN. No crowding."
                >
                  Diverging (Calls ↑ / Puts ↓)
                </button>
                <button
                  className={`timeframe-btn ${layoutMode === 'side_by_side' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('side_by_side')}
                  title="Classic Side-by-Side Dual Bars"
                >
                  Side-by-Side
                </button>
                <button
                  className={`timeframe-btn ${layoutMode === 'stacked' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('stacked')}
                  title="Stacked Combined Strike Liquidity"
                >
                  Stacked
                </button>
              </div>
            </div>

            {/* Strike Range Zoom Filters */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Strike Scope:</span>
              <div className="timeframe-button-group">
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'tight' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('tight')}
                  title="Focused ATM view: ±5% around spot price for maximum bar width"
                >
                  Focused (±5%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'active' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('active')}
                  title="Standard Active zone: ±10% around spot"
                >
                  Active (±10%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'broad' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('broad')}
                  title="Broad Market view: ±20%"
                >
                  Broad (±20%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'all' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('all')}
                  title="Full option chain"
                >
                  All Strikes ({strikesData.length})
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'slider' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('slider')}
                  title="Custom strike slider"
                >
                  <Sliders size={11} style={{ marginRight: '3px' }} />
                  Custom ({visibleStrikes.length})
                </button>
              </div>

              {strikeRangeMode === 'slider' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginLeft: '0.5rem' }}>
                  <div style={{ width: '130px' }}>
                    <GlassSlider
                      min={10}
                      max={Math.min(60, strikesData.length || 30)}
                      step={2}
                      value={strikeCountSlider}
                      onChange={setStrikeCountSlider}
                      format={(v) => `${v}`}
                      ariaLabel="Number of strikes"
                    />
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                    {visibleStrikes.length} strikes
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* SVG Canvas Area */}
          <div
            className="options-chart-svg-container"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredStrike(null)}
          >
            <svg
              width="100%"
              height="390"
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="xMidYMid meet"
              style={{ display: 'block' }}
            >
              <defs>
                {/* Vibrant Gradients */}
                <linearGradient id="callGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
                <linearGradient id="putGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f43f5e" />
                  <stop offset="100%" stopColor="#be123c" />
                </linearGradient>
                <linearGradient id="callHoverGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6ee7b7" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <linearGradient id="putHoverGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fda4af" />
                  <stop offset="100%" stopColor="#f43f5e" />
                </linearGradient>
              </defs>

              {/* DIVERGING LAYOUT (Calls UP, Puts DOWN) */}
              {layoutMode === 'diverging' && (
                <g>
                  {/* Grid Lines and Y-Axis labels */}
                  {/* Center Zero Baseline */}
                  <line x1={leftMargin - 10} y1="195" x2={svgWidth - rightMargin} y2="195" stroke="#cbd5e1" strokeWidth="1.5" />
                  <text x={leftMargin - 14} y="199" textAnchor="end" fontSize="11" fill="#64748b" fontWeight="600" fontFamily="var(--font-mono)">
                    0
                  </text>

                  {/* Positive Gridlines (Call OI) */}
                  {[0.5, 1.0].map((pct, idx) => {
                    const y = 195 - pct * 145;
                    const val = Math.round(maxOI * pct);
                    return (
                      <g key={`call-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#10b981" fontWeight="600" fontFamily="var(--font-mono)">
                          +{formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Negative Gridlines (Put OI) */}
                  {[0.5, 1.0].map((pct, idx) => {
                    const y = 195 + pct * 135;
                    const val = Math.round(maxOI * pct);
                    return (
                      <g key={`put-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#ef4444" fontWeight="600" fontFamily="var(--font-mono)">
                          -{formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Subtle Direction Watermarks */}
                  <text x={svgWidth - rightMargin} y="42" textAnchor="end" fontSize="10" fill="#10b981" fontWeight="700" letterSpacing="0.05em" opacity="0.6">
                    ▲ CALL RESISTANCE (CEILING)
                  </text>
                  <text x={svgWidth - rightMargin} y="335" textAnchor="end" fontSize="10" fill="#ef4444" fontWeight="700" letterSpacing="0.05em" opacity="0.6">
                    ▼ PUT SUPPORT (FLOOR)
                  </text>

                  {/* Diverging Bars */}
                  {visibleStrikes.map((d, i) => {
                    const cx = leftMargin + (i + 0.5) * step;
                    const barW = Math.min(36, Math.max(9, step * 0.68));
                    const barX = cx - barW / 2;

                    const callMetric = hasZeroOI ? (d.call?.volume || 0) : (d.call?.openInterest || 0);
                    const putMetric = hasZeroOI ? (d.put?.volume || 0) : (d.put?.openInterest || 0);

                    const callH = Math.min(145, (callMetric / maxOI) * 145);
                    const putH = Math.min(135, (putMetric / maxOI) * 135);

                    const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;
                    const isAtm = d.strike === atmStrike;

                    return (
                      <g key={d.strike}>
                        {/* Hover Column Highlight */}
                        {isHovered && (
                          <rect
                            x={cx - step / 2}
                            y="25"
                            width={step}
                            height="315"
                            fill="#3b82f6"
                            fillOpacity="0.06"
                            rx="4"
                          />
                        )}

                        {/* Call Bar (Extends UP from 195) */}
                        {callH > 0 && (
                          <rect
                            x={barX}
                            y={195 - callH}
                            width={barW}
                            height={callH}
                            fill={isHovered ? 'url(#callHoverGrad)' : 'url(#callGrad)'}
                            rx={Math.min(4, barW / 3)}
                            style={{ transition: 'all 0.15s ease' }}
                          />
                        )}

                        {/* Put Bar (Extends DOWN from 195) */}
                        {putH > 0 && (
                          <rect
                            x={barX}
                            y={195}
                            width={barW}
                            height={putH}
                            fill={isHovered ? 'url(#putHoverGrad)' : 'url(#putGrad)'}
                            rx={Math.min(4, barW / 3)}
                            style={{ transition: 'all 0.15s ease' }}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* SIDE-BY-SIDE LAYOUT */}
              {layoutMode === 'side_by_side' && (
                <g>
                  {/* Grid Lines */}
                  {[0.25, 0.5, 0.75, 1.0].map((pct, idx) => {
                    const y = 325 - pct * 265;
                    const val = Math.round(maxOI * pct);
                    return (
                      <g key={`sbs-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#64748b" fontFamily="var(--font-mono)">
                          {formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}
                  <line x1={leftMargin - 10} y1="325" x2={svgWidth - rightMargin} y2="325" stroke="#cbd5e1" strokeWidth="1.5" />

                  {/* Dual Bars */}
                  {visibleStrikes.map((d, i) => {
                    const cx = leftMargin + (i + 0.5) * step;
                    const subW = Math.min(22, Math.max(5, step * 0.42));
                    const gap = 2;
                    const callX = cx - subW - gap / 2;
                    const putX = cx + gap / 2;

                    const callMetric = hasZeroOI ? (d.call?.volume || 0) : (d.call?.openInterest || 0);
                    const putMetric = hasZeroOI ? (d.put?.volume || 0) : (d.put?.openInterest || 0);

                    const callH = (callMetric / maxOI) * 265;
                    const putH = (putMetric / maxOI) * 265;

                    const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;

                    return (
                      <g key={d.strike}>
                        {isHovered && (
                          <rect x={cx - step / 2} y="30" width={step} height="295" fill="#3b82f6" fillOpacity="0.06" rx="4" />
                        )}
                        <rect
                          x={callX}
                          y={325 - callH}
                          width={subW}
                          height={callH}
                          fill={isHovered ? 'url(#callHoverGrad)' : 'url(#callGrad)'}
                          rx={Math.min(3, subW / 3)}
                        />
                        <rect
                          x={putX}
                          y={325 - putH}
                          width={subW}
                          height={putH}
                          fill={isHovered ? 'url(#putHoverGrad)' : 'url(#putGrad)'}
                          rx={Math.min(3, subW / 3)}
                        />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* STACKED LAYOUT */}
              {layoutMode === 'stacked' && (
                <g>
                  {[0.25, 0.5, 0.75, 1.0].map((pct, idx) => {
                    const y = 325 - pct * 265;
                    const val = Math.round(maxOI * 2 * pct);
                    return (
                      <g key={`stacked-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#64748b" fontFamily="var(--font-mono)">
                          {formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}
                  <line x1={leftMargin - 10} y1="325" x2={svgWidth - rightMargin} y2="325" stroke="#cbd5e1" strokeWidth="1.5" />

                  {visibleStrikes.map((d, i) => {
                    const cx = leftMargin + (i + 0.5) * step;
                    const barW = Math.min(34, Math.max(9, step * 0.7));
                    const barX = cx - barW / 2;

                    const callMetric = hasZeroOI ? (d.call?.volume || 0) : (d.call?.openInterest || 0);
                    const putMetric = hasZeroOI ? (d.put?.volume || 0) : (d.put?.openInterest || 0);

                    const scaleTotal = maxOI * 1.8;
                    const callH = (callMetric / scaleTotal) * 265;
                    const putH = (putMetric / scaleTotal) * 265;

                    const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;

                    return (
                      <g key={d.strike}>
                        {isHovered && (
                          <rect x={cx - step / 2} y="30" width={step} height="295" fill="#3b82f6" fillOpacity="0.06" rx="4" />
                        )}
                        {/* Call on bottom */}
                        <rect x={barX} y={325 - callH} width={barW} height={callH} fill="url(#callGrad)" />
                        {/* Put stacked on top */}
                        <rect x={barX} y={325 - callH - putH} width={barW} height={putH} fill="url(#putGrad)" rx={Math.min(4, barW / 3)} />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Spot Price Marker Line & Badge */}
              {spotX !== null && (
                <g>
                  <line
                    x1={spotX}
                    y1="25"
                    x2={spotX}
                    y2="340"
                    stroke="#2563eb"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                  {/* Spot Badge */}
                  <g transform={`translate(${spotX}, 14)`}>
                    <rect
                      x="-44"
                      y="0"
                      width="88"
                      height="20"
                      rx="5"
                      fill="#2563eb"
                      style={{ filter: 'drop-shadow(0 2px 4px rgba(37,99,235,0.25))' }}
                    />
                    <text
                      x="0"
                      y="14"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="var(--font-mono)"
                    >
                      Spot ${currentPrice?.toFixed(2)}
                    </text>
                  </g>
                </g>
              )}

              {/* Max Pain Marker */}
              {maxPainX !== null && (
                <g>
                  <line
                    x1={maxPainX}
                    y1="28"
                    x2={maxPainX}
                    y2="340"
                    stroke="#d97706"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.65"
                  />
                </g>
              )}

              {/* X-AXIS STRIKE LABELS: Zero collisions with highlighted ATM badge */}
              {visibleStrikes.map((d, i) => {
                const cx = leftMargin + (i + 0.5) * step;
                const isAtm = d.strike === atmStrike;
                const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;
                const atmIdx = visibleStrikes.findIndex((s) => s.strike === atmStrike);
                const atmCx = atmIdx >= 0 ? leftMargin + (atmIdx + 0.5) * step : -999;
                const collidesWithAtm = !isAtm && Math.abs(cx - atmCx) < 48;

                // Center strides around ATM so spacing is balanced and ATM is always prominent
                const distFromAtm = atmIdx >= 0 ? Math.abs(i - atmIdx) : i;
                const isStrideMatch = distFromAtm % labelStride === 0;

                // Show label if it matches stride or is ATM/hovered
                const shouldShow = isAtm || isHovered || (!collidesWithAtm && isStrideMatch);

                if (!shouldShow) return null;

                return (
                  <g key={`lbl-${d.strike}`}>
                    {isAtm ? (
                      // Highlighted ATM Strike Badge
                      <g>
                        <rect
                          x={cx - 24}
                          y="348"
                          width="48"
                          height="19"
                          rx="4"
                          fill="#2563eb"
                        />
                        <text
                          x={cx}
                          y="362"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="10.5"
                          fontWeight="700"
                          fontFamily="var(--font-mono)"
                        >
                          {d.strike}
                        </text>
                        <text
                          x={cx}
                          y="378"
                          textAnchor="middle"
                          fill="#2563eb"
                          fontSize="8.5"
                          fontWeight="700"
                        >
                          ATM
                        </text>
                      </g>
                    ) : (
                      // Standard Strike Label
                      <text
                        x={cx}
                        y="362"
                        textAnchor="middle"
                        fill={isHovered ? 'var(--text-main)' : '#64748b'}
                        fontSize="10.5"
                        fontWeight={isHovered ? '700' : '500'}
                        fontFamily="var(--font-mono)"
                      >
                        {d.strike}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Interactive Floating Hover Card */}
            {hoveredStrike && (
              <div
                className="options-floating-tooltip"
                style={{
                  top: '16px',
                  right: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', borderBottom: '1px solid #27272a', paddingBottom: '0.35rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#ffffff', fontFamily: 'var(--font-mono)' }}>
                    Strike ${hoveredStrike.strike}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      color: hoveredStrike.strike >= currentPrice ? '#22c55e' : '#ef4444',
                      background: hoveredStrike.strike >= currentPrice ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      padding: '1px 6px',
                      borderRadius: '4px',
                    }}
                  >
                    {hoveredStrike.strike === atmStrike
                      ? 'ATM Zone'
                      : `${(((hoveredStrike.strike - currentPrice) / currentPrice) * 100).toFixed(1)}% ${
                          hoveredStrike.strike > currentPrice ? 'OTM Call' : 'ITM Call'
                        }`}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#22c55e', fontWeight: 600 }}>
                      {hasZeroOI ? 'Call Volume Flow:' : 'Call Open Interest:'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                      {(hasZeroOI ? (hoveredStrike.call?.volume || 0) : (hoveredStrike.call?.openInterest || 0)).toLocaleString()} contracts
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#ef4444', fontWeight: 600 }}>
                      {hasZeroOI ? 'Put Volume Flow:' : 'Put Open Interest:'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                      {(hasZeroOI ? (hoveredStrike.put?.volume || 0) : (hoveredStrike.put?.openInterest || 0)).toLocaleString()} contracts
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px', paddingTop: '3px', borderTop: '1px dashed #27272a' }}>
                    <span style={{ color: '#a1a1aa' }}>Strike P/C Ratio:</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#ffffff' }}>
                      {(
                        (hasZeroOI ? (hoveredStrike.put?.volume || 0) : (hoveredStrike.put?.openInterest || 0)) /
                        Math.max(1, hasZeroOI ? (hoveredStrike.call?.volume || 0) : (hoveredStrike.call?.openInterest || 0))
                      ).toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#a1a1aa' }}>Volume (Call / Put):</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#ffffff' }}>
                      {formatVolume(hoveredStrike.call?.volume || 0)} / {formatVolume(hoveredStrike.put?.volume || 0)}
                    </span>
                  </div>
                </div>

                {hoveredStrike.strike === marketStructure.callWall && (
                  <div style={{ marginTop: '0.4rem', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)', padding: '3px 6px', borderRadius: '4px', color: '#22c55e', fontWeight: 700, fontSize: '0.7rem', textAlign: 'center' }}>
                    🔥 Major Call Resistance Wall
                  </div>
                )}
                {hoveredStrike.strike === marketStructure.putFloor && (
                  <div style={{ marginTop: '0.4rem', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '3px 6px', borderRadius: '4px', color: '#ef4444', fontWeight: 700, fontSize: '0.7rem', textAlign: 'center' }}>
                    🛡️ Major Put Support Floor
                  </div>
                )}
                {hoveredStrike.strike === maxPain && (
                  <div style={{ marginTop: '0.4rem', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '3px 6px', borderRadius: '4px', color: '#f59e0b', fontWeight: 700, fontSize: '0.7rem', textAlign: 'center' }}>
                    ⚠️ Expiration Max Pain Target
                  </div>
                )}

                {onAnalyzeOption && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '0.6rem', paddingTop: '0.5rem', borderTop: '1px solid #27272a' }}>
                    {hoveredStrike.put && (
                      <OptionGeminiButton
                        onClick={() => onAnalyzeOption(hoveredStrike.put, 'put', hoveredStrike.strike)}
                        size="sm"
                        label="AI Put"
                        title="Analyze Put with Gemini AI"
                      />
                    )}
                    {hoveredStrike.call && (
                      <OptionGeminiButton
                        onClick={() => onAnalyzeOption(hoveredStrike.call, 'call', hoveredStrike.strike)}
                        size="sm"
                        label="AI Call"
                        title="Analyze Call with Gemini AI"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. VOLUME PROFILE GRAPH */}
      {activeGraph === 'volume' && (
        <div className="stats-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <BarChart2 size={18} color="var(--primary)" />
                Call vs. Put Trading Volume Profile
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Active intraday trading volume by strike. Spikes indicate aggressive directional speculative flow or institutional block hedges.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', fontSize: '0.75rem', fontWeight: 600, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '12px', backgroundColor: '#3b82f6', borderRadius: '3px' }} />
                <span>Call Volume ({formatVolume(summary.total_call_volume)})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '12px', backgroundColor: '#f97316', borderRadius: '3px' }} />
                <span>Put Volume ({formatVolume(summary.total_put_volume)})</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '16px', height: '2px', backgroundColor: '#2563eb', borderTop: '2px dashed #2563eb' }} />
                <span>Spot ${currentPrice?.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Volume Profile Controls */}
          <div className="options-controls-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Layout Style:</span>
              <div className="timeframe-button-group">
                <button
                  className={`timeframe-btn ${layoutMode === 'diverging' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('diverging')}
                >
                  Diverging (Calls ↑ / Puts ↓)
                </button>
                <button
                  className={`timeframe-btn ${layoutMode === 'side_by_side' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('side_by_side')}
                >
                  Side-by-Side
                </button>
                <button
                  className={`timeframe-btn ${layoutMode === 'stacked' ? 'active' : ''}`}
                  onClick={() => setLayoutMode('stacked')}
                >
                  Stacked
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Strike Scope:</span>
              <div className="timeframe-button-group">
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'tight' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('tight')}
                >
                  Focused (±5%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'active' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('active')}
                >
                  Active (±10%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'broad' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('broad')}
                >
                  Broad (±20%)
                </button>
                <button
                  className={`timeframe-btn ${strikeRangeMode === 'all' ? 'active' : ''}`}
                  onClick={() => setStrikeRangeMode('all')}
                >
                  All ({strikesData.length})
                </button>
              </div>
            </div>
          </div>

          {/* SVG Volume Area */}
          <div
            className="options-chart-svg-container"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredStrike(null)}
          >
            <svg
              width="100%"
              height="390"
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              preserveAspectRatio="xMidYMid meet"
              style={{ display: 'block' }}
            >
              <defs>
                <linearGradient id="callVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
                <linearGradient id="putVolGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
              </defs>

              {layoutMode === 'diverging' ? (
                <g>
                  <line x1={leftMargin - 10} y1="195" x2={svgWidth - rightMargin} y2="195" stroke="#cbd5e1" strokeWidth="1.5" />
                  <text x={leftMargin - 14} y="199" textAnchor="end" fontSize="11" fill="#64748b" fontWeight="600" fontFamily="var(--font-mono)">
                    0
                  </text>

                  {[0.5, 1.0].map((pct, idx) => {
                    const y = 195 - pct * 145;
                    const val = Math.round(maxVol * pct);
                    return (
                      <g key={`cv-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#3b82f6" fontWeight="600" fontFamily="var(--font-mono)">
                          +{formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}

                  {[0.5, 1.0].map((pct, idx) => {
                    const y = 195 + pct * 135;
                    const val = Math.round(maxVol * pct);
                    return (
                      <g key={`pv-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#f97316" fontWeight="600" fontFamily="var(--font-mono)">
                          -{formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}

                  {visibleStrikes.map((d, i) => {
                    const cx = leftMargin + (i + 0.5) * step;
                    const barW = Math.min(36, Math.max(9, step * 0.68));
                    const barX = cx - barW / 2;

                    const callV = d.call?.volume || 0;
                    const putV = d.put?.volume || 0;

                    const callH = Math.min(145, (callV / maxVol) * 145);
                    const putH = Math.min(135, (putV / maxVol) * 135);

                    const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;

                    return (
                      <g key={d.strike}>
                        {isHovered && (
                          <rect x={cx - step / 2} y="25" width={step} height="315" fill="#3b82f6" fillOpacity="0.06" rx="4" />
                        )}
                        {callH > 0 && (
                          <rect x={barX} y={195 - callH} width={barW} height={callH} fill="url(#callVolGrad)" rx={Math.min(4, barW / 3)} />
                        )}
                        {putH > 0 && (
                          <rect x={barX} y={195} width={barW} height={putH} fill="url(#putVolGrad)" rx={Math.min(4, barW / 3)} />
                        )}
                      </g>
                    );
                  })}
                </g>
              ) : (
                <g>
                  {[0.25, 0.5, 0.75, 1.0].map((pct, idx) => {
                    const y = 325 - pct * 265;
                    const val = Math.round(maxVol * pct);
                    return (
                      <g key={`v-grid-${idx}`}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#64748b" fontFamily="var(--font-mono)">
                          {formatVolume(val)}
                        </text>
                      </g>
                    );
                  })}
                  <line x1={leftMargin - 10} y1="325" x2={svgWidth - rightMargin} y2="325" stroke="#cbd5e1" strokeWidth="1.5" />

                  {visibleStrikes.map((d, i) => {
                    const cx = leftMargin + (i + 0.5) * step;
                    const subW = Math.min(22, Math.max(5, step * 0.42));
                    const gap = 2;
                    const callX = cx - subW - gap / 2;
                    const putX = cx + gap / 2;

                    const callV = d.call?.volume || 0;
                    const putV = d.put?.volume || 0;

                    const callH = (callV / maxVol) * 265;
                    const putH = (putV / maxVol) * 265;

                    return (
                      <g key={d.strike}>
                        <rect x={callX} y={325 - callH} width={subW} height={callH} fill="url(#callVolGrad)" rx={Math.min(3, subW / 3)} />
                        <rect x={putX} y={325 - putH} width={subW} height={putH} fill="url(#putVolGrad)" rx={Math.min(3, subW / 3)} />
                      </g>
                    );
                  })}
                </g>
              )}

              {/* Spot Marker */}
              {spotX !== null && (
                <g>
                  <line x1={spotX} y1="25" x2={spotX} y2="340" stroke="#2563eb" strokeWidth="2" strokeDasharray="4 3" />
                  <g transform={`translate(${spotX}, 14)`}>
                    <rect x="-44" y="0" width="88" height="20" rx="5" fill="#2563eb" />
                    <text x="0" y="14" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="700" fontFamily="var(--font-mono)">
                      Spot ${currentPrice?.toFixed(2)}
                    </text>
                  </g>
                </g>
              )}

              {/* X-Axis labels */}
              {visibleStrikes.map((d, i) => {
                const cx = leftMargin + (i + 0.5) * step;
                const isAtm = d.strike === atmStrike;
                const isHovered = hoveredStrike && hoveredStrike.strike === d.strike;
                const atmIdx = visibleStrikes.findIndex((s) => s.strike === atmStrike);
                const atmCx = atmIdx >= 0 ? leftMargin + (atmIdx + 0.5) * step : -999;
                const collidesWithAtm = !isAtm && Math.abs(cx - atmCx) < 48;

                // Center strides around ATM so spacing is balanced and ATM is always prominent
                const distFromAtm = atmIdx >= 0 ? Math.abs(i - atmIdx) : i;
                const isStrideMatch = distFromAtm % labelStride === 0;

                const shouldShow = isAtm || isHovered || (!collidesWithAtm && isStrideMatch);

                if (!shouldShow) return null;

                return (
                  <g key={`vl-${d.strike}`}>
                    {isAtm ? (
                      <g>
                        <rect x={cx - 24} y="348" width="48" height="19" rx="4" fill="#2563eb" />
                        <text x={cx} y="362" textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="700" fontFamily="var(--font-mono)">
                          {d.strike}
                        </text>
                      </g>
                    ) : (
                      <text x={cx} y="362" textAnchor="middle" fill={isHovered ? 'var(--text-main)' : '#64748b'} fontSize="10.5" fontFamily="var(--font-mono)">
                        {d.strike}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hoveredStrike && (
              <div className="options-floating-tooltip" style={{ top: '16px', right: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', borderBottom: '1px solid #27272a', paddingBottom: '0.35rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#ffffff', fontFamily: 'var(--font-mono)' }}>
                    Strike ${hoveredStrike.strike}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#38bdf8' }}>
                    {hoveredStrike.strike === atmStrike ? 'ATM Strike' : `${(((hoveredStrike.strike - currentPrice) / currentPrice) * 100).toFixed(1)}%`}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>Call Volume:</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                      {(hoveredStrike.call?.volume || 0).toLocaleString()} contracts
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#f97316', fontWeight: 600 }}>Put Volume:</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                      {(hoveredStrike.put?.volume || 0).toLocaleString()} contracts
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px', paddingTop: '3px', borderTop: '1px dashed #27272a' }}>
                    <span style={{ color: '#a1a1aa' }}>Open Interest:</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#ffffff' }}>
                      {formatVolume(hoveredStrike.call?.openInterest || 0)} Call / {formatVolume(hoveredStrike.put?.openInterest || 0)} Put
                    </span>
                  </div>

                  {onAnalyzeOption && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '0.6rem', paddingTop: '0.5rem', borderTop: '1px solid #27272a' }}>
                      {hoveredStrike.put && (
                        <OptionGeminiButton
                          onClick={() => onAnalyzeOption(hoveredStrike.put, 'put', hoveredStrike.strike)}
                          size="sm"
                          label="AI Put"
                          title="Analyze Put with Gemini AI"
                        />
                      )}
                      {hoveredStrike.call && (
                        <OptionGeminiButton
                          onClick={() => onAnalyzeOption(hoveredStrike.call, 'call', hoveredStrike.strike)}
                          size="sm"
                          label="AI Call"
                          title="Analyze Call with Gemini AI"
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. IV SMILE & SKEW */}
      {activeGraph === 'iv_smile' && (
        <div className="stats-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Activity size={18} color="#8b5cf6" />
                Implied Volatility (IV) Smile & Skew Curve
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Depicts market expectation of price fluctuation across strikes. Higher OTM put IV indicates downside crash protection demand.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', fontSize: '0.75rem', fontWeight: 600 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '3px', backgroundColor: '#3b82f6', borderRadius: '2px' }} />
                <span>Call IV Curve</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '12px', height: '3px', backgroundColor: '#8b5cf6', borderRadius: '2px' }} />
                <span>Put IV Curve</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ width: '16px', height: '2px', backgroundColor: '#2563eb', borderTop: '2px dashed #2563eb' }} />
                <span>ATM Spot (${currentPrice?.toFixed(2)})</span>
              </div>
            </div>
          </div>

          {(() => {
            const validCalls = visibleStrikes.filter((d) => d.call?.impliedVolatility && d.call.impliedVolatility > 0.01 && d.call.impliedVolatility < 3.0);
            const validPuts = visibleStrikes.filter((d) => d.put?.impliedVolatility && d.put.impliedVolatility > 0.01 && d.put.impliedVolatility < 3.0);
            const allIVs = [...validCalls.map((d) => d.call.impliedVolatility), ...validPuts.map((d) => d.put.impliedVolatility)];
            const maxIV = Math.max(0.6, ...allIVs);
            const minIV = Math.max(0.05, Math.min(0.2, ...allIVs));

            const minS = visibleStrikes[0]?.strike || 1;
            const maxS = visibleStrikes[visibleStrikes.length - 1]?.strike || 100;

            const getX = (strike) => leftMargin + ((strike - minS) / (maxS - minS || 1)) * (svgWidth - leftMargin - rightMargin);
            const getY = (iv) => 320 - ((iv - minIV) / (maxIV - minIV || 1)) * 260;

            const callPointsStr = validCalls.map((d) => `${getX(d.strike)},${getY(d.call.impliedVolatility)}`).join(' ');
            const putPointsStr = validPuts.map((d) => `${getX(d.strike)},${getY(d.put.impliedVolatility)}`).join(' ');

            return (
              <div className="options-chart-svg-container">
                <svg width="100%" height="380" viewBox={`0 0 ${svgWidth} 380`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
                  {[0, 0.25, 0.5, 0.75, 1.0].map((pct, idx) => {
                    const y = 320 - pct * 260;
                    const ivVal = minIV + pct * (maxIV - minIV);
                    return (
                      <g key={idx}>
                        <line x1={leftMargin - 10} y1={y} x2={svgWidth - rightMargin} y2={y} stroke="#f1f5f9" strokeWidth="1" strokeDasharray="3 3" />
                        <text x={leftMargin - 14} y={y + 4} textAnchor="end" fontSize="10.5" fill="#94a3b8" fontFamily="var(--font-mono)">
                          {(ivVal * 100).toFixed(0)}%
                        </text>
                      </g>
                    );
                  })}

                  {callPointsStr && (
                    <polyline fill="none" stroke="#3b82f6" strokeWidth="2.5" points={callPointsStr} />
                  )}

                  {putPointsStr && (
                    <polyline fill="none" stroke="#8b5cf6" strokeWidth="2.5" points={putPointsStr} />
                  )}

                  {validCalls.map((d) => (
                    <circle key={`call-${d.strike}`} cx={getX(d.strike)} cy={getY(d.call.impliedVolatility)} r="4" fill="#3b82f6">
                      <title>{`Strike: $${d.strike}\nCall IV: ${(d.call.impliedVolatility * 100).toFixed(1)}%`}</title>
                    </circle>
                  ))}

                  {validPuts.map((d) => (
                    <circle key={`put-${d.strike}`} cx={getX(d.strike)} cy={getY(d.put.impliedVolatility)} r="4" fill="#8b5cf6">
                      <title>{`Strike: $${d.strike}\nPut IV: ${(d.put.impliedVolatility * 100).toFixed(1)}%`}</title>
                    </circle>
                  ))}

                  {currentPrice >= minS && currentPrice <= maxS && (
                    <g>
                      <line x1={getX(currentPrice)} y1="30" x2={getX(currentPrice)} y2="320" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="4 3" />
                      <g transform={`translate(${getX(currentPrice)}, 14)`}>
                        <rect x="-35" y="0" width="70" height="20" rx="4" fill="#2563eb" />
                        <text x="0" y="14" textAnchor="middle" fontSize="10" fill="#ffffff" fontWeight="700" fontFamily="var(--font-mono)">
                          ${currentPrice.toFixed(1)}
                        </text>
                      </g>
                    </g>
                  )}
                </svg>
              </div>
            );
          })()}
        </div>
      )}

      {/* 5. STRATEGY PAYOFF SIMULATOR */}
      {activeGraph === 'payoff' && (
        <div className="stats-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Target size={18} color="var(--primary)" />
                Options Strategy Payoff & P&L Simulator
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Simulates expiration profit & loss profile, break-even targets, and maximum risk for {selectedExpiration || 'current expiry'}.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Strategy:</span>
              <GlassDropdown
                options={strategyOptions}
                value={selectedStrategy}
                onChange={setSelectedStrategy}
                minWidth="230px"
              />
            </div>
          </div>

          {/* Quick Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <div style={{ background: 'var(--bg-well)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
              <span className="quick-stat-label">Max Profit</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.1rem', fontWeight: 700, color: 'var(--gain-text)' }}>
                {typeof strategyPayoff.maxProfit === 'number' ? formatCurrency(strategyPayoff.maxProfit) : strategyPayoff.maxProfit}
              </div>
            </div>

            <div style={{ background: 'var(--bg-well)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
              <span className="quick-stat-label">Max Loss</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.1rem', fontWeight: 700, color: 'var(--loss-text)' }}>
                {formatCurrency(strategyPayoff.maxLoss)}
              </div>
            </div>

            <div style={{ background: 'var(--bg-well)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
              <span className="quick-stat-label">Break-Even Price(s)</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {strategyPayoff.breakevens.length ? strategyPayoff.breakevens.map((b) => `$${b}`).join(' & ') : '—'}
              </div>
            </div>

            <div style={{ background: 'var(--bg-well)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
              <span className="quick-stat-label">Net Cost / Premium</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {formatCurrency(strategyPayoff.netCost)}
              </div>
            </div>

            <div style={{ background: strategyPayoff.currentPnl >= 0 ? '#ecfdf5' : '#fef2f2', padding: '0.75rem 1rem', borderRadius: '8px', border: `1px solid ${strategyPayoff.currentPnl >= 0 ? '#a7f3d0' : '#fecaca'}` }}>
              <span className="quick-stat-label">P&L at Target (${customPriceTarget.toFixed(2)})</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.1rem', fontWeight: 700, color: strategyPayoff.currentPnl >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                {strategyPayoff.currentPnl >= 0 ? '+' : ''}{formatCurrency(strategyPayoff.currentPnl)}
              </div>
            </div>
          </div>

          {/* Payoff Curve SVG Canvas */}
          <div className="options-chart-svg-container">
            {(() => {
              const pts = strategyPayoff.points;
              if (!pts.length) return null;

              const pnls = pts.map((p) => p.pnl);
              const maxPnl = Math.max(100, ...pnls);
              const minPnl = Math.min(-100, ...pnls);
              const pnlRange = maxPnl - minPnl || 1;

              const minPrice = strategyPayoff.minP;
              const maxPrice = strategyPayoff.maxP;
              const priceRange = maxPrice - minPrice || 1;

              const getX = (p) => leftMargin + ((p - minPrice) / priceRange) * (svgWidth - leftMargin - rightMargin);
              const getY = (val) => 320 - ((val - minPnl) / pnlRange) * 260;

              const zeroY = getY(0);
              const linePointsStr = pts.map((p) => `${getX(p.price)},${getY(p.pnl)}`).join(' ');

              return (
                <svg width="100%" height="380" viewBox={`0 0 ${svgWidth} 380`} preserveAspectRatio="xMidYMid meet" style={{ display: 'block' }}>
                  {/* Zero P&L Line */}
                  <line x1={leftMargin - 10} y1={zeroY} x2={svgWidth - rightMargin} y2={zeroY} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 3" />
                  <text x={leftMargin - 14} y={zeroY + 4} textAnchor="end" fontSize="10.5" fill="#64748b" fontWeight="600" fontFamily="var(--font-mono)">
                    $0 P&L
                  </text>

                  {/* Top Max Profit Gridline */}
                  <line x1={leftMargin - 10} y1="40" x2={svgWidth - rightMargin} y2="40" stroke="#f1f5f9" strokeWidth="1" />
                  <text x={leftMargin - 14} y="44" textAnchor="end" fontSize="10.5" fill="var(--gain-text)" fontWeight="600" fontFamily="var(--font-mono)">
                    +{formatCurrency(maxPnl)}
                  </text>

                  {/* Bottom Max Loss Gridline */}
                  <line x1={leftMargin - 10} y1="320" x2={svgWidth - rightMargin} y2="320" stroke="#f1f5f9" strokeWidth="1" />
                  <text x={leftMargin - 14} y="324" textAnchor="end" fontSize="10.5" fill="var(--loss-text)" fontWeight="600" fontFamily="var(--font-mono)">
                    {formatCurrency(minPnl)}
                  </text>

                  {/* Payoff Curve Line */}
                  <polyline fill="none" stroke="#2563eb" strokeWidth="3" points={linePointsStr} />

                  {/* Breakevens */}
                  {strategyPayoff.breakevens.map((be, idx) => {
                    if (be < minPrice || be > maxPrice) return null;
                    const x = getX(be);
                    return (
                      <g key={idx}>
                        <line x1={x} y1="30" x2={x} y2="320" stroke="#10b981" strokeWidth="1.5" strokeDasharray="3 3" />
                        <g transform={`translate(${x}, 328)`}>
                          <rect x="-30" y="0" width="60" height="18" fill="#10b981" rx="3" />
                          <text x="0" y="12" textAnchor="middle" fontSize="9" fill="#ffffff" fontWeight="700" fontFamily="var(--font-mono)">
                            BE ${be}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* Current Spot Price Marker */}
                  {(() => {
                    const spotPx = getX(currentPrice);
                    return (
                      <g>
                        <line x1={spotPx} y1="30" x2={spotPx} y2="320" stroke="#3b82f6" strokeWidth="1.5" strokeDasharray="2 2" />
                        <g transform={`translate(${spotPx}, 14)`}>
                          <rect x="-38" y="0" width="76" height="18" fill="#3b82f6" rx="3" />
                          <text x="0" y="12" textAnchor="middle" fontSize="9" fill="#ffffff" fontWeight="700" fontFamily="var(--font-mono)">
                            Current ${currentPrice.toFixed(2)}
                          </text>
                        </g>
                      </g>
                    );
                  })()}

                  {/* Target Point Marker */}
                  {(() => {
                    const targetX = getX(customPriceTarget);
                    const targetY = getY(strategyPayoff.currentPnl);
                    return (
                      <g>
                        <circle cx={targetX} cy={targetY} r="7" fill={strategyPayoff.currentPnl >= 0 ? '#10b981' : '#ef4444'} stroke="#ffffff" strokeWidth="2.5" />
                      </g>
                    );
                  })()}
                </svg>
              );
            })()}
          </div>

          {/* Interactive Sliders */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Interactive Target Price at Expiration:
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)' }}>
                  ${customPriceTarget.toFixed(2)} ({((customPriceTarget - currentPrice) / currentPrice * 100).toFixed(1)}%)
                </span>
              </div>
              <GlassSlider
                min={+(currentPrice * 0.75).toFixed(0)}
                max={+(currentPrice * 1.25).toFixed(0)}
                step={0.5}
                value={customPriceTarget}
                onChange={setCustomPriceTarget}
                format={(v) => `$${Number(v).toFixed(2)}`}
                ariaLabel="Target price at expiration"
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' }}>
                <span>${(currentPrice * 0.75).toFixed(0)} (-25%)</span>
                <span>Spot: ${currentPrice.toFixed(0)}</span>
                <span>${(currentPrice * 1.25).toFixed(0)} (+25%)</span>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Number of Contracts (x100 multiplier):
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {contractQty} {contractQty === 1 ? 'Contract' : 'Contracts'} ({contractQty * 100} shares)
                </span>
              </div>
              <GlassSlider
                min={1}
                max={25}
                step={1}
                value={contractQty}
                onChange={setContractQty}
                format={(v) => `${v}`}
                ariaLabel="Number of contracts"
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-subtle)', fontFamily: 'var(--font-mono)' }}>
                <span>1 contract</span>
                <span>10 contracts</span>
                <span>25 contracts</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
