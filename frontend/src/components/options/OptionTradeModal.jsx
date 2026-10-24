import React, { useState, useEffect } from 'react';
import { X, Check, AlertCircle, ArrowRight, ShieldCheck, DollarSign } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import { userPlatformService } from '../../services/userPlatformService';

export default function OptionTradeModal({
  isOpen,
  onClose,
  contract, // { symbol, option_type, strike_price, expiration_date, lastPrice }
  onTradeSuccess
}) {
  const [portfolios, setPortfolios] = useState([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState('');
  const [action, setAction] = useState('BUY'); // 'BUY' or 'SELL'
  const [contracts, setContracts] = useState(1);
  const [entryPrice, setEntryPrice] = useState(contract?.lastPrice || 0);
  const [notes, setNotes] = useState('');
  const [loadingPortfolios, setLoadingPortfolios] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccess(false);
      setContracts(1);
      setEntryPrice(contract?.lastPrice || 0);
      setAction('BUY');
      setNotes('');
      fetchPortfolios();
    }
  }, [isOpen, contract]);

  const fetchPortfolios = async () => {
    try {
      setLoadingPortfolios(true);
      const data = await userPlatformService.getPortfolios();
      const list = Array.isArray(data) ? data : [];
      setPortfolios(list);
      if (list.length > 0) {
        setSelectedPortfolioId(list[0].id);
      }
    } catch (err) {
      console.error('Failed to load portfolios for trade modal:', err);
      setError('Could not load portfolios. Please try again.');
    } finally {
      setLoadingPortfolios(false);
    }
  };

  if (!isOpen || !contract) return null;

  const totalPremium = (Number(contracts) || 0) * (Number(entryPrice) || 0) * 100;
  const isCall = contract.option_type?.toUpperCase() === 'CALL';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPortfolioId) {
      // If no portfolio exists, auto-create a default one
      try {
        setSubmitting(true);
        const newPf = await userPlatformService.createPortfolio('Alpha Fund');
        setPortfolios([newPf]);
        setSelectedPortfolioId(newPf.id);
        await executeTrade(newPf.id);
      } catch (err) {
        setError(err.message || 'Failed to initialize default portfolio');
        setSubmitting(false);
      }
      return;
    }
    await executeTrade(selectedPortfolioId);
  };

  const executeTrade = async (portfolioId) => {
    try {
      setSubmitting(true);
      setError(null);
      await userPlatformService.addPosition(portfolioId, {
        symbol: contract.symbol,
        option_type: contract.option_type,
        strike_price: contract.strike_price,
        expiration_date: contract.expiration_date,
        contracts: Number(contracts),
        entry_price: Number(entryPrice),
        action: action,
        notes: notes || null
      });
      setSuccess(true);
      if (onTradeSuccess) onTradeSuccess();
      setTimeout(() => {
        onClose();
      }, 1400);
    } catch (err) {
      setError(err.message || 'Failed to record option position.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(0, 0, 0, 0.82)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: '#121212',
          border: '1px solid #262626',
          borderRadius: '16px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '18px 22px',
            borderBottom: '1px solid #242424',
            backgroundColor: '#161616'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.98rem', fontWeight: 700, color: '#ffffff' }}>
                Execute Option Trade
              </span>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '4px',
                  backgroundColor: isCall ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: isCall ? '#22c55e' : '#ef4444',
                  border: `1px solid ${isCall ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                }}
              >
                {contract.option_type?.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#888888', marginTop: '3px' }}>
              {contract.symbol} • Strike {formatCurrency(contract.strike_price)} • Exp {contract.expiration_date}
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#888888',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '6px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        {success ? (
          <div style={{ padding: '40px 24px', textAlign: 'center' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                backgroundColor: 'rgba(34, 197, 94, 0.15)',
                color: '#22c55e',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '16px',
                border: '1px solid rgba(34, 197, 94, 0.3)'
              }}
            >
              <Check size={28} />
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', margin: '0 0 6px 0' }}>
              Position Opened Successfully
            </h3>
            <p style={{ fontSize: '0.82rem', color: '#a1a1aa', margin: 0 }}>
              {action} {contracts} contract(s) recorded in your portfolio with real-time mark-to-market.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ padding: '22px' }}>
            {error && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 14px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '8px',
                  color: '#f87171',
                  fontSize: '0.78rem',
                  marginBottom: '16px'
                }}
              >
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            {/* Target Portfolio Selection */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                Target Portfolio
              </label>
              {loadingPortfolios ? (
                <div style={{ fontSize: '0.78rem', color: '#666666' }}>Loading portfolios...</div>
              ) : portfolios.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: '#d4d4d8', padding: '8px 12px', backgroundColor: '#18181b', borderRadius: '8px', border: '1px solid #27272a' }}>
                  A default portfolio (Alpha Fund) will be created automatically.
                </div>
              ) : (
                <select
                  value={selectedPortfolioId}
                  onChange={(e) => setSelectedPortfolioId(Number(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    backgroundColor: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '8px',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                >
                  {portfolios.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Action Segmented Control (BUY vs SELL) */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                Order Direction
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setAction('BUY')}
                  style={{
                    padding: '8px',
                    borderRadius: '8px',
                    border: action === 'BUY' ? '1px solid #ffffff' : '1px solid #27272a',
                    backgroundColor: action === 'BUY' ? '#ffffff' : '#18181b',
                    color: action === 'BUY' ? '#000000' : '#888888',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  BUY (Long Contract)
                </button>
                <button
                  type="button"
                  onClick={() => setAction('SELL')}
                  style={{
                    padding: '8px',
                    borderRadius: '8px',
                    border: action === 'SELL' ? '1px solid #ffffff' : '1px solid #27272a',
                    backgroundColor: action === 'SELL' ? '#ffffff' : '#18181b',
                    color: action === 'SELL' ? '#000000' : '#888888',
                    fontWeight: 700,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  SELL (Short Contract)
                </button>
              </div>
            </div>

            {/* Quantity and Premium Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                  Contracts (x100 Shs)
                </label>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  step="1"
                  value={contracts}
                  onChange={(e) => setContracts(Math.max(1, parseInt(e.target.value) || 1))}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    backgroundColor: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '8px',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#a1a1aa', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '6px' }}>
                  Entry Premium ($)
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(parseFloat(e.target.value) || 0)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    backgroundColor: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '8px',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                  required
                />
              </div>
            </div>

            {/* Total Premium Summary Card */}
            <div
              style={{
                padding: '12px 14px',
                backgroundColor: '#161618',
                borderRadius: '8px',
                border: '1px solid #242428',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', color: '#888888', textTransform: 'uppercase', fontWeight: 600 }}>
                  Total {action === 'BUY' ? 'Capital Outlay' : 'Premium Collected'}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#666666', marginTop: '2px' }}>
                  {contracts} contract{contracts > 1 ? 's' : ''} × {formatCurrency(entryPrice)} × 100
                </div>
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff', fontFamily: 'monospace' }}>
                {formatCurrency(totalPremium)}
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#ffffff',
                color: '#000000',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.7 : 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                transition: 'background-color 0.15s ease'
              }}
            >
              {submitting ? 'Executing Trade...' : `Confirm & Record ${action} Order`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
