import { memo } from 'react';
import { formatVolume } from '@/utils/formatters';
import { Hint } from '@/components/shared';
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
import { LEFT, SVG_H, SVG_W, useStrikeHover, useSvgId } from './chartGeometry';

const BASE = 195;
const UP = 145;
const DOWN = 135;
const FLOOR = 325;
const TALL = 265;

/** Call vs put traded volume by strike. Diverging, or side-by-side for the other layouts. */
function VolumeChart({
  strikes,
  totalStrikes,
  geom,
  currentPrice,
  atmStrike,
  summary,
  maxVol,
  layoutMode,
  onLayoutChange,
  strikeRangeMode,
  onStrikeRangeChange,
  strikeCountSlider,
  onStrikeCountChange,
}) {
  const { step, spotX, labelStride } = geom;
  const { containerRef, svgRef, hover, onMouseMove, onMouseLeave } = useStrikeHover(strikes, step);
  const callGrad = useSvgId('vol-call');
  const putGrad = useSvgId('vol-put');
  const hoveredStrike = hover?.row.strike ?? null;

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="min-w-0">
          <CardTitle>
            <Hint id="volume_profile">Volume by strike</Hint>
          </CardTitle>
          <CardDescription>Contracts traded today. Spikes point to heavy directional flow or hedging.</CardDescription>
        </div>
        <CardAction>
          <Legend>
            <LegendItem swatchClassName="bg-chart-1">
              Calls <span className="font-mono tabular-nums">{formatVolume(summary.total_call_volume)}</span>
            </LegendItem>
            <LegendItem swatchClassName="bg-chart-3">
              Puts <span className="font-mono tabular-nums">{formatVolume(summary.total_put_volume)}</span>
            </LegendItem>
            <LegendLine className="border-info">Spot</LegendLine>
          </Legend>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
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
              <RangeSlider
                className="w-32"
                min={10}
                max={Math.min(60, totalStrikes || 30)}
                step={2}
                value={strikeCountSlider}
                onChange={onStrikeCountChange}
                ariaLabel="Number of strikes"
              />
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
            aria-label="Volume by strike"
          >
            <defs>
              <TokenGradient id={callGrad} color="var(--chart-1)" />
              <TokenGradient id={putGrad} color="var(--chart-3)" />
            </defs>

            {layoutMode === 'diverging' ? (
              <g>
                <GridLine y={BASE} label="0" solid />
                {[0.5, 1].map((pct) => (
                  <GridLine key={`c${pct}`} y={BASE - pct * UP} label={`+${formatVolume(Math.round(maxVol * pct))}`} labelClassName="fill-chart-1" />
                ))}
                {[0.5, 1].map((pct) => (
                  <GridLine key={`p${pct}`} y={BASE + pct * DOWN} label={`-${formatVolume(Math.round(maxVol * pct))}`} labelClassName="fill-chart-3" />
                ))}
                {strikes.map((d, i) => {
                  const cx = LEFT + (i + 0.5) * step;
                  const barW = Math.min(36, Math.max(9, step * 0.68));
                  const barX = cx - barW / 2;
                  const callH = Math.min(UP, ((d.call?.volume || 0) / maxVol) * UP);
                  const putH = Math.min(DOWN, ((d.put?.volume || 0) / maxVol) * DOWN);
                  const isHovered = hoveredStrike === d.strike;
                  return (
                    <g key={d.strike}>
                      {isHovered && <rect x={cx - step / 2} y="25" width={step} height="315" rx="4" className="fill-foreground" fillOpacity="0.05" />}
                      {callH > 0 && <rect x={barX} y={BASE - callH} width={barW} height={callH} fill={`url(#${callGrad})`} rx={Math.min(4, barW / 3)} />}
                      {putH > 0 && <rect x={barX} y={BASE} width={barW} height={putH} fill={`url(#${putGrad})`} rx={Math.min(4, barW / 3)} />}
                    </g>
                  );
                })}
              </g>
            ) : (
              <g>
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <GridLine key={pct} y={FLOOR - pct * TALL} label={formatVolume(Math.round(maxVol * pct))} />
                ))}
                <GridLine y={FLOOR} solid />
                {strikes.map((d, i) => {
                  const cx = LEFT + (i + 0.5) * step;
                  const subW = Math.min(22, Math.max(5, step * 0.42));
                  const gap = 2;
                  const callH = ((d.call?.volume || 0) / maxVol) * TALL;
                  const putH = ((d.put?.volume || 0) / maxVol) * TALL;
                  const isHovered = hoveredStrike === d.strike;
                  return (
                    <g key={d.strike}>
                      {isHovered && <rect x={cx - step / 2} y="30" width={step} height="295" rx="4" className="fill-foreground" fillOpacity="0.05" />}
                      <rect x={cx - subW - gap / 2} y={FLOOR - callH} width={subW} height={callH} fill={`url(#${callGrad})`} rx={Math.min(3, subW / 3)} />
                      <rect x={cx + gap / 2} y={FLOOR - putH} width={subW} height={putH} fill={`url(#${putGrad})`} rx={Math.min(3, subW / 3)} />
                    </g>
                  );
                })}
              </g>
            )}

            {spotX !== null && <VerticalMarker x={spotX} label={`Spot $${currentPrice?.toFixed(2)}`} />}
            <StrikeAxis strikes={strikes} step={step} atmStrike={atmStrike} hoveredStrike={hoveredStrike} labelStride={labelStride} />
          </svg>

          {hover && (
            <ChartTooltip x={hover.x} y={hover.y} flip={hover.flip}>
              <div className="flex flex-col gap-1">
                <div className="mb-0.5 flex items-center justify-between gap-2 border-b pb-1">
                  <span className="font-mono font-semibold tabular-nums">${hover.row.strike}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {hover.row.strike === atmStrike ? 'ATM' : `${(((hover.row.strike - currentPrice) / currentPrice) * 100).toFixed(1)}%`}
                  </span>
                </div>
                <TooltipRow label="Call volume" labelClassName="text-chart-1" value={(hover.row.call?.volume || 0).toLocaleString()} />
                <TooltipRow label="Put volume" labelClassName="text-chart-3" value={(hover.row.put?.volume || 0).toLocaleString()} />
                <TooltipRow
                  label="Open int. C / P"
                  value={`${formatVolume(hover.row.call?.openInterest || 0)} / ${formatVolume(hover.row.put?.openInterest || 0)}`}
                />
              </div>
            </ChartTooltip>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default memo(VolumeChart);
