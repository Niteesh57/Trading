import React from 'react';
import { Users, ShieldCheck, TrendingUp, TrendingDown } from 'lucide-react';
import { formatCurrency, formatLargeNumber, formatVolume, formatPercent, formatDate } from '../../utils/formatters';
import { TableSkeleton } from '../ui_layouts/GlassSkeleton';

export default function HoldersTab({ holdersData, loading }) {
  if (loading || !holdersData) {
    return (
      <div className="tab-content-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <TableSkeleton rows={6} cols={5} />
      </div>
    );
  }

  if (!holdersData) return null;

  const { institutional_holders = [], insider_transactions = [] } = holdersData;

  return (
    <div className="tab-content-panel">
      {/* 1. Top Institutional Holders */}
      <div className="stats-card">
        <div className="card-title">
          <ShieldCheck size={18} color="var(--primary)" />
          Top Institutional Shareholders
        </div>

        <div className="data-table-container">
          {institutional_holders.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No institutional holdings data available.
            </div>
          ) : (
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Institution / Fund Holder</th>
                  <th>Shares Held</th>
                  <th>Market Value</th>
                  <th>% Outstanding</th>
                  <th>Date Reported</th>
                </tr>
              </thead>
              <tbody>
                {institutional_holders.map((inst, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600 }}>
                      {inst.Holder || inst.holder || inst.name}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>
                      {formatVolume(inst.Shares || inst.shares)}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      {formatLargeNumber(inst.Value || inst.value)}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>
                      {inst['% Out'] !== undefined ? `${(inst['% Out'] * 100).toFixed(2)}%` : (inst.pctHeld ? `${(inst.pctHeld * 100).toFixed(2)}%` : '—')}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {formatDate(inst['Date Reported'] || inst.dateReported)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 2. Insider Transactions */}
      {insider_transactions.length > 0 && (
        <div className="stats-card">
          <div className="card-title">
            <Users size={18} color="var(--primary)" />
            Recent Insider Trading Activity
          </div>

          <div className="data-table-container">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Insider Name</th>
                  <th>Position / Role</th>
                  <th>Transaction Date</th>
                  <th>Shares</th>
                  <th>Value</th>
                  <th>Action / Type</th>
                </tr>
              </thead>
              <tbody>
                {insider_transactions.slice(0, 15).map((tx, idx) => {
                  const shares = tx.Shares || tx.shares;
                  const text = (tx.Text || tx.text || tx.transactionType || '').toLowerCase();
                  const isBuy = text.includes('buy') || text.includes('purchase') || (shares && shares > 0 && !text.includes('sale'));

                  return (
                    <tr key={idx}>
                      <td style={{ fontWeight: 600 }}>
                        {tx.Insider || tx.insider || tx.name}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {tx.Position || tx.position || tx.relationship || 'Officer / Director'}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {formatDate(tx['Start Date'] || tx.startDate || tx.date)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {formatVolume(shares)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                        {formatLargeNumber(tx.Value || tx.value)}
                      </td>
                      <td>
                        <span className={`badge-pill ${isBuy ? 'badge-tier' : ''}`} style={{ color: isBuy ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                          {tx.Text || (isBuy ? 'Purchase' : 'Sale')}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
