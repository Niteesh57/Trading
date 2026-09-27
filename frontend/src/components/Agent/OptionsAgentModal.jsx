import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  ShieldCheck,
  DollarSign,
  Clock,
  Activity,
  Layers,
  Flame,
  ArrowRight,
  Newspaper,
  Compass
} from 'lucide-react';
import { formatCurrency, formatVolume } from '../../utils/formatters';

export default function OptionsAgentModal({
  isOpen,
  onClose,
  symbol = '',
  contract = null,
  currentPrice = 100,
}) {
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState(null);
  const [analyzingStep, setAnalyzingStep] = useState(0);

  // Fetch analysis when modal opens with a valid contract
  useEffect(() => {
    if (!isOpen || !contract) {
      setAnalysis(null);
      setError(null);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setAnalyzingStep(0);

    // Dynamic progress step animation
    const stepInterval = setInterval(() => {
      setAnalyzingStep((prev) => (prev < 3 ? prev + 1 : prev));
    }, 600);

    const fetchAnalysis = async () => {
      try {
        const payload = {
          symbol: symbol || 'STOCK',
          contract: {
            strike: contract.strike,
            optionType: contract.optionType || (contract.type ? contract.type : 'put'),
            lastPrice: contract.lastPrice || contract.ask || contract.bid || 1.0,
            bid: contract.bid || 0,
            ask: contract.ask || 0,
            volume: contract.volume || 0,
            openInterest: contract.openInterest || 0,
            impliedVolatility: contract.impliedVolatility || 0.35,
            inTheMoney: Boolean(contract.inTheMoney),
            expiration: contract.expiration || '',
          },
          currentPrice: currentPrice || 100,
        };

        const res = await fetch('http://127.0.0.1:8000/api/agent/analyze-option', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(`Agent API returned status ${res.status}`);
        }

        const data = await res.json();
        if (isMounted) {
          setAnalysis(data);
          setLoading(false);
          clearInterval(stepInterval);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to complete Gemini option analysis');
          setLoading(false);
          clearInterval(stepInterval);
        }
      }
    };

    fetchAnalysis();

    return () => {
      isMounted = false;
      clearInterval(stepInterval);
    };
  }, [isOpen, contract, symbol, currentPrice]);

  if (!isOpen || !contract) return null;

  const isPut = String(contract.optionType || contract.type || 'put').toLowerCase().includes('put');
  const strike = contract.strike;
  const cost = ((contract.lastPrice || contract.ask || contract.bid || 1) * 100).toFixed(2);

  // Risk styling
  const riskScore = analysis?.risk_score ?? 50;
  const riskColor = riskScore >= 75 ? '#ef4444' : riskScore >= 50 ? '#f59e0b' : '#10b981';
  const riskBg = riskScore >= 75 ? '#fef2f2' : riskScore >= 50 ? '#fffbeb' : '#ecfdf5';

  const isBuy = analysis?.can_buy === true;
  const verdict = analysis?.verdict || (isBuy ? 'SPECULATIVE BUY' : 'AVOID / HIGH RISK');

  return (
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(5px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        overflowY: 'auto',
      }}
    >
      <div
        className="modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '840px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          border: '1px solid var(--border-light)',
          overflow: 'hidden',
          animation: 'modalSlideUp 0.2s ease-out',
        }}
      >
        {/* MODAL HEADER */}
        <div
          style={{
            padding: '1.1rem 1.5rem',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #31104b 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #a855f7 50%, #ec4899 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(168, 85, 247, 0.4)',
              }}
            >
              <Sparkles size={20} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, letterSpacing: '-0.01em', color: '#ffffff' }}>
                  Gemini Options Intelligence Agent
                </h2>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: 'rgba(255, 255, 255, 0.15)',
                    color: '#e2e8f0',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                  }}
                >
                  GenAI Derivs Model
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '2px', fontSize: '0.78rem', color: '#cbd5e1' }}>
                <span>
                  Contract:{' '}
                  <strong style={{ color: '#ffffff', fontFamily: 'var(--font-mono)' }}>
                    {symbol} ${strike} {isPut ? 'PUT' : 'CALL'}
                  </strong>
                </span>
                <span>•</span>
                <span>Spot: ${currentPrice?.toFixed(2)}</span>
                {contract.expiration && (
                  <>
                    <span>•</span>
                    <span>Exp: {contract.expiration}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#cbd5e1',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.2)')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)')}
          >
            <X size={18} />
          </button>
        </div>

        {/* MODAL BODY */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* 1. LOADING STATE ("analyzing, analyzing") */}
          {loading && (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #4f46e5 0%, #a855f7 50%, #ec4899 100%)',
                  margin: '0 auto 1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  animation: 'pulse 1.5s infinite ease-in-out',
                  boxShadow: '0 0 25px rgba(168, 85, 247, 0.45)',
                }}
              >
                <Sparkles size={32} color="#ffffff" />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
                Analyzing Option Contract with Gemini...
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.75rem' }}>
                Evaluating real-time news headlines, company profile, implied volatility skew, and downside risks.
              </p>

              {/* Progress steps */}
              <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left', background: '#f8fafc', padding: '1rem 1.5rem', borderRadius: '10px', border: '1px solid #e2e8f0', minWidth: '320px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 0 ? '#047857' : '#94a3b8', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 0 ? '#10b981' : '#cbd5e1'} />
                  <span>1. Parsing company profile & sector beta volatility</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 1 ? '#047857' : '#94a3b8', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 1 ? '#10b981' : '#cbd5e1'} />
                  <span>2. Evaluating real-time market news headlines</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 2 ? '#047857' : '#94a3b8', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 2 ? '#10b981' : '#cbd5e1'} />
                  <span>3. Computing Theta decay, IV crush & breakevens</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 3 ? '#047857' : '#94a3b8', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 3 ? '#10b981' : '#cbd5e1'} />
                  <span>4. Structuring Green vs. Red areas and capital plan</span>
                </div>
              </div>
            </div>
          )}

          {/* 2. ERROR STATE */}
          {!loading && error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1.5rem', textAlign: 'center' }}>
              <AlertTriangle size={32} color="#dc2626" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#991b1b', marginBottom: '0.4rem' }}>
                Analysis Request Failed
              </h3>
              <p style={{ fontSize: '0.82rem', color: '#b91c1c' }}>{error}</p>
            </div>
          )}

          {/* 3. STRUCTURED ANALYSIS RESULTS */}
          {!loading && analysis && (
            <>
              {/* TOP VERDICT & RISK SCORE BANNER */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '1rem',
                  background: isBuy ? '#f0fdf4' : '#fef2f2',
                  border: `1.5px solid ${isBuy ? '#86efac' : '#fca5a5'}`,
                  borderRadius: '12px',
                  padding: '1.25rem',
                }}
              >
                {/* Left: Verdict & Buy Decision */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        padding: '3px 8px',
                        borderRadius: '5px',
                        backgroundColor: isBuy ? '#10b981' : '#ef4444',
                        color: '#ffffff',
                      }}
                    >
                      {isBuy ? '✓ CAN BUY' : '✕ DO NOT BUY / AVOID'}
                    </span>
                    <span style={{ fontSize: '1rem', fontWeight: 800, color: isBuy ? '#065f46' : '#991b1b' }}>
                      {verdict}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.85rem', color: isBuy ? '#166534' : '#991b1b', lineHeight: 1.45, fontWeight: 500 }}>
                    {analysis.verdict_summary}
                  </p>
                </div>

                {/* Right: Risk Level & Score */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Assessed Risk Score:
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.85rem',
                        fontWeight: 800,
                        color: riskColor,
                        background: riskBg,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        border: `1px solid ${riskColor}40`,
                      }}
                    >
                      {analysis.risk_level} RISK ({riskScore}/100)
                    </span>
                  </div>
                  {/* Progress Bar */}
                  <div style={{ width: '100%', height: '10px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${riskScore}%`,
                        height: '100%',
                        backgroundColor: riskColor,
                        borderRadius: '999px',
                        transition: 'width 0.8s ease-out',
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-subtle)', marginTop: '4px' }}>
                    <span>0 (Low Risk)</span>
                    <span>50 (Moderate)</span>
                    <span>100 (Extreme Risk)</span>
                  </div>
                </div>
              </div>

              {/* COMPANY & MACRO OVERVIEW: "Is buying options in this company risky?" */}
              {analysis.company_overview && (
                <div
                  style={{
                    background: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    padding: '1rem 1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                    <Compass size={17} color="var(--primary)" />
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Company Options Environment ({symbol})
                    </h4>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {analysis.company_overview}
                  </p>
                </div>
              )}

              {/* TWO-COLUMN COLOR-CODED BREAKDOWN: GREEN AREAS vs RED AREAS */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                {/* 1. GREEN AREAS (PROS / EDGE / REASONS TO BUY) */}
                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1.5px solid #bbf7d0',
                    borderRadius: '12px',
                    padding: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', borderBottom: '1px solid #bbf7d0', paddingBottom: '0.5rem' }}>
                    <CheckCircle2 size={18} color="#16a34a" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#15803d' }}>
                      Green Areas (Positive Catalysts & Edge)
                    </h4>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {analysis.green_areas && analysis.green_areas.length > 0 ? (
                      analysis.green_areas.map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.5rem',
                            fontSize: '0.78rem',
                            color: '#14532d',
                            lineHeight: 1.45,
                            background: '#ffffff',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #dcfce7',
                            boxShadow: '0 1px 2px rgba(22, 163, 74, 0.05)',
                          }}
                        >
                          <span style={{ color: '#16a34a', fontWeight: 800 }}>✓</span>
                          <span>{item}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: '0.78rem', color: '#166534' }}>No strong positive edge detected.</p>
                    )}
                  </div>
                </div>

                {/* 2. RED AREAS (RISK FACTORS / THREATS / WARNINGS) */}
                <div
                  style={{
                    background: '#fef2f2',
                    border: '1.5px solid #fecaca',
                    borderRadius: '12px',
                    padding: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', borderBottom: '1px solid #fecaca', paddingBottom: '0.5rem' }}>
                    <AlertTriangle size={18} color="#dc2626" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#b91c1c' }}>
                      Red Areas (Risk Factors & Danger Zones)
                    </h4>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {analysis.red_areas && analysis.red_areas.length > 0 ? (
                      analysis.red_areas.map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.5rem',
                            fontSize: '0.78rem',
                            color: '#7f1d1d',
                            lineHeight: 1.45,
                            background: '#ffffff',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #fee2e2',
                            boxShadow: '0 1px 2px rgba(220, 38, 38, 0.05)',
                          }}
                        >
                          <span style={{ color: '#dc2626', fontWeight: 800 }}>✕</span>
                          <span>{item}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: '0.78rem', color: '#991b1b' }}>No catastrophic risks noted.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* CAPITAL & TRADE EXECUTION PLAN */}
              {analysis.capital_plan && (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid var(--border-light)',
                    borderRadius: '12px',
                    padding: '1.25rem',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem' }}>
                    <DollarSign size={17} color="var(--primary)" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-main)' }}>
                      Capital Management & Trade Execution Plan
                    </h4>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    {/* Max Money at Risk */}
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="quick-stat-label">Max Capital At Risk</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: '#dc2626' }}>
                        {analysis.capital_plan.max_risk_amount || `$${cost}`}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)' }}>Max loss if expires OTM</span>
                    </div>

                    {/* Target Profit */}
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="quick-stat-label">Target Profit Potential</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: '#059669' }}>
                        {analysis.capital_plan.target_profit || '+$250 to +$500'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)' }}>80%–150% gain target</span>
                    </div>

                    {/* Target Stock Price */}
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="quick-stat-label">Target Stock Price</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {analysis.capital_plan.target_stock_price || '—'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)' }}>
                        Breakeven: {analysis.capital_plan.breakeven_price || '—'}
                      </span>
                    </div>

                    {/* Recommended Allocation */}
                    <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <span className="quick-stat-label">Recommended Allocation</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)' }}>
                        {analysis.capital_plan.recommended_allocation || '1-2% of trading account'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-subtle)' }}>Risk mitigation ceiling</span>
                    </div>
                  </div>

                  {/* Stop Loss & Exit Strategy */}
                  {analysis.capital_plan.stop_loss_plan && (
                    <div style={{ marginTop: '0.85rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <ShieldAlert size={16} color="#b45309" style={{ flexShrink: 0 }} />
                      <div style={{ fontSize: '0.78rem', color: '#92400e' }}>
                        <strong>Exit Discipline / Stop-Loss:</strong> {analysis.capital_plan.stop_loss_plan}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* RECENT NEWS CATALYSTS EVALUATED */}
              {analysis.analyzed_news_catalysts && analysis.analyzed_news_catalysts.length > 0 && (
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    <Newspaper size={14} />
                    <span>Real-Time News Evaluated by Gemini:</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    {analysis.analyzed_news_catalysts.map((headline, i) => (
                      <div key={i} style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: 'var(--primary)' }} />
                        <span>{headline}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div
          style={{
            padding: '0.85rem 1.5rem',
            background: '#f8fafc',
            borderTop: '1px solid var(--border-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Sparkles size={13} color="#a855f7" />
            <span>{analysis?.engine || 'Powered by Google Gemini GenAI'}</span>
          </div>

          <button
            onClick={onClose}
            className="modal-secondary-btn"
            style={{ padding: '0.4rem 1.1rem', fontSize: '0.8rem' }}
          >
            Close Analysis
          </button>
        </div>
      </div>
    </div>
  );
}
