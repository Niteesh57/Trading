import { memo } from 'react';
import { formatCurrency } from '@/utils/formatters';
import { Metric, MetricGrid } from '@/components/shared';

const distance = (level, spot) => {
  if (level == null || !spot) return null;
  const pct = ((level - spot) / spot) * 100;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}% from spot`;
};

/** Spot, call wall, put floor and max pain for the selected expiration. */
function MarketStructureStats({ currentPrice, marketStructure, maxPain }) {
  const vol = marketStructure.isVolumeBased ? ' (vol)' : '';
  return (
    <MetricGrid cols={4}>
      <Metric label="Spot" hint="price" value={formatCurrency(currentPrice)} />
      <Metric
        label={`Call wall${vol}`}
        hint="call_wall"
        valueClassName="text-gain"
        value={marketStructure.callWall != null ? `$${marketStructure.callWall.toFixed(1)}` : null}
        sub={distance(marketStructure.callWall, currentPrice)}
      />
      <Metric
        label={`Put floor${vol}`}
        hint="put_floor"
        valueClassName="text-loss"
        value={marketStructure.putFloor != null ? `$${marketStructure.putFloor.toFixed(1)}` : null}
        sub={distance(marketStructure.putFloor, currentPrice)}
      />
      <Metric
        label={`Max pain${vol}`}
        hint="max_pain"
        valueClassName="text-warn"
        value={maxPain != null ? `$${maxPain.toFixed(1)}` : null}
        sub={distance(maxPain, currentPrice)}
      />
    </MetricGrid>
  );
}

export default memo(MarketStructureStats);
