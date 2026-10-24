import React, { useRef, useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Play,
  Pause,
  Clock,
  Activity,
  Sparkles,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import { formatCurrency, formatPercent } from '../../utils/formatters';
import IndexVectorLogo from './IndexVectorLogo';
import { IndexRibbonCardSkeleton } from '../ui_layouts/GlassSkeleton';

function RefreshCountdownRing({ autoRefreshEnabled, onRefresh, isOpen, isRefreshing }) {
  const [seconds, setSeconds] = useState(60);

  useEffect(() => {
    if (isRefreshing) {
      setSeconds(60);
    }
  }, [isRefreshing]);

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    let timer = null;

    const startTimer = () => {
      if (timer) return;
      timer = setInterval(() => {
        setSeconds((prev) => {
          if (prev <= 1) {
            onRefresh?.();
            return 60;
          }
          return prev - 1;
        });
      }, 1000);
    };

    const stopTimer = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) stopTimer();
      else startTimer();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (!document.hidden) startTimer();

    return () => {
      stopTimer();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [autoRefreshEnabled, onRefresh]);

  return (
    <div className="refresh-countdown-pill" title="1-minute auto-refresh cycle">
      <div className="refresh-ring-wrapper">
        <svg className="refresh-ring-svg" width="18" height="18" viewBox="0 0 36 36">
          <path
            className="refresh-ring-bg"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            fill="none"
            stroke="#27272a"
            strokeWidth="3.5"
          />
          <path
            className="refresh-ring-progress"
            strokeDasharray={`${((60 - seconds) / 60) * 100}, 100`}
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            fill="none"
            stroke={isOpen ? '#10b981' : '#3b82f6'}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="refresh-seconds-text">
        {autoRefreshEnabled ? `${seconds}s` : 'Paused'}
      </span>
    </div>
  );
}

function TopIndicesBar({
  indices = [],
  marketStatus = null,
  selectedIndex = 'SP500',
  onSelectIndex,
  onRefresh,
  isRefreshing = false,
  autoRefreshEnabled = true,
  onToggleAutoRefresh,
}) {
  const scrollRef = useRef(null);
  const [previousPrices, setPreviousPrices] = useState({});
  const [tickChanges, setTickChanges] = useState({});

  // Detect price tick changes for flash animations
  useEffect(() => {
    if (!indices || indices.length === 0) return;

    const newTicks = {};
    indices.forEach((idx) => {
      const id = idx.index_id;
      const cur = idx.current_price;
      const prev = previousPrices[id];
      if (prev !== undefined && cur !== undefined && cur !== null && prev !== null) {
        if (cur > prev) {
          newTicks[id] = 'up';
        } else if (cur < prev) {
          newTicks[id] = 'down';
        }
      }
    });

    if (Object.keys(newTicks).length > 0) {
      setTickChanges(newTicks);
      const timer = setTimeout(() => {
        setTickChanges({});
      }, 1500);
      return () => clearTimeout(timer);
    }

    // Save previous
    const updated = {};
    indices.forEach((idx) => {
      updated[idx.index_id] = idx.current_price;
    });
    setPreviousPrices(updated);
  }, [indices]);

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const amount = direction === 'left' ? -280 : 280;
      scrollRef.current.scrollBy({ left: amount, behavior: 'smooth' });
    }
  };

  const isOpen = marketStatus?.is_open;
  const marketState = marketStatus?.market_state || 'CLOSED';
  const statusLabel = marketStatus?.status_label || (isOpen ? 'US Market Open' : 'Market Closed');
  const currentTimeEt = marketStatus?.current_time_et || '';

  // Render Mini SVG Sparkline
  const renderSparkline = (points = [], isPositive = true, isSelected = false) => {
    if (!points || points.length < 2) {
      return <div className="indices-sparkline-empty" />;
    }

    const min = Math.min(...points);
    const max = Math.max(...points);
    const range = max - min || 1;
    const width = 84;
    const height = 28;
    const padding = 2;

    const coords = points.map((val, i) => {
      const x = padding + (i / (points.length - 1)) * (width - 2 * padding);
      const y = height - padding - ((val - min) / range) * (height - 2 * padding);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    const polylineStr = coords.join(' ');
    const strokeColor = isSelected ? '#ffffff' : (isPositive ? '#10b981' : '#ef4444');
    const gradId = `sparkline-grad-${isSelected ? 'selected' : (isPositive ? 'up' : 'down')}`;

    // Polygon for gradient fill
    const firstX = padding;
    const lastX = width - padding;
    const bottomY = height;
    const polygonStr = `${coords.join(' ')} ${lastX},${bottomY} ${firstX},${bottomY}`;

    return (
      <svg className="indices-sparkline-svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity={isSelected ? 0.28 : 0.25} />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <polygon points={polygonStr} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylineStr}
        />
      </svg>
    );
  };

  return (
    <div className="top-indices-bar-container">
      {/* 1. Status & Control Banner Strip */}
      <div className="indices-meta-strip">
        <div className="indices-meta-left">
          {/* Market Status Beacon */}
          {isOpen ? (
            <div className="market-beacon-live" title="NYSE and NASDAQ are currently actively trading">
              <span className="beacon-pulse-ring" />
              <span className="beacon-dot" />
              <span className="beacon-text">LIVE</span>
              <span className="beacon-divider">•</span>
              <span className="beacon-label">{statusLabel}</span>
              {currentTimeEt && <span className="beacon-time">({currentTimeEt})</span>}
            </div>
          ) : (
            <div className="market-beacon-closed" title="US Equity exchanges are currently closed">
              <Clock size={13} className="beacon-closed-icon" />
              <span className="beacon-closed-text">{statusLabel}</span>
              {currentTimeEt && <span className="beacon-time">({currentTimeEt})</span>}
            </div>
          )}
        </div>

        {/* 2. Auto-Refresh Controls & Timer */}
        <div className="indices-meta-right">
          <RefreshCountdownRing
            autoRefreshEnabled={autoRefreshEnabled}
            onRefresh={onRefresh}
            isOpen={isOpen}
            isRefreshing={isRefreshing}
          />

          {/* Pause / Resume Button */}
          <button
            type="button"
            className={`refresh-control-btn ${!autoRefreshEnabled ? 'paused' : ''}`}
            onClick={onToggleAutoRefresh}
            title={autoRefreshEnabled ? 'Pause 1-min Auto-Refresh' : 'Resume 1-min Auto-Refresh'}
          >
            {autoRefreshEnabled ? <Pause size={13} /> : <Play size={13} />}
          </button>

          {/* Manual Refresh Now Button */}
          <button
            type="button"
            className={`refresh-control-btn ${isRefreshing ? 'spinning' : ''}`}
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh All Indices Now"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            <span className="refresh-btn-label">Refresh</span>
          </button>
        </div>
      </div>

      {/* 2. Horizontally Scrollable Indices Cards Ribbon */}
      <div className="indices-carousel-wrapper">
        <button
          type="button"
          className="carousel-nav-arrow left"
          onClick={() => handleScroll('left')}
          title="Scroll Left"
        >
          <ChevronLeft size={16} />
        </button>

        <div className="indices-cards-scroll-container" ref={scrollRef}>
          {indices.length === 0 ? (
            Array.from({ length: 6 }).map((_, i) => (
              <IndexRibbonCardSkeleton key={i} />
            ))
          ) : (
            indices.map((idx) => {
              const isSelected = selectedIndex === idx.index_id;
              const pct = idx.price_change_pct || 0;
            const isPositive = pct >= 0;
            const tick = tickChanges[idx.index_id];

            return (
              <div
                key={idx.index_id}
                className={`index-ribbon-card ${isSelected ? 'selected' : ''} ${
                  tick ? `tick-${tick}` : ''
                }`}
                onClick={() => onSelectIndex && onSelectIndex(idx.index_id)}
                title={`Click to inspect ${idx.name} graph, option chain, and constituent breakdown`}
              >
                {/* Top Row: Title, Symbol */}
                <div className="index-card-header">
                  <div className="index-card-title-group">
                    <IndexVectorLogo indexId={idx.index_id} size={20} />
                    <span className="index-short-name">{idx.index_id === 'NASDAQ100' ? 'Nasdaq' : (idx.short_name || idx.name)}</span>
                    <span className="index-symbol-pill">{idx.symbol}</span>
                  </div>
                  {isSelected && <span className="active-glow-dot" title="Active Index View" />}
                </div>

                {/* Middle Row: Price & Movement */}
                <div className="index-card-body">
                  <div className="index-price-group">
                    <span className="index-current-price">
                      {idx.current_price !== null && idx.current_price !== undefined
                        ? idx.current_price.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : '—'}
                    </span>
                    <div className={`index-change-pill ${isPositive ? 'positive' : 'negative'}`}>
                      {isPositive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      <span>
                        {idx.price_change !== null && idx.price_change !== undefined
                          ? (isPositive ? `+${idx.price_change.toFixed(2)}` : idx.price_change.toFixed(2))
                          : '0.00'}{' '}
                        ({isPositive ? `+${pct.toFixed(2)}%` : `${pct.toFixed(2)}%`})
                      </span>
                    </div>
                  </div>

                  {/* Sparkline on Right */}
                  <div className="index-sparkline-box">
                    {renderSparkline(idx.sparkline, isPositive, isSelected)}
                  </div>
                </div>
              </div>
            );
          }))}
        </div>

        <button
          type="button"
          className="carousel-nav-arrow right"
          onClick={() => handleScroll('right')}
          title="Scroll Right"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export default React.memo(TopIndicesBar);
