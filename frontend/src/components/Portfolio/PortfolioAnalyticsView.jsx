import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  PieChart,
  BarChart2,
  DollarSign,
  Activity,
  ArrowLeft,
  Calendar,
  Layers,
  Sparkles,
  RefreshCw
} from 'lucide-react';
import {
  getPortfolioAnalytics,
  getPortfolioReturns,
  getPortfolioExposure
} from '../../services/api';

export default function PortfolioAnalyticsView({ portfolioId, portfolioName, onBack }) {
  const [summary, setSummary] = useState(null);
  const [returns, setReturns] = useState([]);
  const [exposure, setExposure] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadData = async () => {
    if (!portfolioId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const [sumData, retData, expData] = await Promise.all([
        getPortfolioAnalytics(portfolioId).catch(() => null),
        getPortfolioReturns(portfolioId, 30).catch(() => []),
        getPortfolioExposure(portfolioId).catch(() => null)
      ]);
      setSummary(sumData);
      setReturns(retData || []);
      setExposure(expData);
    } catch (err) {
      setErrorMsg('Failed to compute portfolio analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [portfolioId]);

  const isProfitable = (summary?.total_pnl || 0) >= 0;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      minHeight: '100vh',
      backgroundColor: '#0c0c0e',
      color: '#ffffff',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }}>
      {/* Top Header */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 28px',
        borderBottom: '1px solid #27272a',
        backgroundColor: '#121214'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {onBack && (
            <button
              onClick={onBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#18181b',
                border: '1px solid #27272a',
                color: '#ffffff',
                padding: '6px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px'
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarChart2 size={20} color="#ffffff" />
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600 }}>
              {summary?.portfolio_name || portfolioName || `Portfolio #${portfolioId}`} · Analytics Engine
            </h1>
          </div>
        </div>

        <button
          onClick={loadData}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            color: '#ffffff',
            padding: '6px 14px',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '13px'
          }}
        >
          <RefreshCw size={14} /> Refresh Analytics
        </button>
      </header>

      {/* Main Analytics Container */}
      <main style={{ padding: '28px', flex: 1, overflowY: 'auto' }}>
        {errorMsg && (
          <div style={{
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid #ef4444',
            color: '#ef4444',
            padding: '10px 16px',
            borderRadius: '6px',
            fontSize: '13px',
            marginBottom: '20px'
          }}>
            {errorMsg}
          </div>
        )}

        {/* Executive P&L Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '16px',
          marginBottom: '24px'
        }}>
          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Total Portfolio Equity</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>${(summary?.total_portfolio_value || 0).toLocaleString()}</div>
            <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Cash: ${(summary?.cash_balance || 0).toLocaleString()}</div>
          </div>

          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Net Cumulative Return</div>
            <div style={{
              fontSize: '24px',
              fontWeight: 700,
              color: isProfitable ? '#22c55e' : '#ef4444',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              {isProfitable ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
              {summary?.total_return_pct >= 0 ? '+' : ''}{summary?.total_return_pct || 0}%
            </div>
            <div style={{ fontSize: '11px', color: isProfitable ? '#22c55e' : '#ef4444', marginTop: '4px' }}>
              ${summary?.total_pnl >= 0 ? '+' : ''}{(summary?.total_pnl || 0).toLocaleString()} P&L
            </div>
          </div>

          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Realized vs Unrealized P&L</div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff' }}>
              Realized: <span style={{ color: (summary?.realized_pnl || 0) >= 0 ? '#22c55e' : '#ef4444' }}>${(summary?.realized_pnl || 0).toLocaleString()}</span>
            </div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#ffffff', marginTop: '6px' }}>
              Unrealized: <span style={{ color: (summary?.unrealized_pnl || 0) >= 0 ? '#22c55e' : '#ef4444' }}>${(summary?.unrealized_pnl || 0).toLocaleString()}</span>
            </div>
          </div>

          <div style={{ backgroundColor: '#18181b', border: '1px solid #27272a', borderRadius: '8px', padding: '18px' }}>
            <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>Active Positions</div>
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#ffffff' }}>{summary?.open_positions_count || 0} <span style={{ fontSize: '13px', fontWeight: 400, color: '#71717a' }}>open</span></div>
            <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>{summary?.closed_positions_count || 0} closed trades</div>
          </div>
        </div>

        {/* Institutional Risk Metrics Grid */}
        <div style={{
          backgroundColor: '#18181b',
          border: '1px solid #27272a',
          borderRadius: '8px',
          padding: '24px',
          marginBottom: '28px'
        }}>
          <h3 style={{ margin: '0 0 18px 0', fontSize: '15px', fontWeight: 600 }}>Institutional Risk & Quantitative Metrics</h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '16px'
          }}>
            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Sharpe Ratio</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>{summary?.sharpe_ratio || '0.00'}</div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Annualized (Rf = 5.25%)</div>
            </div>

            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Maximum Drawdown</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#ef4444', marginTop: '4px' }}>-{summary?.max_drawdown_pct || 0}%</div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Peak-to-trough drop</div>
            </div>

            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Win Rate</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#22c55e', marginTop: '4px' }}>{summary?.win_rate_pct || 0}%</div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Closed profitable trades</div>
            </div>

            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Profit Factor</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>{summary?.profit_factor || '0.00'}</div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Gross Profit / Gross Loss</div>
            </div>

            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Beta vs S&P 500</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>{summary?.beta || '1.00'}</div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Covariance vs SPY</div>
            </div>

            <div style={{ backgroundColor: '#101012', border: '1px solid #27272a', borderRadius: '6px', padding: '14px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600 }}>Jensen's Alpha</div>
              <div style={{ fontSize: '20px', fontWeight: 700, color: (summary?.alpha || 0) >= 0 ? '#22c55e' : '#ef4444', marginTop: '4px' }}>
                {(summary?.alpha || 0) >= 0 ? '+' : ''}{summary?.alpha || 0}%
              </div>
              <div style={{ fontSize: '11px', color: '#71717a', marginTop: '4px' }}>Excess market return</div>
            </div>
          </div>
        </div>

        {/* Exposure Breakdown Table */}
        <div style={{
          backgroundColor: '#18181b',
          border: '1px solid #27272a',
          borderRadius: '8px',
          overflow: 'hidden',
          marginBottom: '28px'
        }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #27272a' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Active Portfolio Exposure Breakdown</h3>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#71717a' }}>Position weighting, market valuation, and unrealized returns by asset</p>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #27272a', color: '#71717a', fontSize: '11px', textTransform: 'uppercase' }}>
                <th style={{ padding: '12px 20px' }}>Symbol</th>
                <th style={{ padding: '12px 20px' }}>Asset Type</th>
                <th style={{ padding: '12px 20px' }}>Quantity / Contracts</th>
                <th style={{ padding: '12px 20px' }}>Market Value</th>
                <th style={{ padding: '12px 20px' }}>Allocation</th>
                <th style={{ padding: '12px 20px', textAlign: 'right' }}>Unrealized P&L</th>
              </tr>
            </thead>
            <tbody>
              {(!exposure?.items || exposure.items.length === 0) ? (
                <tr>
                  <td colSpan={6} style={{ padding: '24px 20px', textAlign: 'center', color: '#71717a' }}>
                    No active open positions in this portfolio.
                  </td>
                </tr>
              ) : (
                exposure.items.map((item, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #222226' }}>
                    <td style={{ padding: '14px 20px', fontWeight: 600, color: '#ffffff' }}>{item.symbol}</td>
                    <td style={{ padding: '14px 20px', color: '#a1a1aa' }}>{item.asset_type}</td>
                    <td style={{ padding: '14px 20px', color: '#ffffff' }}>{item.contracts_or_shares}</td>
                    <td style={{ padding: '14px 20px', color: '#ffffff' }}>${item.market_value.toLocaleString()}</td>
                    <td style={{ padding: '14px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{
                          flex: 1,
                          height: '4px',
                          backgroundColor: '#27272a',
                          borderRadius: '2px',
                          overflow: 'hidden'
                        }}>
                          <div style={{ width: `${item.allocation_pct}%`, height: '100%', backgroundColor: '#ffffff' }} />
                        </div>
                        <span style={{ fontSize: '11px', color: '#a1a1aa', minWidth: '35px' }}>{item.allocation_pct}%</span>
                      </div>
                    </td>
                    <td style={{
                      padding: '14px 20px',
                      textAlign: 'right',
                      fontWeight: 600,
                      color: item.unrealized_pnl >= 0 ? '#22c55e' : '#ef4444'
                    }}>
                      {item.unrealized_pnl >= 0 ? '+' : ''}${item.unrealized_pnl.toLocaleString()} ({item.pnl_pct}%)
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
