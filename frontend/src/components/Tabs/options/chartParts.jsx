import { memo } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { AXIS_TEXT, LEFT, RIGHT, SVG_W } from './chartGeometry';

/** Themed floating tooltip, positioned with CSS variables only. */
export function ChartTooltip({ x, y, flip, children, className }) {
  return (
    <div
      role="tooltip"
      className={cn(
        'pointer-events-none absolute top-(--y) left-(--x) z-10 w-60 rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-float',
        flip ? '-translate-x-[calc(100%+12px)]' : 'translate-x-3',
        className
      )}
      style={{ '--x': `${x}px`, '--y': `${Math.max(8, y - 48)}px` }}
    >
      {children}
    </div>
  );
}

export function TooltipRow({ label, value, labelClassName }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn('text-muted-foreground', labelClassName)}>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  );
}

export function LegendItem({ swatchClassName, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-2.5 rounded-[3px]', swatchClassName)} />
      {children}
    </span>
  );
}

export function LegendLine({ className, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('w-4 border-t-2 border-dashed', className)} />
      {children}
    </span>
  );
}

export function Legend({ children }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">{children}</div>;
}

/** Labelled vertical marker with a badge at the top (spot price, current price). */
export const VerticalMarker = memo(function VerticalMarker({
  x,
  label,
  top = 25,
  bottom = 340,
  badgeWidth = 88,
  lineClassName = 'stroke-info',
  badgeClassName = 'fill-info',
  dash = '4 3',
}) {
  return (
    <g>
      <line x1={x} y1={top} x2={x} y2={bottom} className={lineClassName} strokeWidth="1.5" strokeDasharray={dash} />
      {label && (
        <g transform={`translate(${x}, ${top - 11})`}>
          <rect x={-badgeWidth / 2} y="0" width={badgeWidth} height="18" rx="4" className={badgeClassName} />
          <text x="0" y="12.5" textAnchor="middle" className="fill-background font-mono text-[10px] font-semibold">
            {label}
          </text>
        </g>
      )}
    </g>
  );
});

/** X-axis strike labels with stride-based thinning around the ATM strike. */
export const StrikeAxis = memo(function StrikeAxis({ strikes, step, atmStrike, hoveredStrike, labelStride, y = 362, atmCaption = false }) {
  const atmIdx = strikes.findIndex((s) => s.strike === atmStrike);
  const atmCx = atmIdx >= 0 ? LEFT + (atmIdx + 0.5) * step : -999;

  return (
    <g>
      {strikes.map((d, i) => {
        const cx = LEFT + (i + 0.5) * step;
        const isAtm = d.strike === atmStrike;
        const isHovered = hoveredStrike === d.strike;
        const collidesWithAtm = !isAtm && Math.abs(cx - atmCx) < 48;
        const distFromAtm = atmIdx >= 0 ? Math.abs(i - atmIdx) : i;
        const isStrideMatch = distFromAtm % labelStride === 0;
        if (!(isAtm || isHovered || (!collidesWithAtm && isStrideMatch))) return null;

        if (isAtm) {
          return (
            <g key={d.strike}>
              <rect x={cx - 24} y={y - 14} width="48" height="19" rx="4" className="fill-foreground" />
              <text x={cx} y={y} textAnchor="middle" className="fill-background font-mono text-[10px] font-semibold">
                {d.strike}
              </text>
              {atmCaption && (
                <text x={cx} y={y + 16} textAnchor="middle" className="fill-muted-foreground text-[9px] font-semibold">
                  ATM
                </text>
              )}
            </g>
          );
        }
        return (
          <text
            key={d.strike}
            x={cx}
            y={y}
            textAnchor="middle"
            className={cn('font-mono text-[10px]', isHovered ? 'fill-foreground font-semibold' : 'fill-muted-foreground')}
          >
            {d.strike}
          </text>
        );
      })}
    </g>
  );
});

/** Dashed horizontal grid line with a left-side label. */
export function GridLine({ y, label, labelClassName, solid = false }) {
  return (
    <g>
      <line
        x1={LEFT - 10}
        y1={y}
        x2={SVG_W - RIGHT}
        y2={y}
        className={solid ? 'stroke-border' : 'stroke-chart-grid'}
        strokeWidth={solid ? 1.5 : 1}
        strokeDasharray={solid ? undefined : '3 3'}
      />
      {label != null && (
        <text x={LEFT - 14} y={y + 4} textAnchor="end" className={cn(AXIS_TEXT, labelClassName)}>
          {label}
        </text>
      )}
    </g>
  );
}

/** Two-stop vertical gradient from a CSS colour token. */
export function TokenGradient({ id, color }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity="0.95" />
      <stop offset="100%" stopColor={color} stopOpacity="0.7" />
    </linearGradient>
  );
}

/* ── Controls ─────────────────────────────────────────────────────────── */
export function ControlLabel({ children }) {
  return <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{children}</span>;
}

export function LayoutControl({ value, onChange, includeStacked = true }) {
  return (
    <div className="flex items-center gap-2">
      <ControlLabel>Layout</ControlLabel>
      <ToggleGroup type="single" size="xs" value={value} onValueChange={onChange} aria-label="Bar layout">
        <ToggleGroupItem value="diverging">Diverging</ToggleGroupItem>
        <ToggleGroupItem value="side_by_side">Side by side</ToggleGroupItem>
        {includeStacked && <ToggleGroupItem value="stacked">Stacked</ToggleGroupItem>}
      </ToggleGroup>
    </div>
  );
}

export function StrikeScopeControl({ value, onChange, totalStrikes, visibleCount, allowCustom = true }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ControlLabel>Strikes</ControlLabel>
      <ToggleGroup type="single" size="xs" value={value} onValueChange={onChange} aria-label="Strike range">
        <ToggleGroupItem value="tight">±5%</ToggleGroupItem>
        <ToggleGroupItem value="active">±10%</ToggleGroupItem>
        <ToggleGroupItem value="broad">±20%</ToggleGroupItem>
        <ToggleGroupItem value="all">All ({totalStrikes})</ToggleGroupItem>
        {allowCustom && (
          <ToggleGroupItem value="slider">
            <SlidersHorizontal />
            Custom{value === 'slider' ? ` (${visibleCount})` : ''}
          </ToggleGroupItem>
        )}
      </ToggleGroup>
    </div>
  );
}

/** Native range input styled with tokens. Calls onChange with a number. */
export function RangeSlider({ min, max, step = 1, value, onChange, ariaLabel, className }) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(Number(e.target.value))}
      className={cn('h-1.5 w-full cursor-pointer accent-foreground', className)}
    />
  );
}
