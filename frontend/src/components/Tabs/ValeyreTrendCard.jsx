import React, { useState, useMemo } from 'react';
import {
  Compass,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Activity,
  Sparkles,
  Sliders,
  AlertTriangle,
  Info,
  CheckCircle2,
  Cpu
} from 'lucide-react';
import {
  calcValeyreOptimalTrend,
  VALEYRE_PRESETS,
  calcGrebenkovTheoreticalSharpe
} from '../../indicators/modules/quant/valeyreOptimalTrend';

export default function ValeyreTrendCard({ candles = [], traditionalSignals = {}, symbol = 'STOCK' }) {
  const [selectedPresetKey, setSelectedPresetKey] = useState('OPTIMAL');
  const [useNonLinear, setUseNonLinear] = useState(false);

  const activePreset = VALEYRE_PRESETS[selectedPresetKey] || VALEYRE_PRESETS.OPTIMAL;

  // Calculate Valeyre trend on active candles
  const trendResult = useMemo(() => {
    if (!candles || candles.length < 5) return null;
    return calcValeyreOptimalTrend(candles, {
      period: activePreset.period,
      smoothPeriod: 20,
      nonLinear: useNonLinear,
    });
  }, [candles, activePreset.period, useNonLinear]);

  const latest = trendResult?.latest;
  const phi = latest?.phi ?? 0;
  const weightPercent = latest?.weightPercent ?? 0;
  const halfLife = activePreset.halfLife;
  const theoSharpe = latest?.theoreticalSharpe ?? calcGrebenkovTheoreticalSharpe(activePreset.period);

  // Meter position clamped between -3 and +3
  const meterPercent = useMemo(() => {
    const clamped = Math.max(-3, Math.min(3, phi));
    return ((clamped + 3) / 6) * 100;
  }, [phi]);

  // Anti-cherry-picking divergence diagnostic
  const auditAnalysis = useMemo(() => {
    const rsiStatus = (traditionalSignals.rsi_status || '').toLowerCase();
    const maStatus = (traditionalSignals.ma_status || '').toLowerCase();
    const macdStatus = (traditionalSignals.macd_status || '').toLowerCase();

    const isTradBullish = maStatus.includes('bull') || macdStatus.includes('bull');
    const isTradBearish = maStatus.includes('bear') || macdStatus.includes('bear');
    const isValeyreBullish = phi > 0.3;
    const isValeyreBearish = phi < -0.3;

    if ((isTradBullish && isValeyreBearish) || (isTradBearish && isValeyreBullish)) {
      return {
        type: 'divergence',
        badge: 'High Overfitting Risk Detected',
        badgeColor: '#ef4444',
        message: 'Traditional indicators contradict the single-scale Ornstein-Uhlenbeck drift. Signals are likely cherry-picked noise.',
      };
    }

    if (Math.abs(phi) <= 0.3) {
      return {
        type: 'chop',
        badge: 'Noise & Chop Regime (|ϕ| ≤ 0.3σ)',
        badgeColor: '#f59e0b',
        message: 'Drift is statistically insignificant. Classical indicators often generate high-turnover false whipsaws in this zone.',
      };
    }

    return {
      type: 'aligned',
      badge: 'Validated Mathematical Drift',
      badgeColor: '#10b981',
      message: 'Persistent drift confirmed at optimal timescale. Continuous linear sizing provides steady, low-churn exposure.',
    };
  }, [phi, traditionalSignals]);

  const isBull = phi > 0;
  const isStrong = Math.abs(phi) >= 1.0;

  return (
    <div
      style={{
        borderRadius: '20px',
        padding: '1.5rem',
        background: '#0c0c0e',
        border: '1px solid #27272a',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.5)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Top Ambient Glow Arc */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: '10%',
          right: '10%',
          height: '2px',
          background: isBull
            ? 'linear-gradient(90deg, transparent, rgba(34, 197, 94, 0.8), transparent)'
            : 'linear-gradient(90deg, transparent, rgba(239, 68, 68, 0.8), transparent)',
        }}
      />

      {/* Card Header & Badges */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: isBull
                ? 'rgba(34, 197, 94, 0.15)'
                : 'rgba(239, 68, 68, 0.15)',
              border: `1px solid ${isBull ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isBull ? '#22c55e' : '#ef4444',
            }}
          >
            {isBull ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#ffffff' }}>
                Valeyre-Grebenkov Optimal Trend Engine
              </h4>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: '#18181b',
                  color: '#ffffff',
                  border: '1px solid #3f3f46',
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                }}
              >
                Single-Scale AR(1) Drift
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#a1a1aa', marginTop: '2px' }}>
              Anti-Cherry-Picking Model • Valeyre (2026) & Grebenkov (2014) • {symbol}
            </div>
          </div>
        </div>

        {/* Theoretical Sharpe Benchmark Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div
            style={{
              padding: '4px 10px',
              borderRadius: '8px',
              background: '#141418',
              border: '1px solid #27272a',
              fontSize: '0.72rem',
              color: '#a1a1aa',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Sparkles size={13} color="#ffffff" />
            <span>Theoretical Max Sharpe: <strong style={{ color: '#ffffff' }}>{theoSharpe}</strong></span>
          </div>
        </div>
      </div>

      {/* Preset Timescale Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.75rem', color: '#71717a', fontWeight: 500, marginRight: '4px' }}>
          Timescale:
        </span>
        {Object.entries(VALEYRE_PRESETS).map(([key, preset]) => {
          const isSelected = selectedPresetKey === key;
          return (
            <button
              key={key}
              onClick={() => setSelectedPresetKey(key)}
              style={{
                padding: '4px 10px',
                borderRadius: '8px',
                border: isSelected ? '1px solid #ffffff' : '1px solid #27272a',
                background: isSelected ? '#ffffff' : '#141418',
                color: isSelected ? '#000000' : '#a1a1aa',
                fontSize: '0.74rem',
                fontWeight: isSelected ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {key === 'OPTIMAL' ? '★ ' : ''}{preset.label}
            </button>
          );
        })}

        {/* Non-linear Saturation Toggle */}
        <button
          onClick={() => setUseNonLinear(!useNonLinear)}
          style={{
            marginLeft: 'auto',
            padding: '4px 10px',
            borderRadius: '8px',
            border: useNonLinear ? '1px solid #ffffff' : '1px solid #27272a',
            background: useNonLinear ? '#ffffff' : '#141418',
            color: useNonLinear ? '#000000' : '#a1a1aa',
            fontSize: '0.72rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}
          title="Applies tanh saturation filter to prevent chasing extreme parabolic tops"
        >
          <Sliders size={12} />
          <span>Bubble Dampener: <strong>{useNonLinear ? 'ON' : 'OFF'}</strong></span>
        </button>
      </div>

      {/* Primary Metrics Grid: Drift Z-Score & Sized Exposure */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        {/* Metric 1: Normalized Drift (ϕ) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '14px',
            background: '#111114',
            border: '1px solid #27272a',
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#a1a1aa', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Normalized Drift Score (ϕ_t)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '4px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '1.5rem',
                fontWeight: 700,
                color: isBull ? '#22c55e' : '#ef4444',
              }}
            >
              {phi > 0 ? '+' : ''}{phi.toFixed(2)}σ
            </span>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: '6px',
                background: isStrong
                  ? (isBull ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                  : '#18181b',
                color: isStrong
                  ? (isBull ? '#22c55e' : '#ef4444')
                  : '#a1a1aa',
              }}
            >
              {latest?.regime || 'Calculating...'}
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#71717a', marginTop: '4px' }}>
            Unit-variance z-score metric • Values |ϕ| &gt; 1.0σ confirm statistically significant drift.
          </div>
        </div>

        {/* Metric 2: Continuous Linear Position Sizing (w_t) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '14px',
            background: '#111114',
            border: '1px solid #27272a',
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#a1a1aa', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Linear Position Sizing (w_t)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '4px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '1.5rem',
                fontWeight: 700,
                color: weightPercent >= 0 ? '#22c55e' : '#ef4444',
              }}
            >
              {weightPercent > 0 ? '+' : ''}{weightPercent}% Sized
            </span>
            <span style={{ fontSize: '0.75rem', color: '#a1a1aa' }}>
              ({weightPercent >= 0 ? 'Long' : 'Short'} Allocation)
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#71717a', marginTop: '4px' }}>
            Volatility-targeted & 20-day smoothed (ρ=1/20) • Avoids costly whipsaw churn.
          </div>
        </div>
      </div>

      {/* Visual Drift Meter (-3σ to +3σ) */}
      <div style={{ padding: '0.5rem 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.70rem', color: '#71717a', marginBottom: '6px' }}>
          <span>-3.0σ Extreme Bear</span>
          <span style={{ color: '#ef4444' }}>-1.0σ Threshold</span>
          <span style={{ fontWeight: 600, color: '#a1a1aa' }}>0.0σ Baseline</span>
          <span style={{ color: '#22c55e' }}>+1.0σ Threshold</span>
          <span>+3.0σ Extreme Bull</span>
        </div>
        <div
          style={{
            position: 'relative',
            height: '8px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #ef4444 0%, rgba(239, 68, 68, 0.4) 25%, #27272a 50%, rgba(34, 197, 94, 0.4) 75%, #22c55e 100%)',
          }}
        >
          {/* Threshold Tick Marks */}
          <div style={{ position: 'absolute', left: '33.3%', top: '-2px', bottom: '-2px', width: '2px', background: 'rgba(239, 68, 68, 0.6)' }} />
          <div style={{ position: 'absolute', left: '50%', top: '-3px', bottom: '-3px', width: '2px', background: '#ffffff' }} />
          <div style={{ position: 'absolute', left: '66.7%', top: '-2px', bottom: '-2px', width: '2px', background: 'rgba(34, 197, 94, 0.6)' }} />

          {/* Current Needle / Indicator */}
          <div
            style={{
              position: 'absolute',
              left: `${meterPercent}%`,
              top: '50%',
              transform: 'translate(-50%, -50%)',
              width: '16px',
              height: '16px',
              borderRadius: '50%',
              background: '#ffffff',
              border: '2px solid #000000',
              boxShadow: '0 2px 6px rgba(0,0,0,0.7)',
              transition: 'left 0.3s ease',
            }}
          />
        </div>
      </div>

      {/* Anti-Cherry-Picking Diagnostic Banner */}
      <div
        style={{
          borderRadius: '12px',
          padding: '0.75rem 1rem',
          background: '#141418',
          border: '1px solid #27272a',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div style={{ color: auditAnalysis.badgeColor, flexShrink: 0 }}>
          {auditAnalysis.type === 'aligned' ? (
            <CheckCircle2 size={18} />
          ) : auditAnalysis.type === 'chop' ? (
            <AlertTriangle size={18} />
          ) : (
            <Info size={18} />
          )}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#ffffff' }}>
            {auditAnalysis.badge}
          </div>
          <div style={{ fontSize: '0.73rem', color: '#a1a1aa', marginTop: '1px' }}>
            {auditAnalysis.message}
          </div>
        </div>
      </div>
    </div>
  );
}
