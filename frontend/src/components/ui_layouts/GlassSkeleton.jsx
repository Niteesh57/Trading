import React from 'react';

/**
 * Primitive Glass Skeleton block with luminous shimmer wave
 */
export function GlassSkeleton({
  width = '100%',
  height = '16px',
  borderRadius = 'var(--g-r-xs)',
  style = {},
  className = '',
}) {
  return (
    <div
      className={`glass-skeleton-shimmer ${className}`}
      style={{
        width,
        height,
        borderRadius,
        ...style,
      }}
    />
  );
}

/**
 * Full StockHero Skeleton mirroring the balanced 3-column layout
 */
export function StockHeroSkeleton() {
  return (
    <div className="modern-stock-hero glass-panel-elevated glass-skeleton-card-wrap">
      {/* Top Banner 3-Column Skeleton */}
      <div className="hero-top-row">
        {/* Left Column: Avatar & Meta */}
        <div className="hero-identity-group" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <GlassSkeleton width="60px" height="60px" borderRadius="16px" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <GlassSkeleton width="110px" height="34px" borderRadius="8px" />
              <GlassSkeleton width="48px" height="22px" borderRadius="6px" />
              <GlassSkeleton width="75px" height="22px" borderRadius="6px" />
            </div>
            <GlassSkeleton width="220px" height="18px" borderRadius="6px" />
            <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
              <GlassSkeleton width="80px" height="22px" borderRadius="12px" />
              <GlassSkeleton width="120px" height="22px" borderRadius="12px" />
            </div>
          </div>
        </div>

        {/* Center Column: 52-Week Range Module */}
        <div className="hero-center-range-module" style={{ display: 'flex', justifyContent: 'center' }}>
          <div
            className="hero-range-glass-card"
            style={{
              width: '100%',
              maxWidth: '380px',
              padding: '0.85rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <GlassSkeleton width="130px" height="12px" borderRadius="4px" />
              <GlassSkeleton width="60px" height="14px" borderRadius="8px" />
            </div>
            <GlassSkeleton width="100%" height="6px" borderRadius="999px" />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <GlassSkeleton width="55px" height="11px" borderRadius="4px" />
              <GlassSkeleton width="75px" height="11px" borderRadius="4px" />
              <GlassSkeleton width="55px" height="11px" borderRadius="4px" />
            </div>
          </div>
        </div>

        {/* Right Column: Pricing & Change */}
        <div className="hero-pricing-column" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <GlassSkeleton width="100px" height="11px" borderRadius="4px" />
          <GlassSkeleton width="150px" height="42px" borderRadius="10px" />
          <GlassSkeleton width="120px" height="26px" borderRadius="8px" />
        </div>
      </div>

      {/* Bottom Metrics Grid Skeleton: 5 Cards */}
      <div className="hero-metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1.75rem' }}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <div
            key={idx}
            className="pulse-metric-card"
            style={{
              padding: '1.15rem 1.35rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <GlassSkeleton width="110px" height="12px" borderRadius="4px" />
              <GlassSkeleton width="34px" height="34px" borderRadius="10px" />
            </div>
            <GlassSkeleton width="85px" height="28px" borderRadius="6px" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Chart Skeleton matching TradingChart toolbar + canvas + indicators
 */
export function ChartSkeleton() {
  return (
    <div className="chart-card glass-skeleton-card-wrap">
      {/* Toolbar Shimmer */}
      <div className="chart-toolbar" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.85rem 1.25rem' }}>
        {/* Timeframe switch skeleton */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--g-surface-nested)', padding: '4px', borderRadius: '12px' }}>
          {['1D', '5D', '1M', '3M', '6M', '1Y', '2Y', '5Y', 'MAX'].map((label, i) => (
            <GlassSkeleton key={i} width="32px" height="26px" borderRadius="8px" />
          ))}
        </div>

        {/* Candles / Line toggle skeleton */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', background: 'var(--g-surface-nested)', padding: '4px', borderRadius: '12px' }}>
          <GlassSkeleton width="58px" height="26px" borderRadius="8px" />
          <GlassSkeleton width="48px" height="26px" borderRadius="8px" />
        </div>

        {/* Indicators button skeleton */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GlassSkeleton width="115px" height="32px" borderRadius="18px" />
          <GlassSkeleton width="70px" height="28px" borderRadius="8px" />
        </div>
      </div>

      {/* Chart Canvas Shimmer Viewport */}
      <div className="chart-viewport" style={{ position: 'relative', height: '450px', background: 'rgba(255, 255, 255, 0.40)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '1.5rem 1.5rem 0.75rem 1.5rem' }}>
        {/* Top OHLC legend shimmer */}
        <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
          <GlassSkeleton width="80px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="60px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="60px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="60px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="70px" height="14px" borderRadius="4px" />
        </div>

        {/* Simulated candle bars wave */}
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', height: '320px', gap: '6px', opacity: 0.6 }}>
          {Array.from({ length: 42 }).map((_, i) => {
            const h = 40 + Math.sin(i * 0.35) * 80 + (i % 7) * 20;
            return (
              <GlassSkeleton
                key={i}
                width="100%"
                height={`${Math.max(25, h)}px`}
                borderRadius="3px"
                style={{ flex: 1, minWidth: '4px', maxWidth: '14px' }}
              />
            );
          })}
        </div>

        {/* Bottom time-axis labels shimmer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid rgba(226, 232, 240, 0.6)' }}>
          {Array.from({ length: 7 }).map((_, i) => (
            <GlassSkeleton key={i} width="46px" height="12px" borderRadius="4px" />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Table Skeleton for Financials, Options, Holders, Constituents
 */
export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="glass-panel-elevated glass-skeleton-card-wrap" style={{ padding: '0', overflow: 'hidden' }}>
      {/* Table Header Shimmer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem', background: 'var(--g-surface-tint)', borderBottom: '1px solid rgba(226, 232, 240, 0.7)' }}>
        {Array.from({ length: cols }).map((_, i) => (
          <GlassSkeleton key={i} width={i === 0 ? '160px' : '90px'} height="14px" borderRadius="4px" />
        ))}
      </div>

      {/* Table Body Shimmer Rows */}
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '0.95rem 1.25rem',
            borderBottom: r < rows - 1 ? '1px solid rgba(226, 232, 240, 0.45)' : 'none',
          }}
        >
          {Array.from({ length: cols }).map((_, c) => (
            <GlassSkeleton
              key={c}
              width={c === 0 ? '140px' : c % 2 === 0 ? '75px' : '95px'}
              height="14px"
              borderRadius="4px"
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Bento Stock Card Skeleton for UniverseGrid
 */
export function BentoStockCardSkeleton() {
  return (
    <div
      className="glass-bento-stock-card glass-skeleton-card-wrap"
      style={{
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        minHeight: '148px',
      }}
    >
      {/* Top: Avatar + Ticker */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GlassSkeleton width="34px" height="34px" borderRadius="10px" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <GlassSkeleton width="50px" height="15px" borderRadius="4px" />
            <GlassSkeleton width="70px" height="11px" borderRadius="4px" />
          </div>
        </div>
        <GlassSkeleton width="52px" height="18px" borderRadius="10px" />
      </div>

      {/* Mid: Sparkline wave */}
      <div style={{ margin: '10px 0' }}>
        <GlassSkeleton width="100%" height="28px" borderRadius="6px" />
      </div>

      {/* Bottom: Price & Change */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <GlassSkeleton width="65px" height="18px" borderRadius="4px" />
        <GlassSkeleton width="48px" height="16px" borderRadius="8px" />
      </div>
    </div>
  );
}

/**
 * Carousel Ribbon Card Skeleton for TopIndicesBar
 */
export function IndexRibbonCardSkeleton() {
  return (
    <div
      className="index-ribbon-card glass-skeleton-card-wrap"
      style={{
        minWidth: '215px',
        padding: '1rem 1.35rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <GlassSkeleton width="22px" height="22px" borderRadius="6px" />
        <GlassSkeleton width="85px" height="14px" borderRadius="4px" />
        <GlassSkeleton width="40px" height="14px" borderRadius="4px" />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <GlassSkeleton width="85px" height="24px" borderRadius="6px" />
        <GlassSkeleton width="50px" height="20px" borderRadius="6px" />
      </div>
    </div>
  );
}

/**
 * News Tab Card Skeleton
 */
export function NewsCardSkeleton() {
  return (
    <div
      className="news-card-item glass-skeleton-card-wrap"
      style={{
        padding: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        borderRadius: 'var(--g-r-md)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <GlassSkeleton width="75px" height="16px" borderRadius="6px" />
        <GlassSkeleton width="60px" height="12px" borderRadius="4px" />
      </div>
      <GlassSkeleton width="92%" height="18px" borderRadius="4px" />
      <GlassSkeleton width="70%" height="18px" borderRadius="4px" />
      <GlassSkeleton width="100%" height="12px" borderRadius="4px" style={{ marginTop: '4px' }} />
    </div>
  );
}

/**
 * Analyst Tab Skeleton
 */
export function AnalystsTabSkeleton() {
  return (
    <div className="tab-content-panel glass-skeleton-card-wrap" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Target Gauge Card Skeleton */}
      <div className="stats-card" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <GlassSkeleton width="22px" height="22px" borderRadius="6px" />
          <GlassSkeleton width="220px" height="18px" borderRadius="4px" />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '0.5rem' }}>
          <div>
            <GlassSkeleton width="140px" height="12px" borderRadius="4px" style={{ marginBottom: '6px' }} />
            <GlassSkeleton width="110px" height="32px" borderRadius="6px" />
          </div>
          <GlassSkeleton width="90px" height="26px" borderRadius="12px" />
        </div>
        <GlassSkeleton width="100%" height="10px" borderRadius="999px" style={{ margin: '1rem 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <GlassSkeleton width="70px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="70px" height="14px" borderRadius="4px" />
          <GlassSkeleton width="70px" height="14px" borderRadius="4px" />
        </div>
      </div>

      {/* Upgrades & Downgrades Table Skeleton */}
      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}

/**
 * Sidebar Stock/Investor Row Skeleton
 */
export function SidebarRowSkeleton() {
  return (
    <div
      className="sidebar-stock-row glass-skeleton-card-wrap"
      style={{
        padding: '8px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
        <GlassSkeleton width="28px" height="28px" borderRadius="8px" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
          <GlassSkeleton width="45%" height="13px" borderRadius="4px" />
          <GlassSkeleton width="70%" height="10px" borderRadius="3px" />
        </div>
      </div>
      <GlassSkeleton width="48px" height="18px" borderRadius="6px" />
    </div>
  );
}

/**
 * Index Studio Hero Skeleton
 */
export function IndexStudioSkeleton() {
  return (
    <div className="index-studio-container glass-skeleton-card-wrap" style={{ display: 'flex', flexDirection: 'column', gap: '1.85rem' }}>
      {/* Index Hero Banner */}
      <div className="index-hero-banner glass-panel-elevated" style={{ padding: '1.85rem 2.4rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginBottom: '1.5rem' }}>
          <GlassSkeleton width="56px" height="56px" borderRadius="16px" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <GlassSkeleton width="180px" height="30px" borderRadius="6px" />
              <GlassSkeleton width="60px" height="22px" borderRadius="6px" />
              <GlassSkeleton width="130px" height="22px" borderRadius="6px" />
            </div>
            <GlassSkeleton width="340px" height="14px" borderRadius="4px" />
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <GlassSkeleton width="140px" height="42px" borderRadius="8px" />
          <GlassSkeleton width="110px" height="28px" borderRadius="8px" />
        </div>
      </div>

      {/* Breadth card skeleton */}
      <div className="index-breadth-card glass-panel-elevated" style={{ padding: '1.25rem 1.6rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <GlassSkeleton width="220px" height="16px" borderRadius="4px" />
          <GlassSkeleton width="100px" height="16px" borderRadius="4px" />
        </div>
        <GlassSkeleton width="100%" height="8px" borderRadius="999px" />
      </div>

      {/* Chart Skeleton */}
      <ChartSkeleton />
    </div>
  );
}

/**
 * Estimates Tab Skeleton
 */
export function EstimatesTabSkeleton() {
  return (
    <div className="tab-content-panel glass-skeleton-card-wrap" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* 4 Top KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="stats-card" style={{ padding: '1.25rem' }}>
            <GlassSkeleton width="110px" height="13px" borderRadius="4px" style={{ marginBottom: '8px' }} />
            <GlassSkeleton width="85px" height="28px" borderRadius="6px" style={{ marginBottom: '6px' }} />
            <GlassSkeleton width="140px" height="12px" borderRadius="4px" />
          </div>
        ))}
      </div>

      {/* Main Table Skeleton */}
      <div className="stats-card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <GlassSkeleton width="220px" height="18px" borderRadius="6px" />
          <GlassSkeleton width="90px" height="18px" borderRadius="6px" />
        </div>
        <TableSkeleton rows={5} cols={6} />
      </div>

      {/* 2 Side-by-Side Panels */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        <div className="stats-card" style={{ padding: '1.5rem' }}>
          <GlassSkeleton width="180px" height="18px" borderRadius="6px" style={{ marginBottom: '1.25rem' }} />
          <TableSkeleton rows={4} cols={5} />
        </div>
        <div className="stats-card" style={{ padding: '1.5rem' }}>
          <GlassSkeleton width="180px" height="18px" borderRadius="6px" style={{ marginBottom: '1.25rem' }} />
          <TableSkeleton rows={4} cols={4} />
        </div>
      </div>
    </div>
  );
}

