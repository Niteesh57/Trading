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
import { analyzeOptionContract } from '../../services/api';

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

        const data = await analyzeOptionContract(payload);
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
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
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
          backgroundColor: '#0c0c0e',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '840px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.85)',
          border: '1px solid #27272a',
          overflow: 'hidden',
          animation: 'modalSlideUp 0.2s ease-out',
        }}
      >
        {/* MODAL HEADER */}
        <div
          style={{
            padding: '1.1rem 1.5rem',
            background: '#111114',
            borderBottom: '1px solid #27272a',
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
                background: '#1f1f23',
                border: '1px solid #3f3f46',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
                    background: '#18181b',
                    color: '#ffffff',
                    border: '1px solid #3f3f46',
                  }}
                >
                  GenAI Derivs Model
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '2px', fontSize: '0.78rem', color: '#a1a1aa' }}>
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
              background: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#a1a1aa',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#27272a';
              e.currentTarget.style.color = '#ffffff';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#18181b';
              e.currentTarget.style.color = '#a1a1aa';
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* MODAL BODY */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem', backgroundColor: '#0c0c0e' }}>
          {/* 1. LOADING STATE ("analyzing, analyzing") */}
          {loading && (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem' }}>
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '50%',
                  background: '#18181b',
                  border: '1px solid #3f3f46',
                  margin: '0 auto 1.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sparkles size={32} color="#ffffff" />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#ffffff', marginBottom: '0.4rem' }}>
                Analyzing Option Contract with Gemini...
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#a1a1aa', marginBottom: '1.75rem' }}>
                Evaluating real-time news headlines, company profile, implied volatility skew, and downside risks.
              </p>

              {/* Progress steps */}
              <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '0.5rem', textAlign: 'left', background: '#141418', padding: '1rem 1.5rem', borderRadius: '10px', border: '1px solid #27272a', minWidth: '320px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 0 ? '#4ade80' : '#71717a', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 0 ? '#22c55e' : '#3f3f46'} />
                  <span>1. Parsing company profile & sector beta volatility</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 1 ? '#4ade80' : '#71717a', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 1 ? '#22c55e' : '#3f3f46'} />
                  <span>2. Evaluating real-time market news headlines</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 2 ? '#4ade80' : '#71717a', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 2 ? '#22c55e' : '#3f3f46'} />
                  <span>3. Computing Theta decay, IV crush & breakevens</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: analyzingStep >= 3 ? '#4ade80' : '#71717a', fontWeight: 600 }}>
                  <CheckCircle2 size={15} color={analyzingStep >= 3 ? '#22c55e' : '#3f3f46'} />
                  <span>4. Structuring Green vs. Red areas and capital plan</span>
                </div>
              </div>
            </div>
          )}

          {/* 2. ERROR STATE */}
          {!loading && error && (
            <div style={{ background: '#181111', border: '1px solid #7f1d1d', borderRadius: '12px', padding: '1.5rem', textAlign: 'center' }}>
              <AlertTriangle size={32} color="#ef4444" style={{ margin: '0 auto 0.75rem' }} />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#f87171', marginBottom: '0.4rem' }}>
                Analysis Request Failed
              </h3>
              <p style={{ fontSize: '0.82rem', color: '#fca5a5' }}>{error}</p>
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
                  background: isBuy ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                  border: `1px solid ${isBuy ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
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
                        backgroundColor: isBuy ? '#22c55e' : '#ef4444',
                        color: '#ffffff',
                      }}
                    >
                      {isBuy ? '✓ CAN BUY' : '✕ DO NOT BUY / AVOID'}
                    </span>
                    <span style={{ fontSize: '1rem', fontWeight: 800, color: isBuy ? '#4ade80' : '#f87171' }}>
                      {verdict}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.85rem', color: '#e4e4e7', lineHeight: 1.45, fontWeight: 500 }}>
                    {analysis.verdict_summary}
                  </p>
                </div>

                {/* Right: Risk Level & Score */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#a1a1aa' }}>
                      Assessed Risk Score:
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.85rem',
                        fontWeight: 800,
                        color: riskColor,
                        background: '#141418',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        border: `1px solid ${riskColor}40`,
                      }}
                    >
                      {analysis.risk_level} RISK ({riskScore}/100)
                    </span>
                  </div>
                  {/* Progress Bar */}
                  <div style={{ width: '100%', height: '10px', backgroundColor: '#27272a', borderRadius: '999px', overflow: 'hidden' }}>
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#71717a', marginTop: '4px' }}>
                    <span>0 (Low Risk)</span>
                    <span>50 (Moderate)</span>
                    <span>100 (Extreme Risk)</span>
                  </div>
                </div>
              </div>

              {/* COMPANY & MACRO OVERVIEW */}
              {analysis.company_overview && (
                <div
                  style={{
                    background: '#141418',
                    borderRadius: '12px',
                    border: '1px solid #27272a',
                    padding: '1rem 1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                    <Compass size={17} color="#ffffff" />
                    <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ffffff' }}>
                      Company Options Environment ({symbol})
                    </h4>
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#d4d4d8', lineHeight: 1.5 }}>
                    {analysis.company_overview}
                  </p>
                </div>
              )}

              {/* TWO-COLUMN COLOR-CODED BREAKDOWN: GREEN AREAS vs RED AREAS */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                {/* 1. GREEN AREAS */}
                <div
                  style={{
                    background: 'rgba(34, 197, 94, 0.05)',
                    border: '1px solid rgba(34, 197, 94, 0.25)',
                    borderRadius: '12px',
                    padding: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', borderBottom: '1px solid rgba(34, 197, 94, 0.2)', paddingBottom: '0.5rem' }}>
                    <CheckCircle2 size={18} color="#22c55e" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#4ade80' }}>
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
                            color: '#e4e4e7',
                            lineHeight: 1.45,
                            background: '#141418',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #27272a',
                          }}
                        >
                          <span style={{ color: '#22c55e', fontWeight: 800 }}>✓</span>
                          <span>{item}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: '0.78rem', color: '#a1a1aa' }}>No strong positive edge detected.</p>
                    )}
                  </div>
                </div>

                {/* 2. RED AREAS */}
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.05)',
                    border: '1px solid rgba(239, 68, 68, 0.25)',
                    borderRadius: '12px',
                    padding: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', borderBottom: '1px solid rgba(239, 68, 68, 0.2)', paddingBottom: '0.5rem' }}>
                    <AlertTriangle size={18} color="#ef4444" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#f87171' }}>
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
                            color: '#e4e4e7',
                            lineHeight: 1.45,
                            background: '#141418',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '8px',
                            border: '1px solid #27272a',
                          }}
                        >
                          <span style={{ color: '#ef4444', fontWeight: 800 }}>✕</span>
                          <span>{item}</span>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: '0.78rem', color: '#a1a1aa' }}>No catastrophic risks noted.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* CAPITAL & TRADE EXECUTION PLAN */}
              {analysis.capital_plan && (
                <div
                  style={{
                    background: '#111114',
                    border: '1px solid #27272a',
                    borderRadius: '12px',
                    padding: '1.25rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem' }}>
                    <DollarSign size={17} color="#ffffff" />
                    <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ffffff' }}>
                      Capital Management & Trade Execution Plan
                    </h4>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    {/* Max Money at Risk */}
                    <div style={{ background: '#16161a', padding: '0.75rem', borderRadius: '8px', border: '1px solid #27272a' }}>
                      <span className="quick-stat-label">Max Capital At Risk</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: '#ef4444' }}>
                        {analysis.capital_plan.max_risk_amount || `$${cost}`}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#71717a' }}>Max loss if expires OTM</span>
                    </div>

                    {/* Target Profit */}
                    <div style={{ background: '#16161a', padding: '0.75rem', borderRadius: '8px', border: '1px solid #27272a' }}>
                      <span className="quick-stat-label">Target Profit Potential</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: '#22c55e' }}>
                        {analysis.capital_plan.target_profit || '+$250 to +$500'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#71717a' }}>80%–150% gain target</span>
                    </div>

                    {/* Target Stock Price */}
                    <div style={{ background: '#16161a', padding: '0.75rem', borderRadius: '8px', border: '1px solid #27272a' }}>
                      <span className="quick-stat-label">Target Stock Price</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.95rem', fontWeight: 700, color: '#ffffff' }}>
                        {analysis.capital_plan.target_stock_price || '—'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#71717a' }}>
                        Breakeven: {analysis.capital_plan.breakeven_price || '—'}
                      </span>
                    </div>

                    {/* Recommended Allocation */}
                    <div style={{ background: '#16161a', padding: '0.75rem', borderRadius: '8px', border: '1px solid #27272a' }}>
                      <span className="quick-stat-label">Recommended Allocation</span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 700, color: '#ffffff' }}>
                        {analysis.capital_plan.recommended_allocation || '1-2% of trading account'}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#71717a' }}>Risk mitigation ceiling</span>
                    </div>
                  </div>

                  {/* Stop Loss & Exit Strategy */}
                  {analysis.capital_plan.stop_loss_plan && (
                    <div style={{ marginTop: '0.85rem', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '8px', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <ShieldAlert size={16} color="#f59e0b" style={{ flexShrink: 0 }} />
                      <div style={{ fontSize: '0.78rem', color: '#fbbf24' }}>
                        <strong>Exit Discipline / Stop-Loss:</strong> {analysis.capital_plan.stop_loss_plan}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* RECENT NEWS CATALYSTS EVALUATED */}
              {analysis.analyzed_news_catalysts && analysis.analyzed_news_catalysts.length > 0 && (
                <div style={{ background: '#141418', border: '1px solid #27272a', borderRadius: '10px', padding: '0.85rem 1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem', fontSize: '0.78rem', fontWeight: 700, color: '#a1a1aa' }}>
                    <Newspaper size={14} />
                    <span>Real-Time News Evaluated by Gemini:</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    {analysis.analyzed_news_catalysts.map((headline, i) => (
                      <div key={i} style={{ fontSize: '0.74rem', color: '#d4d4d8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span style={{ width: '4px', height: '4px', borderRadius: '50%', backgroundColor: '#ffffff' }} />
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
            background: '#0c0c0e',
            borderTop: '1px solid #27272a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.75rem',
            color: '#a1a1aa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Sparkles size={13} color="#ffffff" />
            <span>{analysis?.engine || 'Powered by Google Gemini GenAI'}</span>
          </div>

          <button
            onClick={onClose}
            className="modal-secondary-btn"
            style={{
              padding: '0.4rem 1.1rem',
              fontSize: '0.8rem',
              backgroundColor: '#ffffff',
              color: '#000000',
              border: 'none',
              borderRadius: '6px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close Analysis
          </button>
        </div>
      </div>
    </div>
  );
}
