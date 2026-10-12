import React from 'react';
import { Chip } from '@mui/material';
import { CardSpotlight } from './ui_layouts/CardSpotlight';
import { AvatarLogo } from './untitledui/AvatarLogo';
import { formatCurrency, formatPercent } from '../utils/formatters';

function StockSquareCard({
  stock,
  isSelected = false,
  showPrice = false,
  onClick,
}) {
  const symbol = stock.symbol || '';
  const companyName = stock.company_name || stock.name || symbol;
  const sector = stock.sector;
  const tier = stock.market_cap_tier;
  const price = stock.current_price;
  const changePct = stock.price_change_pct;
  const isPositive = (changePct || 0) >= 0;

  return (
    <CardSpotlight
      className={`glass-bento-stock-card ${isSelected ? 'selected' : ''}`}
      onClick={() => onClick && onClick(symbol)}
      spotlightColor="rgba(255, 255, 255, 0.08)"
      borderColor={isSelected ? '#ffffff' : 'rgba(255, 255, 255, 0.08)'}
    >
      {/* Top row: Company Logo & Tier Badge (No overlapping button!) */}
      <div className="bento-card-top">
        <AvatarLogo
          src={stock.logo_url}
          alt={companyName}
          symbol={symbol}
          size={44}
          borderRadius={10}
        />

        {tier && (
          <span className="bento-glass-tier-pill">
            {tier}
          </span>
        )}
      </div>

      {/* Symbol & Company Name */}
      <div className="bento-card-info">
        <div className="bento-symbol">{symbol}</div>
        <div className="bento-company-name" title={companyName}>
          {companyName}
        </div>
      </div>

      {/* Bottom Area: Sector and/or Price (No text collisions) */}
      <div className="bento-card-footer-clean">
        {showPrice && price !== undefined && price !== null ? (
          <div className="bento-price-row-full">
            <span className="bento-price-val">{formatCurrency(price)}</span>
            {changePct !== null && changePct !== undefined && (
              <span className={`bento-change-tag ${isPositive ? 'positive' : 'negative'}`}>
                {isPositive ? '+' : ''}{formatPercent(changePct)}
              </span>
            )}
          </div>
        ) : (
          <div className="bento-sector-row-full">
            <span className="bento-sector-glass-pill" title={sector || 'US Equity'}>
              {sector && sector !== 'N/A' ? sector : 'US Equity'}
            </span>
          </div>
        )}
      </div>
    </CardSpotlight>
  );
}

export default React.memo(StockSquareCard);
