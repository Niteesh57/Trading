import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { Hint, Metric, MetricGrid } from '@/components/shared';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { STRATEGIES } from './analytics';
import { ControlLabel, GridLine, RangeSlider, VerticalMarker } from './chartParts';
import { LEFT, PLOT_W, SVG_W, useSvgId } from './chartGeometry';

const H = 380;
const TOP = 40;
const BOTTOM = 320;
const SPAN = 260;

/** Expiration P&L for a preset strategy, with target-price and contract-count sliders. */
function PayoffSimulator({
  payoff,
  currentPrice,
  selectedExpiration,
  strategy,
  onStrategyChange,
  qty,
  onQtyChange,
  target,
  onTargetChange,
}) {
  const clipAbove = useSvgId('pnl-above');
  const clipBelow = useSvgId('pnl-below');
  const current = STRATEGIES.find((s) => s.id === strategy);

  const chart = useMemo(() => {
    const pts = payoff.points;
    if (!pts.length) return null;
    const pnls = pts.map((p) => p.pnl);
    const maxPnl = Math.max(100, ...pnls);
    const minPnl = Math.min(-100, ...pnls);
    const pnlRange = maxPnl - minPnl || 1;
    const priceRange = payoff.maxP - payoff.minP || 1;
    const getX = (p) => LEFT + ((p - payoff.minP) / priceRange) * PLOT_W;
    const getY = (v) => BOTTOM - ((v - minPnl) / pnlRange) * SPAN;
    const line = pts.map((p) => `${getX(p.price)},${getY(p.pnl)}`).join(' ');
    const zeroY = getY(0);
    const first = getX(pts[0].price);
    const last = getX(pts[pts.length - 1].price);
    const area = `${first},${zeroY} ${line} ${last},${zeroY}`;
    return { maxPnl, minPnl, getX, getY, line, area, zeroY };
  }, [payoff]);

  const targetPct = ((target - currentPrice) / currentPrice) * 100;
  const sliderMin = +(currentPrice * 0.75).toFixed(0);
  const sliderMax = +(currentPrice * 1.25).toFixed(0);

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="min-w-0">
          <CardTitle>
            <Hint id="payoff">Strategy payoff</Hint>
          </CardTitle>
          <CardDescription>
            {current?.desc} P&L at {selectedExpiration || 'expiration'}.
          </CardDescription>
        </div>
        <CardAction>
          <Select value={strategy} onValueChange={onStrategyChange}>
            <SelectTrigger size="sm" className="min-w-52" aria-label="Strategy">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STRATEGIES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                  <span className="ml-2 text-[11px] text-muted-foreground">{s.sentiment}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <MetricGrid cols={5}>
          <Metric
            label="Max profit"
            hint="max_profit"
            tone={1}
            value={typeof payoff.maxProfit === 'number' ? formatCurrency(payoff.maxProfit) : payoff.maxProfit}
          />
          <Metric label="Max loss" hint="max_loss" tone={-1} value={formatCurrency(payoff.maxLoss)} />
          <Metric
            label="Breakeven"
            hint="breakeven"
            value={payoff.breakevens.length ? payoff.breakevens.map((b) => `$${b}`).join(' · ') : '—'}
          />
          <Metric label="Net premium" hint="net_premium" value={formatCurrency(payoff.netCost)} />
          <Metric
            label={`P&L at $${target.toFixed(2)}`}
            hint="pnl_target"
            tone={payoff.currentPnl}
            value={`${payoff.currentPnl >= 0 ? '+' : ''}${formatCurrency(payoff.currentPnl)}`}
          />
        </MetricGrid>

        {chart && (
          <svg viewBox={`0 0 ${SVG_W} ${H}`} preserveAspectRatio="xMidYMid meet" className="block h-[380px] w-full" role="img" aria-label="Payoff at expiration">
            <defs>
              <clipPath id={clipAbove}>
                <rect x="0" y="0" width={SVG_W} height={chart.zeroY} />
              </clipPath>
              <clipPath id={clipBelow}>
                <rect x="0" y={chart.zeroY} width={SVG_W} height={H - chart.zeroY} />
              </clipPath>
            </defs>

            <GridLine y={TOP} label={`+${formatCurrency(chart.maxPnl)}`} labelClassName="fill-gain" />
            <GridLine y={BOTTOM} label={formatCurrency(chart.minPnl)} labelClassName="fill-loss" />

            <polygon points={chart.area} className="fill-gain" fillOpacity="0.1" clipPath={`url(#${clipAbove})`} />
            <polygon points={chart.area} className="fill-loss" fillOpacity="0.1" clipPath={`url(#${clipBelow})`} />

            <line x1={LEFT - 10} y1={chart.zeroY} x2={SVG_W - 32} y2={chart.zeroY} className="stroke-muted-foreground" strokeWidth="1" strokeDasharray="5 3" />
            <text x={LEFT - 14} y={chart.zeroY + 4} textAnchor="end" className="fill-muted-foreground font-mono text-[10px]">
              $0
            </text>

            <polyline fill="none" className="stroke-foreground" strokeWidth="2.5" strokeLinejoin="round" points={chart.line} />

            {payoff.breakevens.map((be, idx) => {
              if (be < payoff.minP || be > payoff.maxP) return null;
              const x = chart.getX(be);
              return (
                <g key={idx}>
                  <line x1={x} y1="30" x2={x} y2={BOTTOM} className="stroke-muted-foreground" strokeWidth="1" strokeDasharray="3 3" />
                  <g transform={`translate(${x}, ${BOTTOM + 8})`}>
                    <rect x="-32" y="0" width="64" height="18" rx="4" className="fill-muted stroke-border" />
                    <text x="0" y="12.5" textAnchor="middle" className="fill-foreground font-mono text-[9.5px] font-semibold">
                      BE ${be}
                    </text>
                  </g>
                </g>
              );
            })}

            <VerticalMarker x={chart.getX(currentPrice)} top={30} bottom={BOTTOM} badgeWidth={96} dash="2 2" label={`Spot $${currentPrice.toFixed(2)}`} />

            <circle
              cx={chart.getX(target)}
              cy={chart.getY(payoff.currentPnl)}
              r="6"
              className={cn('stroke-card', payoff.currentPnl >= 0 ? 'fill-gain' : 'fill-loss')}
              strokeWidth="2.5"
            />
          </svg>
        )}

        <div className="grid gap-6 border-t pt-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <ControlLabel>Target price at expiration</ControlLabel>
              <span className="font-mono text-[13px] font-medium tabular-nums">
                ${target.toFixed(2)} <span className={cn('text-xs', targetPct >= 0 ? 'text-gain' : 'text-loss')}>({targetPct.toFixed(1)}%)</span>
              </span>
            </div>
            <RangeSlider min={sliderMin} max={sliderMax} step={0.5} value={target} onChange={onTargetChange} ariaLabel="Target price at expiration" />
            <div className="flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>${(currentPrice * 0.75).toFixed(0)} (−25%)</span>
              <span>Spot ${currentPrice.toFixed(0)}</span>
              <span>${(currentPrice * 1.25).toFixed(0)} (+25%)</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <ControlLabel>Contracts</ControlLabel>
              <span className="font-mono text-[13px] font-medium tabular-nums">
                {qty} <span className="text-xs text-muted-foreground">({qty * 100} shares)</span>
              </span>
            </div>
            <RangeSlider min={1} max={25} step={1} value={qty} onChange={onQtyChange} ariaLabel="Number of contracts" />
            <div className="flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>1</span>
              <span>10</span>
              <span>25</span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default memo(PayoffSimulator);
