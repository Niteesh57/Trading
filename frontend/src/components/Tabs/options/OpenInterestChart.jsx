import { memo } from 'react';
import { BarChart2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatVolume } from '@/utils/formatters';
import { Hint } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartTooltip,
  GridLine,
  LayoutControl,
  Legend,
  LegendItem,
  LegendLine,
  RangeSlider,
  StrikeAxis,
  StrikeScopeControl,
  TokenGradient,
  TooltipRow,
  VerticalMarker,
} from './chartParts';
import { AXIS_TEXT, LEFT, RIGHT, SVG_H, SVG_W, useStrikeHover, useSvgId } from './chartGeometry';

const BASE = 195; // zero line for the diverging layout
const UP = 145; // max call bar height
const DOWN = 135; // max put bar height
const FLOOR = 325; // baseline for side-by-side / stacked
const TALL = 265;

/** Call vs put open interest by strike (falls back to volume when OI has not settled). */
function OpenInterestChart({
  strikes,
  totalStrikes,
  geom,
  currentPrice,
  atmStrike,
  maxPain,
  marketStructure,
  hasZeroOI,
  summary,
  selectedExpiration,
  maxOI,
  layoutMode,
  onLayoutChange,
  strikeRangeMode,
  onStrikeRangeChange,
  strikeCountSlider,
  onStrikeCountChange,
  onViewVolume,
}) {
  const { step, spotX, maxPainX, labelStride } = geom;
  const { containerRef, svgRef, hover, onMouseMove, onMouseLeave } = useStrikeHover(strikes, step);
  const callGrad = useSvgId('oi-call');
  const putGrad = useSvgId('oi-put');
  const hoveredStrike = hover?.row.strike ?? null;

  const metric = (c) => (hasZeroOI ? c?.volume || 0 : c?.openInterest || 0);
  const expiry = selectedExpiration || 'the selected expiry';

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="min-w-0">
          <CardTitle>
            <Hint id={hasZeroOI ? 'volume_profile' : 'open_interest'}>{hasZeroOI ? 'Volume by strike' : 'Open interest by strike'}</Hint>
          </CardTitle>
          <CardDescription>
            {hasZeroOI ? `Today's traded contracts for ${expiry}.` : `Open contracts for ${expiry}. Tall bars mark support and resistance.`}
          </CardDescription>
        </div>
        <CardAction>
          <Legend>
            <LegendItem swatchClassName="bg-gain">
              Calls{' '}
              <span className="font-mono tabular-nums">
                {formatVolume(hasZeroOI ? summary.total_call_volume : summary.total_call_open_interest)}
              </span>
            </LegendItem>
            <LegendItem swatchClassName="bg-loss">
              Puts{' '}
              <span className="font-mono tabular-nums">
                {formatVolume(hasZeroOI ? summary.total_put_volume : summary.total_put_open_interest)}
              </span>
            </LegendItem>
            <LegendLine className="border-info">Spot</LegendLine>
            <LegendLine className="border-warn">Max pain</LegendLine>
          </Legend>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {hasZeroOI && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-soft px-3 py-2 text-xs">
            <span>
              <span className="font-medium text-warn">Open interest not settled yet.</span>{' '}
              <span className="text-muted-foreground">
                Daily contracts clear overnight, so bars show volume (
                <span className="font-mono tabular-nums">{formatVolume((summary.total_call_volume || 0) + (summary.total_put_volume || 0))}</span>{' '}
                contracts).
              </span>
            </span>
            <Button size="xs" variant="outline" onClick={onViewVolume}>
              <BarChart2 />
              Volume profile
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <LayoutControl value={layoutMode} onChange={onLayoutChange} />
          <div className="flex flex-wrap items-center gap-3">
            <StrikeScopeControl
              value={strikeRangeMode}
              onChange={onStrikeRangeChange}
              totalStrikes={totalStrikes}
              visibleCount={strikes.length}
            />
            {strikeRangeMode === 'slider' && (
              <div className="flex items-center gap-2">
                <RangeSlider
                  className="w-32"
                  min={10}
                  max={Math.min(60, totalStrikes || 30)}
                  step={2}
                  value={strikeCountSlider}
                  onChange={onStrikeCountChange}
                  ariaLabel="Number of strikes"
                />
                <span className="font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">{strikes.length} strikes</span>
              </div>
            )}
          </div>
        </div>

        <div ref={containerRef} className="relative" onMouseMove={onMouseMove} onMouseLeave={onMouseLeave}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="xMidYMid meet"
            className="block h-[390px] w-full"
            role="img"
            aria-label="Open interest by strike"
          >
            <defs>
              <TokenGradient id={callGrad} color="var(--gain)" />
              <TokenGradient id={putGrad} color="var(--loss)" />
            </defs>

            {layoutMode === 'diverging' && (
              <g>
                <GridLine y={BASE} label="0" solid />
                {[0.5, 1].map((pct) => (
                  <GridLine key={`c${pct}`} y={BASE - pct * UP} label={`+${formatVolume(Math.round(maxOI * pct))}`} labelClassName="fill-gain" />
                ))}
                {[0.5, 1].map((pct) => (
                  <GridLine key={`p${pct}`} y={BASE + pct * DOWN} label={`-${formatVolume(Math.round(maxOI * pct))}`} labelClassName="fill-loss" />
                ))}
                <text x={SVG_W - RIGHT} y="42" textAnchor="end" className="fill-gain text-[10px] font-semibold opacity-70">
                  ▲ Calls · resistance
                </text>
                <text x={SVG_W - RIGHT} y="335" textAnchor="end" className="fill-loss text-[10px] font-semibold opacity-70">
                  ▼ Puts · support
                </text>

                {strikes.map((d, i) => {
                  const cx = LEFT + (i + 0.5) * step;
                  const barW = Math.min(36, Math.max(9, step * 0.68));
                  const barX = cx - barW / 2;
                  const callH = Math.min(UP, (metric(d.call) / maxOI) * UP);
                  const putH = Math.min(DOWN, (metric(d.put) / maxOI) * DOWN);
                  const isHovered = hoveredStrike === d.strike;
                  const op = hoveredStrike == null || isHovered ? 1 : 0.75;
                  return (
                    <g key={d.strike}>
                      {isHovered && <rect x={cx - step / 2} y="25" width={step} height="315" rx="4" className="fill-foreground" fillOpacity="0.05" />}
                      {callH > 0 && (
                        <rect x={barX} y={BASE - callH} width={barW} height={callH} fill={`url(#${callGrad})`} fillOpacity={op} rx={Math.min(4, barW / 3)} />
                      )}
                      {putH > 0 && <rect x={barX} y={BASE} width={barW} height={putH} fill={`url(#${putGrad})`} fillOpacity={op} rx={Math.min(4, barW / 3)} />}
                    </g>
                  );
                })}
              </g>
            )}

            {layoutMode === 'side_by_side' && (
              <g>
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <GridLine key={pct} y={FLOOR - pct * TALL} label={formatVolume(Math.round(maxOI * pct))} />
                ))}
                <GridLine y={FLOOR} solid />
                {strikes.map((d, i) => {
                  const cx = LEFT + (i + 0.5) * step;
                  const subW = Math.min(22, Math.max(5, step * 0.42));
                  const gap = 2;
                  const callH = (metric(d.call) / maxOI) * TALL;
                  const putH = (metric(d.put) / maxOI) * TALL;
                  const isHovered = hoveredStrike === d.strike;
                  const op = hoveredStrike == null || isHovered ? 1 : 0.75;
                  return (
                    <g key={d.strike}>
                      {isHovered && <rect x={cx - step / 2} y="30" width={step} height="295" rx="4" className="fill-foreground" fillOpacity="0.05" />}
                      <rect x={cx - subW - gap / 2} y={FLOOR - callH} width={subW} height={callH} fill={`url(#${callGrad})`} fillOpacity={op} rx={Math.min(3, subW / 3)} />
                      <rect x={cx + gap / 2} y={FLOOR - putH} width={subW} height={putH} fill={`url(#${putGrad})`} fillOpacity={op} rx={Math.min(3, subW / 3)} />
                    </g>
                  );
                })}
              </g>
            )}

            {layoutMode === 'stacked' && (
              <g>
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <GridLine key={pct} y={FLOOR - pct * TALL} label={formatVolume(Math.round(maxOI * 2 * pct))} />
                ))}
                <GridLine y={FLOOR} solid />
                {strikes.map((d, i) => {
                  const cx = LEFT + (i + 0.5) * step;
                  const barW = Math.min(34, Math.max(9, step * 0.7));
                  const barX = cx - barW / 2;
                  const scaleTotal = maxOI * 1.8;
                  const callH = (metric(d.call) / scaleTotal) * TALL;
                  const putH = (metric(d.put) / scaleTotal) * TALL;
                  const isHovered = hoveredStrike === d.strike;
                  return (
                    <g key={d.strike}>
                      {isHovered && <rect x={cx - step / 2} y="30" width={step} height="295" rx="4" className="fill-foreground" fillOpacity="0.05" />}
                      <rect x={barX} y={FLOOR - callH} width={barW} height={callH} fill={`url(#${callGrad})`} />
                      <rect x={barX} y={FLOOR - callH - putH} width={barW} height={putH} fill={`url(#${putGrad})`} rx={Math.min(4, barW / 3)} />
                    </g>
                  );
                })}
              </g>
            )}

            {spotX !== null && <VerticalMarker x={spotX} label={`Spot $${currentPrice?.toFixed(2)}`} />}
            {maxPainX !== null && (
              <line x1={maxPainX} y1="28" x2={maxPainX} y2="340" className="stroke-warn" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.8" />
            )}

            <StrikeAxis strikes={strikes} step={step} atmStrike={atmStrike} hoveredStrike={hoveredStrike} labelStride={labelStride} atmCaption />
            <text x={LEFT - 14} y="362" textAnchor="end" className={AXIS_TEXT}>
              Strike
            </text>
          </svg>

          {hover && (
            <ChartTooltip x={hover.x} y={hover.y} flip={hover.flip}>
              <OiTooltipBody
                row={hover.row}
                currentPrice={currentPrice}
                atmStrike={atmStrike}
                hasZeroOI={hasZeroOI}
                marketStructure={marketStructure}
                maxPain={maxPain}
              />
            </ChartTooltip>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function OiTooltipBody({ row, currentPrice, atmStrike, hasZeroOI, marketStructure, maxPain }) {
  const callM = hasZeroOI ? row.call?.volume || 0 : row.call?.openInterest || 0;
  const putM = hasZeroOI ? row.put?.volume || 0 : row.put?.openInterest || 0;
  const distPct = ((row.strike - currentPrice) / currentPrice) * 100;
  const tag =
    row.strike === atmStrike ? 'ATM' : `${distPct > 0 ? '+' : ''}${distPct.toFixed(1)}% · ${row.strike > currentPrice ? 'OTM call' : 'ITM call'}`;

  return (
    <div className="flex flex-col gap-1">
      <div className="mb-0.5 flex items-center justify-between gap-2 border-b pb-1">
        <span className="font-mono font-semibold tabular-nums">${row.strike}</span>
        <span className={cn('text-[11px]', row.strike >= currentPrice ? 'text-gain' : 'text-loss')}>{tag}</span>
      </div>
      <TooltipRow label={hasZeroOI ? 'Call volume' : 'Call OI'} labelClassName="text-gain" value={callM.toLocaleString()} />
      <TooltipRow label={hasZeroOI ? 'Put volume' : 'Put OI'} labelClassName="text-loss" value={putM.toLocaleString()} />
      <TooltipRow label="P/C ratio" value={(putM / Math.max(1, callM)).toFixed(2)} />
      <TooltipRow label="Volume C / P" value={`${formatVolume(row.call?.volume || 0)} / ${formatVolume(row.put?.volume || 0)}`} />
      {row.strike === marketStructure.callWall && <span className="mt-0.5 font-medium text-gain">Call wall</span>}
      {row.strike === marketStructure.putFloor && <span className="mt-0.5 font-medium text-loss">Put floor</span>}
      {row.strike === maxPain && <span className="mt-0.5 font-medium text-warn">Max pain</span>}
    </div>
  );
}

export default memo(OpenInterestChart);
