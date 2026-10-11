import React, { useMemo } from 'react';

// Exact color palette matching Finviz / TradingView Heatmap (Image 3)
export function getSectorColor(pct) {
  if (pct === undefined || pct === null) return '#1e293b';
  if (pct <= -2.0) return '#6b0707'; // Deep dark red (like Industrials -2.37%)
  if (pct <= -1.0) return '#7f1d1d'; // Crimson
  if (pct < -0.3)  return '#5a0d17'; // Dark maroon (like Financial Services -0.85%)
  if (pct < 0)    return '#450a0a'; // Very dark subtle red (like Technology -0.19%)
  if (pct === 0)  return '#1e293b'; // Flat slate
  if (pct < 0.3)  return '#143328'; // Subtle dark green (like Consumer Cyclical +0.02%)
  if (pct < 1.0)  return '#064e3b'; // Forest green (like Healthcare +0.67%)
  if (pct < 2.0)  return '#047857'; // Vibrant emerald (like Utilities +1.55%)
  return '#059669';                 // Strong green
}

export function computeTreemap(items, x, y, w, h) {
  if (!items || items.length === 0) return [];
  if (items.length === 1) {
    return [{ item: items[0], x, y, w, h }];
  }

  const total = items.reduce((sum, it) => sum + (it.total_weight_pct || 1), 0);
  if (total <= 0) return [];

  const half = total / 2.0;
  let accum = 0.0;
  let splitIdx = 1;
  for (let i = 0; i < items.length; i++) {
    accum += (items[i].total_weight_pct || 1);
    if (accum >= half) {
      splitIdx = Math.max(1, i);
      break;
    }
  }

  const group1 = items.slice(0, splitIdx);
  const group2 = items.slice(splitIdx);
  const weight1 = group1.reduce((sum, it) => sum + (it.total_weight_pct || 1), 0);
  const ratio = weight1 / total;

  if (w >= h) {
    const w1 = w * ratio;
    const w2 = w - w1;
    return [
      ...computeTreemap(group1, x, y, w1, h),
      ...computeTreemap(group2, x + w1, y, w2, h),
    ];
  } else {
    const h1 = h * ratio;
    const h2 = h - h1;
    return [
      ...computeTreemap(group1, x, y, w, h1),
      ...computeTreemap(group2, x, y + h1, w, h2),
    ];
  }
}

export default function SectorTreemap({
  sectors = [],
  selectedSector = 'All',
  onSelectSector,
  height = 440,
}) {
  const layout = useMemo(() => {
    if (!sectors || sectors.length === 0) return [];
    // Sort descending by weight
    const sorted = [...sectors].sort((a, b) => (b.total_weight_pct || 0) - (a.total_weight_pct || 0));
    return computeTreemap(sorted, 0, 0, 100, 100);
  }, [sectors]);

  return (
    <div className="sector-treemap-outer">
      <div className="sector-treemap-container" style={{ height }}>
        {layout.map(({ item, x, y, w, h }) => {
          const isSelected = selectedSector === item.sector;
          const color = getSectorColor(item.avg_change_pct);
          const isLarge = w >= 26 && h >= 28;
          const isMedium = !isLarge && w >= 14 && h >= 16;
          const isSmall = !isLarge && !isMedium && (w >= 9 && h >= 12);
          const isTiny = w < 9 || h < 12;
          const chgSign = (item.avg_change_pct || 0) >= 0 ? '+' : '';

          return (
            <div
              key={item.sector}
              className={`treemap-tile ${isSelected ? 'selected' : ''}`}
              style={{
                left: `${x}%`,
                top: `${y}%`,
                width: `${w}%`,
                height: `${h}%`,
                backgroundColor: color,
              }}
              onClick={() => onSelectSector && onSelectSector(isSelected ? 'All' : item.sector)}
              title={`${item.sector} (${item.symbol || ''}): ${chgSign}${(item.avg_change_pct || 0).toFixed(2)}% | Weight: ${(item.total_weight_pct || 0).toFixed(1)}% | Breadth: ${item.gainers || 0}G / ${item.losers || 0}L`}
            >
              <div className="treemap-tile-inner">
                <span
                  className={`treemap-tile-title ${isLarge ? 'large' : ''} ${isMedium ? 'medium' : ''} ${isSmall ? 'small' : ''} ${isTiny ? 'tiny' : ''}`}
                >
                  {item.sector}
                </span>

                {!isTiny && (
                  <span
                    className={`treemap-tile-pct ${isLarge ? 'large' : ''} ${isMedium ? 'medium' : ''} ${isSmall ? 'small' : ''}`}
                  >
                    {chgSign}{(item.avg_change_pct || 0).toFixed(2)}%
                  </span>
                )}

                {(isLarge || isMedium) && item.symbol && (
                  <div className="treemap-tile-meta">
                    <span className="treemap-tile-badge">{item.symbol}</span>
                    {item.total_weight_pct > 0 && (
                      <span className="treemap-tile-weight">{(item.total_weight_pct).toFixed(1)}% wt</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
