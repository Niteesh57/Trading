import React from 'react';
import { Target, TrendingUp, Award, ArrowUpRight, ArrowDownRight, Layers } from 'lucide-react';
import { formatCurrency, formatPercent, formatDate } from '../../utils/formatters';

export default function AnalystsTab({ analystData, currentPrice, loading }) {
  if (!analystData && loading) {
    return (
      <div className="tab-content-panel">
        <div className="spinner-container">
          <div>Loading analyst ratings and targets...</div>
        </div>
      </div>
    );
  }

  if (!analystData) return null;

  const { price_targets = {}, recommendations = [], upgrades_downgrades = [] } = analystData;

  const current = price_targets.current || currentPrice;
  const low = price_targets.low;
  const mean = price_targets.mean;
  const median = price_targets.median;
  const high = price_targets.high;

  // Potential upside from mean target
  let upsidePct = null;
  if (current && mean && current > 0) {
    upsidePct = ((mean - current) / current) * 100;
  }

  // Position on gauge
  let currentPosPct = 50;
  let meanPosPct = 50;
  if (low && high && high > low) {
    if (current) currentPosPct = Math.max(0, Math.min(100, ((current - low) / (high - low)) * 100));
    if (mean) meanPosPct = Math.max(0, Math.min(100, ((mean - low) / (high - low)) * 100));
  }

  const latestRec = recommendations.length > 0 ? recommendations[0] : null;
  const totalRatings = latestRec
    ? (latestRec.strongBuy || 0) + (latestRec.buy || 0) + (latestRec.hold || 0) + (latestRec.sell || 0) + (latestRec.strongSell || 0)
    : 0;

  return (
    <div className="tab-content-panel">
      {/* 1. Price Target Range Gauge */}
      <div className="stats-card">
        <div className="card-title">
          <Target size={18} color="var(--primary)" />
          Wall Street Analyst Price Targets
        </div>

        {low && high ? (
          <div style={{ padding: '1rem 0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '1.25rem' }}>
              <div>
                <span className="quick-stat-label">Average 12-Month Target</span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {formatCurrency(mean)}
                  </span>
                  {upsidePct !== null && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: upsidePct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {upsidePct >= 0 ? '+' : ''}{upsidePct.toFixed(1)}% {upsidePct >= 0 ? 'Upside' : 'Downside'}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1.5rem', textAlign: 'right' }}>
                <div>
                  <span className="quick-stat-label">Low Target</span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--loss-text)' }}>
                    {formatCurrency(low)}
                  </div>
                </div>
                <div>
                  <span className="quick-stat-label">Median Target</span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-main)' }}>
                    {formatCurrency(median)}
                  </div>
                </div>
                <div>
                  <span className="quick-stat-label">High Target</span>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--gain-text)' }}>
                    {formatCurrency(high)}
                  </div>
                </div>
              </div>
            </div>

            {/* Target Visual Range Bar */}
            <div style={{ position: 'relative', margin: '2.5rem 10px 1.5rem' }}>
              <div style={{ height: '10px', backgroundColor: '#e2e8f0', borderRadius: '5px' }}>
                {/* Mean target zone fill */}
                <div
                  style={{
                    height: '100%',
                    borderRadius: '5px',
                    backgroundColor: 'rgba(37, 99, 235, 0.3)',
                    width: `${meanPosPct}%`,
                  }}
                />
              </div>

              {/* Current Price Marker */}
              {current && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${currentPosPct}%`,
                    top: '-24px',
                    transform: 'translateX(-50%)',
                    textAlign: 'center',
                  }}
                >
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, backgroundColor: 'var(--text-main)', color: '#ffffff', padding: '2px 6px', borderRadius: '4px' }}>
                    Current: {formatCurrency(current)}
                  </span>
                  <div style={{ width: '2px', height: '12px', backgroundColor: 'var(--text-main)', margin: '2px auto 0' }} />
                </div>
              )}

              {/* Mean Target Marker */}
              {mean && (
                <div
                  style={{
                    position: 'absolute',
                    left: `${meanPosPct}%`,
                    bottom: '-28px',
                    transform: 'translateX(-50%)',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ width: '2px', height: '12px', backgroundColor: 'var(--primary)', margin: '0 auto 2px' }} />
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--primary)' }}>
                    Target: {formatCurrency(mean)}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', padding: '1rem 0' }}>
            No price target consensus available.
          </div>
        )}
      </div>

      {/* 2. Analyst Recommendation Distribution */}
      {latestRec && totalRatings > 0 && (
        <div className="stats-card">
          <div className="card-title">
            <Award size={18} color="var(--primary)" />
            Consensus Recommendations ({totalRatings} Analysts)
          </div>

          <div style={{ display: 'flex', height: '16px', borderRadius: '8px', overflow: 'hidden', margin: '1rem 0' }}>
            {latestRec.strongBuy > 0 && (
              <div style={{ width: `${(latestRec.strongBuy / totalRatings) * 100}%`, backgroundColor: '#15803d' }} title={`Strong Buy: ${latestRec.strongBuy}`} />
            )}
            {latestRec.buy > 0 && (
              <div style={{ width: `${(latestRec.buy / totalRatings) * 100}%`, backgroundColor: '#10b981' }} title={`Buy: ${latestRec.buy}`} />
            )}
            {latestRec.hold > 0 && (
              <div style={{ width: `${(latestRec.hold / totalRatings) * 100}%`, backgroundColor: '#f59e0b' }} title={`Hold: ${latestRec.hold}`} />
            )}
            {latestRec.sell > 0 && (
              <div style={{ width: `${(latestRec.sell / totalRatings) * 100}%`, backgroundColor: '#ef4444' }} title={`Sell: ${latestRec.sell}`} />
            )}
            {latestRec.strongSell > 0 && (
              <div style={{ width: `${(latestRec.strongSell / totalRatings) * 100}%`, backgroundColor: '#991b1b' }} title={`Strong Sell: ${latestRec.strongSell}`} />
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginTop: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#15803d' }} />
              <span>Strong Buy: <strong>{latestRec.strongBuy || 0}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#10b981' }} />
              <span>Buy: <strong>{latestRec.buy || 0}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#f59e0b' }} />
              <span>Hold: <strong>{latestRec.hold || 0}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#ef4444' }} />
              <span>Sell: <strong>{latestRec.sell || 0}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#991b1b' }} />
              <span>Strong Sell: <strong>{latestRec.strongSell || 0}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Upgrades & Downgrades History */}
      {upgrades_downgrades.length > 0 && (
        <div className="stats-card">
          <div className="card-title">
            <Layers size={18} color="var(--primary)" />
            Recent Upgrades & Downgrades
          </div>

          <div className="data-table-container">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Research Firm</th>
                  <th>Action</th>
                  <th>To Rating</th>
                  <th>From Rating</th>
                  <th>Target Price</th>
                </tr>
              </thead>
              <tbody>
                {upgrades_downgrades.slice(0, 15).map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {formatDate(item.Date || item.index || item.gradeDate)}
                    </td>
                    <td style={{ fontWeight: 600 }}>{item.Firm}</td>
                    <td>
                      <span className="badge-pill" style={{ textTransform: 'capitalize' }}>
                        {item.Action || 'Updated'}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--primary)' }}>
                      {item.ToGrade || '—'}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>
                      {item.FromGrade || '—'}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {item.currentPriceTarget ? formatCurrency(item.currentPriceTarget) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
