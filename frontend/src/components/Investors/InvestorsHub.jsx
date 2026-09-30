import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  ExternalLink,
  Briefcase,
  Building,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ShieldCheck,
  Calendar,
  DollarSign,
  PieChart,
  FileText,
  Clock,
  RefreshCw,
  Sparkles,
  ArrowUpRight,
  Award,
  Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';
import { getInvestors, getInvestorProfile, getInvestorCategories, syncInvestor } from '../../services/api';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';
import InvestorAvatar from './InvestorAvatar';
import { TableSkeleton, GlassSkeleton } from '../ui_layouts/GlassSkeleton';

const FRIENDLY_CATEGORY_LABELS = {
  'All': 'All Profiles',
  'Trump Administration': 'Trump Administration',
  'Trump Family': 'Trump Family',
  'Trump-Linked Company': 'Trump-Linked Cos',
  'Federal Reserve': 'Federal Reserve',
  'Institutional Investor': 'Institutional Investors',
  'Trump Inner Circle': 'Trump Inner Circle',
  'US Politician': 'US Politicians & Congress',
  'Politician': 'US Politicians & Congress',
  'S&P 500 Executive': 'S&P 500 Executives',
  'Corporate Insider': 'Corporate Insiders',
  'White House': 'White House & Gov',
  'Tech Titan': 'Tech Titans & Founders',
  'Superinvestor': 'Superinvestors',
  'Wall Street Leader': 'Wall Street Leaders',
  'Financial Analyst': 'Financial Analysts',
  'Executive': 'Key Executives',
};

const INITIAL_CATEGORIES = [
  { id: 'All', label: 'All Profiles' },
  { id: 'Trump Administration', label: 'Trump Administration' },
  { id: 'Trump Family', label: 'Trump Family' },
  { id: 'Federal Reserve', label: 'Federal Reserve' },
  { id: 'Institutional Investor', label: 'Institutional Investors' },
  { id: 'Trump-Linked Company', label: 'Trump-Linked Cos' },
  { id: 'Politician', label: 'US Politicians & Congress' },
  { id: 'S&P 500 Executive', label: 'S&P 500 Executives' },
  { id: 'Corporate Insider', label: 'Corporate Insiders' },
  { id: 'White House', label: 'White House & Gov' },
  { id: 'Tech Titan', label: 'Tech Titans & Founders' },
  { id: 'Superinvestor', label: 'Superinvestors' },
  { id: 'Wall Street Leader', label: 'Wall Street Leaders' },
];

const PAGE_SIZES = [12, 24, 48];

export default function InvestorsHub({
  selectedInvestorId = null,
  onSelectInvestor,
  onSelectStock,
}) {
  // Discovery State
  const [investors, setInvestors] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [investorTypeFilter, setInvestorTypeFilter] = useState('ALL'); // 'ALL', 'INDIVIDUAL', 'INSTITUTIONAL'
  const [categoriesList, setCategoriesList] = useState(INITIAL_CATEGORIES);

  // Load dynamic categories with profile counts from backend DB
  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await getInvestorCategories();
        if (res?.categories && Array.isArray(res.categories)) {
          const dynamicCats = [
            { id: 'All', label: 'All Profiles', count: res.total_profiles },
            ...res.categories.map((c) => ({
              id: c.category,
              label: FRIENDLY_CATEGORY_LABELS[c.category] || c.category,
              count: c.count,
            })),
          ];
          setCategoriesList(dynamicCats);
        }
      } catch (err) {
        console.warn('Failed to fetch dynamic investor categories:', err);
      }
    }
    loadCategories();
  }, []);
  
  // Pagination State
  const [pageSize, setPageSize] = useState(24);
  const [currentPage, setCurrentPage] = useState(1);

  // Active Detail State
  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailTab, setDetailTab] = useState('holdings'); // 'holdings', 'activity'
  const [holdingsSearch, setHoldingsSearch] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');

  // Debounce search query
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setCurrentPage(1); // Reset to page 1 on new search
    }, 280);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Reset page when category or type changes
  const handleCategoryChange = (cat) => {
    setSelectedCategory((prev) => (prev === cat ? 'All' : cat));
    setCurrentPage(1);
  };

  const handleTypeChange = (type) => {
    setInvestorTypeFilter(type);
    setSelectedCategory('All');
    setCurrentPage(1);
  };

  // 1. Fetch Investor List (Paginated)
  const fetchInvestorsList = useCallback(async () => {
    setLoadingList(true);
    try {
      const offset = (currentPage - 1) * pageSize;
      const res = await getInvestors({
        type: investorTypeFilter === 'ALL' ? null : investorTypeFilter,
        category: selectedCategory === 'All' ? null : selectedCategory,
        query: debouncedQuery,
        limit: pageSize,
        offset,
      });

      setInvestors(res.investors || []);
      setTotalCount(res.total ?? (res.investors?.length || 0));
    } catch (err) {
      console.error('Failed to fetch investors list:', err);
    } finally {
      setLoadingList(false);
    }
  }, [currentPage, pageSize, debouncedQuery, selectedCategory, investorTypeFilter]);

  useEffect(() => {
    fetchInvestorsList();
  }, [fetchInvestorsList]);

  // 2. Fetch Single Investor Detail if selected
  useEffect(() => {
    if (!selectedInvestorId) {
      setDetailData(null);
      return;
    }

    let isMounted = true;
    async function loadDetail() {
      setLoadingDetail(true);
      setSyncMessage('');
      try {
        const res = await getInvestorProfile(selectedInvestorId);
        if (isMounted) {
          setDetailData(res);
        }
      } catch (err) {
        console.error(`Failed to load investor profile for ${selectedInvestorId}:`, err);
      } finally {
        if (isMounted) setLoadingDetail(false);
      }
    }

    loadDetail();
    return () => { isMounted = false; };
  }, [selectedInvestorId]);

  // Handle Sync action
  const handleTriggerSync = async () => {
    if (!selectedInvestorId || isSyncing) return;
    setIsSyncing(true);
    setSyncMessage('Initiated live sync with SEC EDGAR & Wikipedia...');
    try {
      await syncInvestor(selectedInvestorId);
      setTimeout(async () => {
        const refreshed = await getInvestorProfile(selectedInvestorId);
        setDetailData(refreshed);
        setIsSyncing(false);
        setSyncMessage('Profile & holdings synchronized successfully!');
        setTimeout(() => setSyncMessage(''), 4000);
      }, 3500);
    } catch (err) {
      console.error('Sync failed:', err);
      setIsSyncing(false);
      setSyncMessage('Sync request failed. Using cached filings.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  // Filtered holdings list inside detail view
  const filteredHoldings = useMemo(() => {
    if (!detailData?.holdings) return [];
    if (!holdingsSearch.trim()) return detailData.holdings;
    const q = holdingsSearch.toLowerCase().trim();
    return detailData.holdings.filter((h) => 
      (h.symbol || '').toLowerCase().includes(q) ||
      (h.company_name || '').toLowerCase().includes(q)
    );
  }, [detailData?.holdings, holdingsSearch]);

  // =========================================================================
  // VIEW A: DETAIL / PORTFOLIO VIEW
  // =========================================================================
  if (selectedInvestorId && (detailData || loadingDetail)) {
    const profile = detailData?.profile || {};
    const holdings = detailData?.holdings || [];
    const activities = detailData?.recent_activity || [];

    return (
      <div className="tab-content-panel" style={{ paddingBottom: '3rem' }}>
        {/* Top Navigation Strip */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <button
            onClick={() => onSelectInvestor(null)}
            className="breadcrumb-back-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 1rem', fontSize: '0.82rem', fontWeight: 600, background: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '10px', color: 'var(--text-secondary)', cursor: 'pointer', transition: 'all 0.15s' }}
          >
            <ArrowLeft size={16} />
            <span>Back to All Profiles ({totalCount})</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {syncMessage && (
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--primary)' }}>
                {syncMessage}
              </span>
            )}
            <button
              onClick={handleTriggerSync}
              disabled={isSyncing}
              className="timeframe-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', padding: '0.4rem 0.85rem' }}
              title="Refresh holdings from SEC EDGAR & Wikipedia"
            >
              <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
              <span>{isSyncing ? 'Syncing...' : 'Sync EDGAR / Wiki'}</span>
            </button>
          </div>
        </div>

        {/* Loading Skeleton for Detail */}
        {loadingDetail && !detailData ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div className="glass-panel-elevated" style={{ padding: '1.75rem 2rem', display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
              <GlassSkeleton width="68px" height="68px" borderRadius="999px" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                <GlassSkeleton width="240px" height="24px" borderRadius="6px" />
                <GlassSkeleton width="150px" height="14px" borderRadius="4px" />
                <GlassSkeleton width="340px" height="12px" borderRadius="4px" />
              </div>
            </div>
            <TableSkeleton rows={7} cols={5} />
          </div>
        ) : (
          <>
            {/* Investor Hero Profile Card */}
            <div className="glass-panel-elevated" style={{ padding: '1.75rem 2rem', marginBottom: '1.5rem', overflow: 'visible' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.35rem', flex: 1, minWidth: '320px' }}>
                  {/* Photo / Avatar with DJT / Initials fallback */}
                  <InvestorAvatar
                    photoUrl={profile.photo_url}
                    name={profile.name}
                    companySymbol={profile.company_symbol}
                    size={92}
                    borderRadius={20}
                    fontSize="1.75rem"
                  />

                  {/* Profile Metadata */}
                  <div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                      <span className="ios-badge-capsule" style={{ textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: '0.68rem', fontWeight: 700 }}>
                        {profile.category || 'Executive'}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        {profile.investor_type}
                      </span>
                      {profile.cik && (
                        <span style={{ fontSize: '0.7rem', color: '#64748b', background: '#f1f5f9', padding: '2px 8px', borderRadius: '6px', fontFamily: 'var(--font-mono)' }}>
                          CIK: {profile.cik}
                        </span>
                      )}
                    </div>

                    <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em', margin: '0 0 0.35rem 0' }}>
                      {profile.name}
                    </h1>

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.85rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {profile.role && (
                        <span style={{ fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Briefcase size={14} color="#64748b" />
                          {profile.role}
                        </span>
                      )}
                      {profile.organization && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--primary)', fontWeight: 600 }}>
                          <Building size={14} />
                          {profile.organization}
                        </span>
                      )}
                      {profile.company_symbol && (
                        <button
                          onClick={() => onSelectStock && onSelectStock(profile.company_symbol)}
                          className="timeframe-btn"
                          style={{ padding: '2px 8px', fontSize: '0.72rem', fontWeight: 700, borderRadius: '6px' }}
                          title={`Inspect ${profile.company_symbol} in Stock Studio`}
                        >
                          ${profile.company_symbol} <ArrowUpRight size={11} style={{ display: 'inline' }} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Portfolio Value Hero Tile */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ background: 'rgba(248, 250, 252, 0.85)', padding: '0.85rem 1.25rem', borderRadius: '14px', border: '1px solid rgba(226, 232, 240, 0.9)', minWidth: '170px' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Reported Portfolio Value
                    </span>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                      {profile.total_portfolio_value ? formatLargeNumber(profile.total_portfolio_value) : '—'}
                    </div>
                    {profile.portfolio_date && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Filing: {profile.portfolio_date}
                      </span>
                    )}
                  </div>

                  {profile.net_worth_estimate && (
                    <div style={{ background: 'rgba(248, 250, 252, 0.85)', padding: '0.85rem 1.25rem', borderRadius: '14px', border: '1px solid rgba(226, 232, 240, 0.9)', minWidth: '150px' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Estimated Net Worth
                      </span>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--gain-text)', marginTop: '2px' }}>
                        {profile.net_worth_estimate}
                      </div>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        Forbes / Bloomberg
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bio summary */}
              {profile.bio && (
                <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid rgba(226, 232, 240, 0.7)', fontSize: '0.82rem', color: '#475569', lineHeight: 1.55 }}>
                  <p style={{ margin: 0 }}>
                    {profile.bio}
                  </p>
                  {profile.wikipedia_url && (
                    <a
                      href={profile.wikipedia_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--primary)', fontWeight: 600, fontSize: '0.74rem', marginTop: '6px', textDecoration: 'none' }}
                    >
                      <Globe size={12} />
                      Wikipedia Reference & Background
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Sub-Tab Navigation Strip (Holdings vs Activity) */}
            <div className="glass-panel-elevated" style={{ padding: '0.85rem 1.25rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                <div className="timeframe-button-group glass-segmented-control">
                  <button
                    className={`timeframe-btn ${detailTab === 'holdings' ? 'active' : ''}`}
                    onClick={() => setDetailTab('holdings')}
                  >
                    <PieChart size={14} style={{ marginRight: '5px' }} />
                    Portfolio Holdings ({holdings.length})
                  </button>
                  <button
                    className={`timeframe-btn ${detailTab === 'activity' ? 'active' : ''}`}
                    onClick={() => setDetailTab('activity')}
                  >
                    <Clock size={14} style={{ marginRight: '5px' }} />
                    Recent Insider & 13F Activity ({activities.length})
                  </button>
                </div>

                {detailTab === 'holdings' && (
                  <div className="glass-dropdown-search-bar" style={{ width: '220px', margin: 0 }}>
                    <Search size={13} color="#94a3b8" />
                    <input
                      type="text"
                      placeholder="Filter holdings..."
                      value={holdingsSearch}
                      onChange={(e) => setHoldingsSearch(e.target.value)}
                      className="glass-dropdown-search-input"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Sub-Tab 1: Portfolio Holdings Table */}
            {detailTab === 'holdings' && (
              <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden' }}>
                <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
                  {filteredHoldings.length === 0 ? (
                    <div style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No reported holdings found matching your filter.
                    </div>
                  ) : (
                    <table className="styled-data-table">
                      <thead>
                        <tr>
                          <th>Asset / Company</th>
                          <th style={{ textAlign: 'right' }}>Stock Price</th>
                          <th style={{ textAlign: 'right' }}>Reported Shares</th>
                          <th style={{ textAlign: 'right' }}>Market Value (USD)</th>
                          <th style={{ minWidth: '150px' }}>Portfolio Weight</th>
                          <th>Filing / Source</th>
                          <th style={{ textAlign: 'center' }}>Inspect</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredHoldings.map((h, i) => {
                          const totalVal = profile.total_portfolio_value || filteredHoldings.reduce((sum, item) => sum + (item.market_value || 0), 0);
                          const weight = Number(h.portfolio_pct != null ? h.portfolio_pct : (totalVal > 0 && h.market_value ? ((h.market_value / totalVal) * 100) : 0));
                          return (
                            <tr key={h.holding_id || `${h.symbol}-${i}`}>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                  <div style={{ width: '26px', height: '26px', borderRadius: '6px', overflow: 'hidden', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.64rem', fontWeight: 700, color: '#334155', flexShrink: 0, border: '1px solid var(--border-light)' }}>
                                    {h.logo_url ? (
                                      <img
                                        src={h.logo_url}
                                        alt={h.symbol}
                                        referrerPolicy="no-referrer"
                                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                        onError={(e) => {
                                          e.target.style.display = 'none';
                                          if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                                        }}
                                      />
                                    ) : null}
                                    <span style={{ display: h.logo_url ? 'none' : 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>
                                      {h.symbol?.slice(0, 3)}
                                    </span>
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                                      {h.symbol}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                      {h.company_name || h.symbol}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                                {h.current_stock_price ? formatCurrency(h.current_stock_price) : '—'}
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                                {h.shares ? formatLargeNumber(h.shares) : '—'}
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-main)' }}>
                                {h.market_value ? formatLargeNumber(h.market_value) : '—'}
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <div style={{ flex: 1, height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                                    <div
                                      style={{
                                        width: `${Math.min(weight, 100)}%`,
                                        height: '100%',
                                        background: 'linear-gradient(90deg, #3b82f6 0%, #10b981 100%)',
                                        borderRadius: '3px',
                                      }}
                                    />
                                  </div>
                                  <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 600, minWidth: '40px' }}>
                                    {weight.toFixed(1)}%
                                  </span>
                                </div>
                              </td>
                              <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {h.filing_date || h.source || 'SEC 13F / Form 4'}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => onSelectStock && onSelectStock(h.symbol)}
                                  className="timeframe-btn"
                                  style={{ padding: '3px 8px', fontSize: '0.72rem', borderRadius: '6px' }}
                                  title={`Open ${h.symbol} charts and technical analysis`}
                                >
                                  Deep Dive
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}

            {/* Sub-Tab 2: Recent Activity Table */}
            {detailTab === 'activity' && (
              <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden' }}>
                <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
                  {activities.length === 0 ? (
                    <div style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No recent insider transactions or 13F trades logged.
                    </div>
                  ) : (
                    <table className="styled-data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Transaction</th>
                          <th>Symbol</th>
                          <th style={{ textAlign: 'right' }}>Shares</th>
                          <th style={{ textAlign: 'right' }}>Price</th>
                          <th style={{ textAlign: 'right' }}>Value</th>
                          <th>Filing Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activities.map((a, i) => {
                          const isBuy = (a.transaction_type || '').toLowerCase().includes('purchase') || (a.transaction_type || '').includes('P-');
                          const isSell = (a.transaction_type || '').toLowerCase().includes('sale') || (a.transaction_type || '').includes('S-');
                          return (
                            <tr key={a.activity_id || i}>
                              <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                {a.transaction_date || '—'}
                              </td>
                              <td>
                                <span className={`ios-beat-miss-pill ${isBuy ? 'beat' : isSell ? 'miss' : ''}`} style={{ textTransform: 'capitalize' }}>
                                  {a.transaction_type || 'Activity'}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => onSelectStock && onSelectStock(a.symbol)}
                                  style={{ background: 'none', border: 'none', padding: 0, fontWeight: 700, color: 'var(--primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  {a.symbol}
                                </button>
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                                {a.shares ? formatLargeNumber(a.shares) : '—'}
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                                {a.price ? formatCurrency(a.price) : '—'}
                              </td>
                              <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: isBuy ? 'var(--gain-text)' : isSell ? 'var(--loss-text)' : 'inherit' }}>
                                {a.value ? formatLargeNumber(a.value) : '—'}
                              </td>
                              <td style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {a.filing_type || 'Form 4'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW B: INVESTORS DISCOVERY GRID & PAGINATION
  // =========================================================================
  return (
    <div className="tab-content-panel" style={{ paddingBottom: '3.5rem' }}>
      {/* 1. Header Banner & Filter Strip */}
      <div className="glass-panel-elevated" style={{ padding: '1.25rem 1.5rem', marginBottom: '1.25rem', overflow: 'visible' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <IosGlassIcon icon={Users} variant="purple" size={40} />
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em', margin: 0 }}>
                Individual & Institutional Profiles
              </h2>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Track portfolios, Form 4 insider trades, and 13F institutional positions of prominent investors & leaders
              </p>
            </div>
          </div>

          {/* Search bar & Type Toggle */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
            <div className="glass-dropdown-search-bar" style={{ width: '260px', margin: 0 }}>
              <Search size={14} color="#94a3b8" />
              <input
                type="text"
                placeholder="Search investor, org, or ticker..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="glass-dropdown-search-input"
              />
            </div>

            <div className="timeframe-button-group glass-segmented-control">
              <button
                className={`timeframe-btn ${investorTypeFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => handleTypeChange('ALL')}
              >
                All
              </button>
              <button
                className={`timeframe-btn ${investorTypeFilter === 'INDIVIDUAL' ? 'active' : ''}`}
                onClick={() => handleTypeChange('INDIVIDUAL')}
              >
                Individuals
              </button>
              <button
                className={`timeframe-btn ${investorTypeFilter === 'INSTITUTIONAL' ? 'active' : ''}`}
                onClick={() => handleTypeChange('INSTITUTIONAL')}
              >
                Institutions
              </button>
            </div>

            {investorTypeFilter !== 'INDIVIDUAL' && (
              <span className="ios-badge-capsule" style={{ fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                {totalCount} {investorTypeFilter === 'INSTITUTIONAL' ? 'Institutions' : 'Profiles'}
              </span>
            )}
          </div>
        </div>

        {/* Category Pills Bar - Displayed ONLY for 'Individuals', hidden for 'All' and 'Institutions' */}
        {investorTypeFilter === 'INDIVIDUAL' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid rgba(226, 232, 240, 0.7)' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginRight: '4px' }}>
              Category:
            </span>
            {categoriesList.filter((c) => c.id !== 'All').map((cat) => (
              <button
                key={cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                className={`timeframe-btn ${selectedCategory === cat.id ? 'active' : ''}`}
                style={{ fontSize: '0.74rem', padding: '4px 10px', borderRadius: '8px' }}
              >
                {cat.label}
                {cat.count !== undefined && (
                  <span style={{ opacity: 0.65, fontSize: '0.68rem', marginLeft: '4px' }}>
                    ({cat.count})
                  </span>
                )}
              </button>
            ))}

            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => handleCategoryChange('All')}
                style={{
                  fontSize: '0.72rem',
                  padding: '3px 9px',
                  borderRadius: '6px',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#dc2626',
                  cursor: 'pointer',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  marginLeft: '4px'
                }}
                title="Clear selected category"
              >
                ✕ Clear filter
              </button>
            )}

            <span className="ios-badge-capsule" style={{ marginLeft: 'auto' }}>
              {totalCount} {selectedCategory !== 'All' ? 'Matching' : 'Total'} Individuals
            </span>
          </div>
        )}
      </div>

      {/* 2. Grid of Investor Cards with Skeletons */}
      {loadingList ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="glass-panel-elevated" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <GlassSkeleton width="44px" height="44px" borderRadius="999px" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                  <GlassSkeleton width="130px" height="16px" borderRadius="4px" />
                  <GlassSkeleton width="80px" height="12px" borderRadius="4px" />
                </div>
              </div>
              <GlassSkeleton width="100%" height="28px" borderRadius="8px" />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                <GlassSkeleton width="60px" height="14px" borderRadius="4px" />
                <GlassSkeleton width="80px" height="14px" borderRadius="4px" />
              </div>
            </div>
          ))}
        </div>
      ) : investors.length === 0 ? (
        <div className="glass-panel-elevated" style={{ padding: '4rem 2rem', textAlign: 'center' }}>
          <Users size={40} color="#94a3b8" style={{ marginBottom: '1rem' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
            No profiles found
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Try broadening your search term or selecting a different category filter.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.75rem' }}>
          {investors.map((inv, idx) => {
            const hasPhoto = Boolean(inv.photo_url);
            return (
              <motion.div
                key={inv.investor_id || idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, delay: Math.min(idx * 0.015, 0.25) }}
                onClick={() => onSelectInvestor(inv.investor_id)}
                className="stats-card"
                style={{
                  padding: '1.15rem',
                  borderRadius: '16px',
                  background: 'rgba(255, 255, 255, 0.92)',
                  backdropFilter: 'blur(16px)',
                  border: '1px solid rgba(226, 232, 240, 0.9)',
                  boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
                  cursor: 'pointer',
                  transition: 'all 0.18s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  position: 'relative',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
                whileHover={{ y: -4, boxShadow: '0 12px 28px rgba(15, 23, 42, 0.10)', borderColor: 'rgba(59, 130, 246, 0.4)' }}
              >
                <div>
                  {/* Card Header: Avatar & Category/Ticker Pill */}
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '0.85rem' }}>
                    <InvestorAvatar
                      photoUrl={inv.photo_url}
                      name={inv.name}
                      companySymbol={inv.company_symbol}
                      size={54}
                      borderRadius={14}
                      fontSize="1.05rem"
                    />

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                      <span className="ios-badge-capsule" style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        {inv.category || 'Executive'}
                      </span>
                      {inv.company_symbol && (
                        <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--primary)', background: 'rgba(37, 99, 235, 0.08)', padding: '1px 6px', borderRadius: '4px' }}>
                          ${inv.company_symbol}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Investor Name & Role */}
                  <h3 style={{ fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 2px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {inv.name}
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {inv.role || inv.organization || 'Corporate Leader'}
                  </div>

                  {/* Metric Chips */}
                  <div style={{ background: '#f8fafc', padding: '0.55rem 0.75rem', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>Reported Portfolio</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-main)', fontSize: '0.8rem' }}>
                        {inv.total_portfolio_value ? formatLargeNumber(inv.total_portfolio_value) : '—'}
                      </span>
                    </div>

                    {inv.top_holding && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                        <span>Top Holding</span>
                        <span style={{ fontWeight: 700, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                          {inv.top_holding}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer: Holdings Count & Action Hint */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', paddingTop: '0.5rem', borderTop: '1px solid rgba(226, 232, 240, 0.6)' }}>
                  <span>{inv.holdings_count || 0} Holdings</span>
                  <span style={{ color: 'var(--primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                    View Portfolio <ChevronRight size={12} />
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* 3. Pagination Controls (Bottom Bar) */}
      {totalCount > 0 && (
        <div className="glass-panel-elevated" style={{ padding: '0.85rem 1.25rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          {/* Showing X to Y of Z */}
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            Showing{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {Math.min((currentPage - 1) * pageSize + 1, totalCount)}
            </strong>{' '}
            to{' '}
            <strong style={{ color: 'var(--text-main)' }}>
              {Math.min(currentPage * pageSize, totalCount)}
            </strong>{' '}
            of <strong style={{ color: 'var(--text-main)' }}>{totalCount}</strong> Profiles
          </div>

          {/* Page Buttons Strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            {/* First Page */}
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="timeframe-btn"
              style={{ padding: '5px 8px', borderRadius: '6px' }}
              title="First Page"
            >
              <ChevronsLeft size={14} />
            </button>

            {/* Prev Page */}
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="timeframe-btn"
              style={{ padding: '5px 8px', borderRadius: '6px' }}
              title="Previous Page"
            >
              <ChevronLeft size={14} />
            </button>

            {/* Page number buttons */}
            {(() => {
              const pages = [];
              const start = Math.max(1, currentPage - 2);
              const end = Math.min(totalPages, start + 4);
              for (let p = start; p <= end; p++) {
                pages.push(
                  <button
                    key={p}
                    onClick={() => setCurrentPage(p)}
                    className={`timeframe-btn ${currentPage === p ? 'active' : ''}`}
                    style={{ minWidth: '32px', height: '30px', padding: '0 8px', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 700 }}
                  >
                    {p}
                  </button>
                );
              }
              return pages;
            })()}

            {/* Next Page */}
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="timeframe-btn"
              style={{ padding: '5px 8px', borderRadius: '6px' }}
              title="Next Page"
            >
              <ChevronRight size={14} />
            </button>

            {/* Last Page */}
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage >= totalPages}
              className="timeframe-btn"
              style={{ padding: '5px 8px', borderRadius: '6px' }}
              title="Last Page"
            >
              <ChevronsRight size={14} />
            </button>
          </div>

          {/* Page Size Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Per Page:
            </span>
            <div className="timeframe-button-group glass-segmented-control">
              {PAGE_SIZES.map((sz) => (
                <button
                  key={sz}
                  className={`timeframe-btn ${pageSize === sz ? 'active' : ''}`}
                  onClick={() => {
                    setPageSize(sz);
                    setCurrentPage(1);
                  }}
                  style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
