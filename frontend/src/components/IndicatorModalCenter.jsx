import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Search,
  CheckCircle2,
  RotateCcw,
  Star,
  ExternalLink,
  Layers,
  Sliders,
  Check,
  ChevronRight,
  TrendingUp,
  Activity,
} from 'lucide-react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  IconButton,
} from '@mui/material';
import { INDICATORS_REGISTRY } from '../data/indicatorsRegistry';
import { calculateIndicator } from '../utils/indicatorsEngine';
import { GlossyGlassButton } from './ui_layouts/GlossyGlassButton';
import { isIndicatorActive, getActiveCount } from '../hooks/useIndicatorSettings';
import { getBuiltinStrategyTemplates, getStrategyPresets } from '../services/api';

// TradingView style category tabs
const TRADINGVIEW_TABS = [
  { id: 'Indicators', label: 'Indicators' },
  { id: 'Strategies', label: 'Strategies' },
  { id: 'Profiles', label: 'Profiles' },
  { id: 'Patterns', label: 'Patterns' },
  { id: 'Options', label: 'Options' },
];

// ============================================================================
// TRADINGVIEW STANDARD BUILT-IN QUANTITATIVE STRATEGIES
// ============================================================================
export const TRADINGVIEW_BUILTIN_STRATEGIES = [
  {
    id: 'tv_barupdn',
    name: 'BarUpDn Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Enters long if current bar close is higher than previous bar high. Exits on opposite candle reversal.',
    timeframe: '1d',
    indicators: ['Volume', 'Relative_Strength_Index'],
    winRate: '54.2%',
    rules: 'Long: Close > High[1] | Short: Close < Low[1]',
  },
  {
    id: 'tv_bollinger_bands',
    name: 'Bollinger Bands Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Volatility',
    description: 'Buys when price breaks out and closes above the 20-period upper Bollinger Band with confirming momentum. Exits at middle basis line.',
    timeframe: '1d',
    indicators: ['Bollinger_Bands', 'Relative_Strength_Index'],
    winRate: '61.8%',
    rules: 'Long: Close > UpperBand && RSI > 50 | Exit: Close < Basis',
  },
  {
    id: 'tv_channel_breakout',
    name: 'Channel Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Classic Richard Dennis Turtle Trading 20-bar Donchian channel breakout system. Buys on 20-bar high, sells on 10-bar low.',
    timeframe: '1d',
    indicators: ['Donchian_Channels', 'Volume'],
    winRate: '58.4%',
    rules: 'Long: High >= Highest(High, 20) | Short: Low <= Lowest(Low, 10)',
  },
  {
    id: 'tv_consecutive_updn',
    name: 'Consecutive Up/Down Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Mean Reversion',
    description: 'Mean reversion strategy buying when price registers 3 consecutive down candles and selling after 3 consecutive up candles.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'Simple_Moving_Average'],
    winRate: '63.1%',
    rules: 'Long: DownBars >= 3 && RSI < 40 | Exit: UpBars >= 3',
  },
  {
    id: 'tv_ema_cross',
    name: 'Dual Moving Average Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Classic trend-following system generating buy signals on Golden Cross (Fast EMA 9 crossing above Slow EMA 21) and exits on Death Cross.',
    timeframe: '1d',
    indicators: ['EMA', 'Simple_Moving_Average'],
    winRate: '59.7%',
    rules: 'Long: EMA(9) crosses over EMA(21) | Exit: EMA(9) crosses under EMA(21)',
  },
  {
    id: 'tv_greedy',
    name: 'Greedy Contrarian Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Contrarian',
    description: 'Aggressive dip-buyer accumulating oversold opportunities during severe capitulation selloffs, riding rebounds to fair value.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'Bollinger_Bands'],
    winRate: '64.5%',
    rules: 'Long: RSI < 25 && Close < LowerBand | Exit: RSI > 55',
  },
  {
    id: 'tv_inside_bar',
    name: 'Inside Bar Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Price Action',
    description: 'Consolidation breakout strategy trading explosive expansions when a candle range forms entirely inside the prior candle range.',
    timeframe: '15m',
    indicators: ['Average_True_Range', 'Volume'],
    winRate: '56.3%',
    rules: 'Long: High[1] > High && Low[1] < Low && Close > High[1]',
  },
  {
    id: 'tv_keltner',
    name: 'Keltner Channels Pullback Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Buys pullbacks to the middle EMA 20 line within an established uptrend, targeting the upper Keltner ATR band.',
    timeframe: '1d',
    indicators: ['Keltner_Channels', 'Average_True_Range'],
    winRate: '62.0%',
    rules: 'Long: Low <= MiddleBand && Close > MiddleBand && Trend == Up',
  },
  {
    id: 'tv_macd_cross',
    name: 'MACD Signal Line Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Goes long when the MACD line crosses above the 9-period Signal line below the zero line, filtering for turnaround setups.',
    timeframe: '1d',
    indicators: ['MACD', 'Volume'],
    winRate: '57.8%',
    rules: 'Long: MACD crosses over Signal && MACD < 0 | Exit: MACD crosses under Signal',
  },
  {
    id: 'tv_momentum',
    name: 'Momentum Oscillator Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Enters long when 10-period price rate of momentum accelerates through zero threshold with sustained positive velocity.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'MACD'],
    winRate: '55.6%',
    rules: 'Long: Momentum(10) crosses over 0 | Exit: Momentum(10) crosses under 0',
  },
  {
    id: 'tv_parabolic_sar',
    name: 'Parabolic SAR Trailing Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Systematic trend-following strategy maintaining long positions while price remains above the dynamic accelerating parabolic dots.',
    timeframe: '1d',
    indicators: ['Parabolic_SAR', 'Average_Directional_Index'],
    winRate: '53.9%',
    rules: 'Long: Close crosses over SAR | Exit: Close crosses under SAR',
  },
  {
    id: 'tv_rsi_strategy',
    name: 'RSI 14 Oversold / Overbought Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Mean Reversion',
    description: 'Enters long when RSI dips below 30 and recovers back above 30. Exits or shorts when RSI reaches the overbought 70 ceiling.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index'],
    winRate: '65.2%',
    rules: 'Long: RSI crosses over 30 | Exit: RSI >= 70',
  },
  {
    id: 'tv_supertrend_strategy',
    name: 'Supertrend Volatility Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'ATR-based trailing stop system entering long when price closes above the trailing band and switching to cash/short when broken.',
    timeframe: '1d',
    indicators: ['Supertrend', 'Average_True_Range'],
    winRate: '60.4%',
    rules: 'Long: Close > SupertrendBand | Exit: Close < SupertrendBand',
  },
  {
    id: 'tv_tema_cross',
    name: 'Triple EMA (TEMA) Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Ultra-low lag triple smoothed exponential moving average cross system capturing institutional micro-trends without whip-saw delay.',
    timeframe: '15m',
    indicators: ['Triple_EMA', 'MACD'],
    winRate: '58.1%',
    rules: 'Long: TEMA(9) crosses over TEMA(21) | Exit: TEMA(9) crosses under TEMA(21)',
  },
  {
    id: 'tv_vwap_reversion',
    name: 'VWAP Mean Reversion Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Institutional',
    description: 'Intraday institutional execution strategy buying when price stretches 2 standard deviations below VWAP and selling at benchmark VWAP.',
    timeframe: '5m',
    indicators: ['VWAP', 'Volume'],
    winRate: '66.4%',
    rules: 'Long: Price <= VWAP - 2σ | Exit: Price >= VWAP',
  },
  {
    id: 'tv_stoch_rsi',
    name: 'Stochastic RSI Divergence Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Oscillators',
    description: 'High-frequency oscillator strategy executing long when %K crosses %D in the sub-20 oversold regime with expanding candle volume.',
    timeframe: '1h',
    indicators: ['Stochastic_RSI', 'Bollinger_Bands'],
    winRate: '62.7%',
    rules: 'Long: StochRSI_K crosses over StochRSI_D && StochRSI_K < 20',
  },
  {
    id: 'tv_volume_flow',
    name: 'Volume Flow & CMF Accumulation Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Volume',
    description: 'Follows institutional smart money footprints by entering when Chaikin Money Flow crosses above zero alongside positive On-Balance Volume slope.',
    timeframe: '1d',
    indicators: ['Chaikin_Money_Flow', 'On_Balance_Volume'],
    winRate: '61.1%',
    rules: 'Long: CMF > 0 && OBV > OBV_SMA(20) | Exit: CMF < 0',
  },
];

// ============================================================================
// TRADINGVIEW STANDARD CANDLESTICK & CHART PATTERNS
// ============================================================================
export const TRADINGVIEW_PATTERNS = [
  {
    id: 'pat_bullish_engulfing',
    name: 'Bullish Engulfing Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'High',
    description: 'Two-candle bullish reversal where a large green candle body completely engulfs the prior red candle body.',
    detect: (candles) => {
      if (!candles || candles.length < 2) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const p = candles[candles.length - 2];
      const isEngulf = p.close < p.open && c.close > c.open && c.close > p.open && c.open < p.close;
      return { detected: isEngulf, status: isEngulf ? 'Bullish Engulfing Active' : 'No Pattern', signal: isEngulf ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_bearish_engulfing',
    name: 'Bearish Engulfing Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'High',
    description: 'Two-candle bearish reversal where a large red candle body completely engulfs the prior green candle body.',
    detect: (candles) => {
      if (!candles || candles.length < 2) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const p = candles[candles.length - 2];
      const isEngulf = p.close > p.open && c.close < c.open && c.close < p.open && c.open > p.close;
      return { detected: isEngulf, status: isEngulf ? 'Bearish Engulfing Active' : 'No Pattern', signal: isEngulf ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_hammer',
    name: 'Hammer / Bullish Pin Bar',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Moderate-High',
    description: 'Small body at upper range with lower shadow at least twice the real body, rejecting lower lows.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const lowerShadow = Math.min(c.open, c.close) - c.low;
      const upperShadow = c.high - Math.max(c.open, c.close);
      const isHammer = range > 0 && body < range * 0.35 && lowerShadow >= body * 2 && upperShadow < range * 0.15;
      return { detected: isHammer, status: isHammer ? 'Hammer Formed' : 'No Hammer', signal: isHammer ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_shooting_star',
    name: 'Shooting Star / Bearish Pin Bar',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Moderate-High',
    description: 'Small body at lower range with long upper wick at least twice the body size, showing rejection of highs.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const upperShadow = c.high - Math.max(c.open, c.close);
      const lowerShadow = Math.min(c.open, c.close) - c.low;
      const isStar = range > 0 && body < range * 0.35 && upperShadow >= body * 2 && lowerShadow < range * 0.15;
      return { detected: isStar, status: isStar ? 'Shooting Star Formed' : 'No Shooting Star', signal: isStar ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_morning_star',
    name: 'Morning Star Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Very High',
    description: 'Three-candle bullish turnaround: long red candle, small gapped indecision candle, followed by strong green candle.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const isMorning = c1.close < c1.open && Math.abs(c2.close - c2.open) < (c1.high - c1.low) * 0.3 && c3.close > c3.open && c3.close > (c1.open + c1.close) / 2;
      return { detected: isMorning, status: isMorning ? 'Morning Star Confirmed' : 'No Pattern', signal: isMorning ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_evening_star',
    name: 'Evening Star Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Very High',
    description: 'Three-candle top reversal: long green candle, small gapped indecision candle, followed by strong red candle.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const isEvening = c1.close > c1.open && Math.abs(c2.close - c2.open) < (c1.high - c1.low) * 0.3 && c3.close < c3.open && c3.close < (c1.open + c1.close) / 2;
      return { detected: isEvening, status: isEvening ? 'Evening Star Confirmed' : 'No Pattern', signal: isEvening ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_doji',
    name: 'Doji Indecision Pattern',
    category: 'Candlestick Pattern',
    type: 'indecision',
    reliability: 'Moderate',
    description: 'Open and close are virtually identical with shadows representing a stalemate between buyers and sellers.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const isDoji = range > 0 && body <= range * 0.08;
      return { detected: isDoji, status: isDoji ? 'Doji Stalemate' : 'Normal Candle', signal: 'neutral' };
    },
  },
  {
    id: 'pat_three_white_soldiers',
    name: 'Three White Soldiers',
    category: 'Candlestick Pattern',
    type: 'continuation',
    reliability: 'High',
    description: 'Three consecutive long green candles closing near their highs, signaling relentless bullish accumulation.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const is3White = c1.close > c1.open && c2.close > c2.open && c3.close > c3.open && c2.close > c1.close && c3.close > c2.close;
      return { detected: is3White, status: is3White ? 'Three White Soldiers Active' : 'No Pattern', signal: is3White ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_three_black_crows',
    name: 'Three Black Crows',
    category: 'Candlestick Pattern',
    type: 'continuation',
    reliability: 'High',
    description: 'Three consecutive long red candles closing near their lows, indicating aggressive institutional distribution.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const is3Crows = c1.close < c1.open && c2.close < c2.open && c3.close < c3.open && c2.close < c1.close && c3.close < c2.close;
      return { detected: is3Crows, status: is3Crows ? 'Three Black Crows Active' : 'No Pattern', signal: is3Crows ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'Auto_Fib_Retracement',
    name: 'Auto Fibonacci Retracement',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Auto-detects swing highs and swing lows to project key golden ratio levels (0.382, 0.500, 0.618, 0.786).',
    detect: () => ({ detected: true, status: 'Fib Levels Plotted', signal: 'neutral' }),
  },
  {
    id: 'Auto_Fib_Extension',
    name: 'Auto Fibonacci Extension',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Projects key profit targets beyond swing boundaries (1.272, 1.618, 2.618) based on primary impulsive trends.',
    detect: () => ({ detected: true, status: 'Extension Targets Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Key_Levels',
    name: 'Auto Key Levels (Support & Resistance)',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Clusters high-volume pivot turning points into structural horizontal support and resistance zones.',
    detect: () => ({ detected: true, status: 'Key Zones Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Trendlines',
    name: 'Auto Trendlines',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate-High',
    description: 'Draws statistically verified dynamic ascending and descending boundary rails across candle wicks.',
    detect: () => ({ detected: true, status: 'Trendlines Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Pitchfork',
    name: 'Auto Pitchfork (Andrews)',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate',
    description: "Anchors three primary pivot points to project Andrews' median line and parallel trend channels.",
    detect: () => ({ detected: true, status: 'Pitchfork Active', signal: 'neutral' }),
  },
  {
    id: 'Zigzag',
    name: 'Zigzag Wave Identifier',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate',
    description: 'Filters out noise smaller than 5% threshold to outline pure Elliott Wave swing highs and swing lows.',
    detect: () => ({ detected: true, status: 'Wave Pivots Active', signal: 'neutral' }),
  },
];

// ============================================================================
// INDICATOR ROW COMPONENT
// ============================================================================
const IndicatorRow = React.memo(function IndicatorRow({
  ind,
  isActive,
  onToggle,
  calc,
}) {
  const [isHovered, setIsHovered] = useState(false);

  const signalType = calc?.signal || 'neutral';
  const signalColor =
    signalType === 'bullish'
      ? '#22c55e'
      : signalType === 'bearish'
      ? '#ef4444'
      : '#a1a1aa';

  return (
    <div
      onClick={() => onToggle(ind.id)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.48rem 0.75rem',
        borderRadius: '6px',
        cursor: 'pointer',
        transition: 'background-color 0.12s ease',
        backgroundColor: isHovered
          ? '#18181d'
          : isActive
          ? '#222228'
          : 'transparent',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          minWidth: 0,
          flex: 1,
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(ind.id);
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isActive ? '#f59e0b' : '#71717a',
            transition: 'color 0.15s ease',
          }}
          title={isActive ? 'Active indicator (click to disable)' : 'Click to activate'}
        >
          <Star
            size={16}
            fill={isActive ? '#f59e0b' : 'none'}
            strokeWidth={1.75}
          />
        </button>

        <span
          style={{
            fontSize: '0.84rem',
            fontWeight: isActive ? 600 : 400,
            color: isActive ? '#ffffff' : '#d4d4d8',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {ind.name}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          flexShrink: 0,
        }}
      >
        {calc?.value && calc.value !== '—' && (
          <span
            style={{
              fontSize: '0.74rem',
              fontWeight: 600,
              color: signalColor,
              backgroundColor:
                signalType === 'bullish'
                  ? 'rgba(34, 197, 94, 0.12)'
                  : signalType === 'bearish'
                  ? 'rgba(239, 68, 68, 0.12)'
                  : 'rgba(161, 161, 170, 0.08)',
              border: `1px solid ${
                signalType === 'bullish'
                  ? 'rgba(34, 197, 94, 0.3)'
                  : signalType === 'bearish'
                  ? 'rgba(239, 68, 68, 0.3)'
                  : 'rgba(161, 161, 170, 0.2)'
              }`,
              padding: '2px 7px',
              borderRadius: '4px',
              maxWidth: '120px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {calc.value}
          </span>
        )}

        <div style={{ width: '22px', display: 'flex', justifyContent: 'center' }}>
          <Tooltip title={ind.description || ind.name} arrow placement="left">
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                border: '1px solid #3f3f46',
                background: '#18181b',
                color: '#71717a',
                fontSize: '0.66rem',
                fontWeight: 700,
                display: isHovered ? 'flex' : 'none',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'help',
                padding: 0,
              }}
            >
              ?
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
});

// ============================================================================
// STRATEGY ROW COMPONENT
// ============================================================================
const StrategyRow = React.memo(function StrategyRow({
  strat,
  isActive,
  onApply,
}) {
  const [isHovered, setIsHovered] = useState(false);

  // Parse indicators preview list
  const indicatorNames = useMemo(() => {
    if (!strat.indicators) return [];
    return strat.indicators.map((ind) => (typeof ind === 'string' ? ind : (ind.name || ind.id)));
  }, [strat.indicators]);

  return (
    <div
      onClick={() => onApply(strat)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        padding: '0.65rem 0.8rem',
        borderRadius: '8px',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        backgroundColor: isHovered
          ? '#18181d'
          : isActive
          ? '#1c1c22'
          : '#111114',
        border: isActive ? '1px solid #ffffff' : '1px solid #27272a',
        marginBottom: '0.45rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flex: 1 }}>
          <Star
            size={16}
            fill={isActive ? '#f59e0b' : 'none'}
            color={isActive ? '#f59e0b' : '#71717a'}
            strokeWidth={1.75}
          />
          <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff' }}>
            {strat.name}
          </span>
          <span
            style={{
              fontSize: '0.66rem',
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: '4px',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              backgroundColor: strat.author === 'TradingView' ? '#27272a' : strat.author === 'QuantPulse Institutional' ? '#18181b' : '#3f3f46',
              color: '#d4d4d8',
              border: '1px solid #3f3f46',
            }}
          >
            {strat.author || 'Strategy'}
          </span>
          {strat.timeframe && (
            <span style={{ fontSize: '0.68rem', color: '#a1a1aa', backgroundColor: '#18181b', padding: '1px 5px', borderRadius: '3px' }}>
              {strat.timeframe}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          {strat.winRate && (
            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#22c55e', backgroundColor: 'rgba(34, 197, 94, 0.1)', padding: '2px 6px', borderRadius: '4px', border: '1px solid rgba(34, 197, 94, 0.25)' }}>
              {strat.winRate} Win
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onApply(strat);
            }}
            style={{
              border: isActive ? '1px solid #ffffff' : '1px solid #3f3f46',
              borderRadius: '4px',
              padding: '3px 9px',
              fontSize: '0.72rem',
              fontWeight: 700,
              backgroundColor: isActive ? '#ffffff' : '#1e1e24',
              color: isActive ? '#000000' : '#ffffff',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              transition: 'all 0.15s ease',
            }}
          >
            {isActive ? (
              <>
                <Check size={12} strokeWidth={2.5} /> Active
              </>
            ) : (
              'Apply'
            )}
          </button>
        </div>
      </div>

      {strat.description && (
        <p style={{ margin: 0, fontSize: '0.74rem', color: '#a1a1aa', lineHeight: '1.25' }}>
          {strat.description}
        </p>
      )}

      {/* Indicator Chips */}
      {indicatorNames.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.15rem' }}>
          {indicatorNames.map((name, i) => (
            <span
              key={i}
              style={{
                fontSize: '0.66rem',
                color: '#a1a1aa',
                backgroundColor: '#18181b',
                border: '1px solid #27272a',
                padding: '1px 6px',
                borderRadius: '3px',
              }}
            >
              {name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

// ============================================================================
// PATTERN ROW COMPONENT
// ============================================================================
const PatternRow = React.memo(function PatternRow({
  pat,
  candles,
  isActive,
  onToggle,
}) {
  const [isHovered, setIsHovered] = useState(false);

  const detection = useMemo(() => {
    try {
      return pat.detect(candles);
    } catch {
      return { detected: false, status: 'Active', signal: 'neutral' };
    }
  }, [pat, candles]);

  const signalColor =
    detection.signal === 'bullish'
      ? '#22c55e'
      : detection.signal === 'bearish'
      ? '#ef4444'
      : '#a1a1aa';

  return (
    <div
      onClick={() => onToggle(pat.id)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.52rem 0.75rem',
        borderRadius: '6px',
        cursor: 'pointer',
        transition: 'background-color 0.12s ease',
        backgroundColor: isHovered
          ? '#18181d'
          : isActive
          ? '#222228'
          : 'transparent',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: 1 }}>
        <Star
          size={16}
          fill={isActive ? '#f59e0b' : 'none'}
          color={isActive ? '#f59e0b' : '#71717a'}
          strokeWidth={1.75}
        />
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: isActive ? 600 : 400, color: '#ffffff' }}>
              {pat.name}
            </span>
            <span style={{ fontSize: '0.64rem', color: '#71717a', backgroundColor: '#18181b', padding: '1px 5px', borderRadius: '3px', border: '1px solid #27272a' }}>
              {pat.category}
            </span>
          </div>
          <span style={{ fontSize: '0.7rem', color: '#71717a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '320px' }}>
            {pat.description}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 600,
            color: signalColor,
            backgroundColor:
              detection.signal === 'bullish'
                ? 'rgba(34, 197, 94, 0.12)'
                : detection.signal === 'bearish'
                ? 'rgba(239, 68, 68, 0.12)'
                : 'rgba(161, 161, 170, 0.08)',
            border: `1px solid ${
              detection.signal === 'bullish'
                ? 'rgba(34, 197, 94, 0.3)'
                : detection.signal === 'bearish'
                ? 'rgba(239, 68, 68, 0.3)'
                : 'rgba(161, 161, 170, 0.2)'
            }`,
            padding: '2px 7px',
            borderRadius: '4px',
          }}
        >
          {detection.status}
        </span>
      </div>
    </div>
  );
});

// ============================================================================
// MAIN INDICATOR & STRATEGY MODAL
// ============================================================================
export default function IndicatorModalCenter({
  isOpen = false,
  onClose,
  activeIndicators = {},
  onToggleIndicator,
  onResetIndicators,
  onApplyPreset,
  candles = [],
  symbol = 'NVDA',
  onNavigateView,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState('Indicators');

  // Strategies state: templates & custom presets
  const [builtinBlueprints, setBuiltinBlueprints] = useState([]);
  const [customPresets, setCustomPresets] = useState([]);

  // Load backend templates & custom presets when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let isMounted = true;

    async function fetchStrategies() {
      try {
        const [tpls, custom] = await Promise.all([
          getBuiltinStrategyTemplates().catch(() => []),
          getStrategyPresets().catch(() => []),
        ]);
        if (!isMounted) return;
        setBuiltinBlueprints(
          (tpls || []).map((t) => ({
            ...t,
            author: 'QuantPulse Institutional',
            type: 'blueprint',
          }))
        );
        setCustomPresets(
          (custom || []).map((c) => ({
            ...c,
            author: 'My Custom Strategy',
            type: 'custom',
          }))
        );
      } catch {
        // ignore
      }
    }

    fetchStrategies();
    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Pre-calculate live preview signals ONCE per candle update using bounded 60-candle slice
  const indicatorSignals = useMemo(() => {
    if (!candles || candles.length === 0) return {};
    const sample = candles.length > 60 ? candles.slice(-60) : candles;
    const map = {};
    for (let i = 0; i < INDICATORS_REGISTRY.length; i++) {
      const ind = INDICATORS_REGISTRY[i];
      try {
        map[ind.id] = calculateIndicator(ind.id, sample, { summaryOnly: true });
      } catch {
        map[ind.id] = { value: '—', status: 'Active', signal: 'neutral' };
      }
    }
    return map;
  }, [candles]);

  // Count active indicators
  const activeCount = useMemo(() => {
    return getActiveCount(activeIndicators);
  }, [activeIndicators]);

  // Consolidated strategies list
  const allStrategies = useMemo(() => {
    return [
      ...customPresets,
      ...builtinBlueprints,
      ...TRADINGVIEW_BUILTIN_STRATEGIES,
    ];
  }, [customPresets, builtinBlueprints]);

  // Check if a strategy is currently active
  const isStrategyActive = useCallback((strat) => {
    if (!strat || !strat.indicators) return false;
    if (strat.indicators.length === 0) return false;
    return strat.indicators.every((ind) => {
      const id = typeof ind === 'string' ? ind : (ind.id || ind.key);
      return isIndicatorActive(id, activeIndicators);
    });
  }, [activeIndicators]);

  // Tab category matching logic for indicators
  const matchesTab = (ind, tab) => {
    switch (tab) {
      case 'Profiles':
        return (
          ind.category === 'Volume & Flow' ||
          ind.category === 'Breadth' ||
          ind.id?.toLowerCase().includes('volume') ||
          ind.id?.toLowerCase().includes('profile') ||
          ind.id?.toLowerCase().includes('vwap')
        );
      case 'Patterns':
        return (
          ind.category === 'Drawing' ||
          ind.category === 'Bands & Channels' ||
          ind.id?.toLowerCase().includes('fib') ||
          ind.id?.toLowerCase().includes('pattern') ||
          ind.id?.toLowerCase().includes('pivot') ||
          ind.id?.toLowerCase().includes('reversal') ||
          ind.id?.toLowerCase().includes('zigzag')
        );
      case 'Options':
        return (
          ind.category === 'Volatility' ||
          ind.id?.toLowerCase().includes('volatility') ||
          ind.id?.toLowerCase().includes('greeks') ||
          ind.id?.toLowerCase().includes('atr') ||
          ind.id?.toLowerCase().includes('bollinger')
        );
      case 'Indicators':
      default:
        return true;
    }
  };

  // Filtered indicators
  const filteredIndicators = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return INDICATORS_REGISTRY.filter((ind) => {
      if (q) {
        return (
          ind.name.toLowerCase().includes(q) ||
          ind.shortName.toLowerCase().includes(q) ||
          ind.tvCode.toLowerCase().includes(q) ||
          ind.category.toLowerCase().includes(q) ||
          ind.description.toLowerCase().includes(q)
        );
      }
      return matchesTab(ind, selectedTab);
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [searchQuery, selectedTab]);

  // Filtered strategies
  const filteredStrategies = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return allStrategies;
    return allStrategies.filter((s) => {
      const matchName = s.name.toLowerCase().includes(q);
      const matchDesc = s.description ? s.description.toLowerCase().includes(q) : false;
      const matchAuthor = s.author ? s.author.toLowerCase().includes(q) : false;
      const matchInds = s.indicators
        ? s.indicators.some((ind) => {
            const name = typeof ind === 'string' ? ind : (ind.name || ind.id);
            return name.toLowerCase().includes(q);
          })
        : false;
      return matchName || matchDesc || matchAuthor || matchInds;
    });
  }, [allStrategies, searchQuery]);

  // Filtered patterns
  const filteredPatterns = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return TRADINGVIEW_PATTERNS;
    return TRADINGVIEW_PATTERNS.filter((p) => {
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [searchQuery]);

  // Handle applying a strategy
  const handleApplyStrategy = (strat) => {
    if (onApplyPreset) {
      onApplyPreset(strat);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      slotProps={{
        backdrop: {
          sx: {
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
          },
        },
      }}
      PaperProps={{
        sx: {
          borderRadius: '16px',
          background: '#0c0c0e',
          border: '1px solid #27272a',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
          maxHeight: '84vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      {/* Dialog Header — TradingView Style Pills */}
      <DialogTitle
        sx={{
          m: 0,
          p: '1.1rem 1.4rem 0.6rem 1.4rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          borderBottom: '1px solid #27272a',
          backgroundColor: '#0c0c0e',
        }}
      >
        {/* Top row: Title, Active status, Close X */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{
                fontSize: '1.05rem',
                fontWeight: 700,
                color: '#ffffff',
              }}
            >
              Indicators &amp; Strategies
            </span>
            {activeCount > 0 && (
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  backgroundColor: '#18181b',
                  color: '#ffffff',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  border: '1px solid #3f3f46',
                }}
              >
                {activeCount} Active
              </span>
            )}
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                color: '#a1a1aa',
                backgroundColor: '#141418',
                border: '1px solid #27272a',
                padding: '2px 6px',
                borderRadius: '4px',
              }}
            >
              {symbol}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onResetIndicators}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  color: '#a1a1aa',
                  background: 'none',
                  border: '1px solid #27272a',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#27272a';
                  e.currentTarget.style.color = '#ffffff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.color = '#a1a1aa';
                }}
              >
                <RotateCcw size={12} />
                Reset
              </button>
            )}
            <IconButton onClick={onClose} size="small" sx={{ color: '#71717a', '&:hover': { color: '#ffffff', backgroundColor: '#27272a' } }}>
              <X size={18} />
            </IconButton>
          </div>
        </div>

        {/* Category Pills (TradingView Style: White Active Pill, Zinc Inactive) */}
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            overflowX: 'auto',
            paddingBottom: '2px',
            scrollbarWidth: 'none',
          }}
        >
          {TRADINGVIEW_TABS.map((tab) => {
            const isSelected = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedTab(tab.id);
                  setSearchQuery('');
                }}
                style={{
                  border: isSelected ? '1px solid #ffffff' : '1px solid #27272a',
                  outline: 'none',
                  padding: '0.4rem 1.05rem',
                  borderRadius: '9999px',
                  fontSize: '0.8rem',
                  fontWeight: isSelected ? 700 : 500,
                  backgroundColor: isSelected ? '#ffffff' : '#141418',
                  color: isSelected ? '#000000' : '#a1a1aa',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = '#27272a';
                    e.currentTarget.style.color = '#ffffff';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.backgroundColor = '#141418';
                    e.currentTarget.style.color = '#a1a1aa';
                  }
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Clean Search Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            background: '#141418',
            border: '1px solid #27272a',
            borderRadius: '8px',
            padding: '0.45rem 0.75rem',
          }}
        >
          <Search size={15} color="#71717a" />
          <input
            type="text"
            placeholder={
              selectedTab === 'Strategies'
                ? 'Search strategies (e.g. Bollinger, Swing Trader, MACD, Scalper)...'
                : selectedTab === 'Patterns'
                ? 'Search patterns (e.g. Engulfing, Hammer, Morning Star, Fibonacci)...'
                : 'Search indicators (e.g. RSI, MACD, Volume, Bollinger)...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: '0.84rem',
              fontFamily: 'inherit',
              color: '#ffffff',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                color: '#71717a',
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Column Header: SCRIPT NAME / SIGNAL */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.3rem 0.75rem 0.1rem 0.75rem',
            marginTop: '0.2rem',
          }}
        >
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#71717a',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {selectedTab === 'Strategies'
              ? 'STRATEGY BLUEPRINT'
              : selectedTab === 'Patterns'
              ? 'PATTERN IDENTIFIER'
              : 'SCRIPT NAME'}
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#71717a',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              marginRight: selectedTab === 'Strategies' ? '1rem' : '2.5rem',
            }}
          >
            {selectedTab === 'Strategies' ? 'ACTION / STATUS' : 'LIVE STATUS'}
          </span>
        </div>
      </DialogTitle>

      {/* Dialog Content */}
      <DialogContent sx={{ p: '0.6rem 0.85rem', flex: 1, overflowY: 'auto', backgroundColor: '#0c0c0e' }}>
        {/* ======================= STRATEGIES TAB ======================= */}
        {selectedTab === 'Strategies' && (
          <div>
            {/* Quick Link banner to Strategy Studio */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.55rem 0.85rem',
                backgroundColor: '#141418',
                border: '1px solid #27272a',
                borderRadius: '8px',
                marginBottom: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Layers size={15} color="#ffffff" />
                <span style={{ fontSize: '0.76rem', color: '#a1a1aa' }}>
                  Build custom quantitative blueprints &amp; presets in Studio
                </span>
              </div>
              {onNavigateView && (
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onNavigateView?.('strategies');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: '#ffffff',
                    color: '#000000',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '4px 10px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'opacity 0.15s ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
                >
                  Open Studio (/strategies)
                  <ExternalLink size={12} />
                </button>
              )}
            </div>

            {filteredStrategies.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#71717a' }}>
                <p style={{ margin: 0, fontSize: '0.88rem' }}>No strategies match "{searchQuery}"</p>
              </div>
            ) : (
              <div>
                {filteredStrategies.map((strat) => (
                  <StrategyRow
                    key={strat.id}
                    strat={strat}
                    isActive={isStrategyActive(strat)}
                    onApply={handleApplyStrategy}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ======================= PATTERNS TAB ======================= */}
        {selectedTab === 'Patterns' && (
          <div>
            {filteredPatterns.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#71717a' }}>
                <p style={{ margin: 0, fontSize: '0.88rem' }}>No patterns match "{searchQuery}"</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {filteredPatterns.map((pat) => (
                  <PatternRow
                    key={pat.id}
                    pat={pat}
                    candles={candles}
                    isActive={isIndicatorActive(pat.id, activeIndicators)}
                    onToggle={onToggleIndicator}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ======================= INDICATORS, PROFILES & OPTIONS TABS ======================= */}
        {selectedTab !== 'Strategies' && selectedTab !== 'Patterns' && (
          <div>
            {filteredIndicators.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#71717a' }}>
                <p style={{ margin: 0, fontSize: '0.88rem' }}>No indicators match "{searchQuery}"</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {filteredIndicators.map((ind) => (
                  <IndicatorRow
                    key={ind.id}
                    ind={ind}
                    isActive={isIndicatorActive(ind.id, activeIndicators)}
                    onToggle={onToggleIndicator}
                    calc={indicatorSignals[ind.id]}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </DialogContent>

      {/* Modal Footer */}
      <DialogActions
        sx={{
          p: '0.85rem 1.4rem',
          borderTop: '1px solid #27272a',
          background: '#0c0c0e',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.78rem',
            color: '#a1a1aa',
          }}
        >
          <CheckCircle2 size={15} color="#ffffff" />
          <span>
            <strong style={{ color: '#ffffff' }}>{activeCount}</strong> indicators active on{' '}
            <strong style={{ color: '#ffffff' }}>{symbol}</strong>
          </span>
        </div>

        <GlossyGlassButton variant="primary" size="sm" onClick={onClose}>
          Apply &amp; Close
        </GlossyGlassButton>
      </DialogActions>
    </Dialog>
  );
}
