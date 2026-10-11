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
        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(248, 250, 252, 0.90) 100%)',
        border: '1px solid rgba(226, 232, 240, 0.85)',
        boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.05), inset 0 1px 0 rgba(255, 255, 255, 1)',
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
            ? 'linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.8), transparent)'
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
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.1) 100%)'
                : 'linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(220, 38, 38, 0.1) 100%)',
              border: `1px solid ${isBull ? 'rgba(52, 211, 153, 0.4)' : 'rgba(248, 113, 113, 0.4)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isBull ? '#059669' : '#dc2626',
            }}
          >
            {isBull ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Valeyre-Grebenkov Optimal Trend Engine
              </h4>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(2, 132, 199, 0.10)',
                  color: '#0284c7',
                  border: '1px solid rgba(2, 132, 199, 0.25)',
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                }}
              >
                Single-Scale AR(1) Drift
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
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
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              fontSize: '0.72rem',
              color: '#475569',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Sparkles size={13} color="#0284c7" />
            <span>Theoretical Max Sharpe: <strong>{theoSharpe}</strong></span>
          </div>
        </div>
      </div>

      {/* Preset Timescale Selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 500, marginRight: '4px' }}>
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
                border: isSelected ? '1px solid #0284c7' : '1px solid #e2e8f0',
                background: isSelected ? 'rgba(2, 132, 199, 0.12)' : '#ffffff',
                color: isSelected ? '#0369a1' : '#64748b',
                fontSize: '0.74rem',
                fontWeight: isSelected ? 600 : 500,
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
            border: useNonLinear ? '1px solid #8b5cf6' : '1px solid #e2e8f0',
            background: useNonLinear ? 'rgba(139, 92, 246, 0.12)' : '#ffffff',
            color: useNonLinear ? '#6d28d9' : '#64748b',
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
            background: '#ffffff',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Normalized Drift Score (ϕ_t)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '4px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '1.5rem',
                fontWeight: 700,
                color: isBull ? '#059669' : '#dc2626',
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
                  ? (isBull ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                  : 'rgba(100, 116, 139, 0.10)',
                color: isStrong
                  ? (isBull ? '#047857' : '#b91c1c')
                  : '#475569',
              }}
            >
              {latest?.regime || 'Calculating...'}
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
            Unit-variance z-score metric • Values |ϕ| &gt; 1.0σ confirm statistically significant drift.
          </div>
        </div>

        {/* Metric 2: Continuous Linear Position Sizing (w_t) */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '14px',
            background: '#ffffff',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Linear Position Sizing (w_t)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '4px' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono, monospace)',
                fontSize: '1.5rem',
                fontWeight: 700,
                color: weightPercent >= 0 ? '#0284c7' : '#e11d48',
              }}
            >
              {weightPercent > 0 ? '+' : ''}{weightPercent}% Sized
            </span>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              ({weightPercent >= 0 ? 'Long' : 'Short'} Allocation)
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '4px' }}>
            Volatility-targeted & 20-day smoothed (ρ=1/20) • Avoids costly whipsaw churn.
          </div>
        </div>
      </div>

      {/* Visual Drift Meter (-3σ to +3σ) */}
      <div style={{ padding: '0.5rem 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.70rem', color: '#94a3b8', marginBottom: '6px' }}>
          <span>-3.0σ Extreme Bear</span>
          <span style={{ color: '#ef4444' }}>-1.0σ Threshold</span>
          <span style={{ fontWeight: 600, color: '#64748b' }}>0.0σ Baseline</span>
          <span style={{ color: '#10b981' }}>+1.0σ Threshold</span>
          <span>+3.0σ Extreme Bull</span>
        </div>
        <div
          style={{
            position: 'relative',
            height: '8px',
            borderRadius: '999px',
            background: 'linear-gradient(90deg, #ef4444 0%, #fca5a5 25%, #e2e8f0 50%, #86efac 75%, #10b981 100%)',
          }}
        >
          {/* Threshold Tick Marks */}
          <div style={{ position: 'absolute', left: '33.3%', top: '-2px', bottom: '-2px', width: '2px', background: 'rgba(239, 68, 68, 0.6)' }} />
          <div style={{ position: 'absolute', left: '50%', top: '-3px', bottom: '-3px', width: '2px', background: '#475569' }} />
          <div style={{ position: 'absolute', left: '66.7%', top: '-2px', bottom: '-2px', width: '2px', background: 'rgba(16, 185, 129, 0.6)' }} />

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
              background: '#0f172a',
              border: '2px solid #ffffff',
              boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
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
          background: 'rgba(241, 245, 249, 0.7)',
          border: '1px solid #e2e8f0',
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
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0f172a' }}>
            {auditAnalysis.badge}
          </div>
          <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '1px' }}>
            {auditAnalysis.message}
          </div>
        </div>
      </div>
    </div>
  );
}
