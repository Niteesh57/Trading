import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Hint } from '@/components/shared';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartTooltip, GridLine, Legend, LegendItem, LegendLine, TooltipRow, VerticalMarker } from './chartParts';
import { LEFT, PLOT_W, SVG_W, toSvgPoint } from './chartGeometry';

const H = 380;
const BOTTOM = 320;
const SPAN = 260;

const validIv = (iv) => typeof iv === 'number' && iv > 0.01 && iv < 3.0;
const pct = (iv) => (iv != null ? `${(iv * 100).toFixed(1)}%` : '—');

/** Implied volatility across strikes for calls and puts. */
function IvSmileChart({ strikes, currentPrice }) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);

  const model = useMemo(() => {
    const validCalls = strikes.filter((d) => validIv(d.call?.impliedVolatility));
    const validPuts = strikes.filter((d) => validIv(d.put?.impliedVolatility));
    const allIVs = [...validCalls.map((d) => d.call.impliedVolatility), ...validPuts.map((d) => d.put.impliedVolatility)];
    const maxIV = Math.max(0.6, ...allIVs);
    const minIV = Math.max(0.05, Math.min(0.2, ...allIVs));
    const minS = strikes[0]?.strike || 1;
    const maxS = strikes[strikes.length - 1]?.strike || 100;
    const getX = (strike) => LEFT + ((strike - minS) / (maxS - minS || 1)) * PLOT_W;
    const getY = (iv) => BOTTOM - ((iv - minIV) / (maxIV - minIV || 1)) * SPAN;
    return {
      validCalls,
      validPuts,
      minIV,
      maxIV,
      minS,
      maxS,
      getX,
      getY,
      callPoints: validCalls.map((d) => `${getX(d.strike)},${getY(d.call.impliedVolatility)}`).join(' '),
      putPoints: validPuts.map((d) => `${getX(d.strike)},${getY(d.put.impliedVolatility)}`).join(' '),
    };
  }, [strikes]);

  const { validCalls, validPuts, minIV, maxIV, minS, maxS, getX, getY, callPoints, putPoints } = model;

  const onMouseMove = useCallback(
    (e) => {
      const p = toSvgPoint(svgRef.current, e.clientX, e.clientY);
      const container = containerRef.current;
      if (!p || !container || !strikes.length) return setHover(null);
      let best = null;
      let bestDist = Infinity;
      for (const d of strikes) {
        if (!validIv(d.call?.impliedVolatility) && !validIv(d.put?.impliedVolatility)) continue;
        const dist = Math.abs(getX(d.strike) - p.x);
        if (dist < bestDist) {
          bestDist = dist;
          best = d;
        }
      }
      if (!best || bestDist > 40) return setHover(null);
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setHover({ row: best, x, y: e.clientY - rect.top, flip: x > rect.width / 2 });
    },
    [strikes, getX]
  );

  const hoveredStrike = hover?.row.strike ?? null;

  return (
    <Card>
      <CardHeader className="flex-wrap">
        <div className="min-w-0">
          <CardTitle>
            <Hint id="iv_smile">Volatility smile</Hint>
          </CardTitle>
          <CardDescription>Higher IV on out-of-the-money puts means more demand for downside protection.</CardDescription>
        </div>
        <CardAction>
          <Legend>
            <LegendItem swatchClassName="bg-chart-1">Call IV</LegendItem>
            <LegendItem swatchClassName="bg-chart-2">Put IV</LegendItem>
            <LegendLine className="border-info">Spot</LegendLine>
          </Legend>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div ref={containerRef} className="relative" onMouseMove={onMouseMove} onMouseLeave={() => setHover(null)}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${H}`}
            preserveAspectRatio="xMidYMid meet"
            className="block h-[380px] w-full"
            role="img"
            aria-label="Implied volatility by strike"
          >
            {[0, 0.25, 0.5, 0.75, 1].map((p) => (
              <GridLine key={p} y={BOTTOM - p * SPAN} label={`${((minIV + p * (maxIV - minIV)) * 100).toFixed(0)}%`} />
            ))}

            {hoveredStrike != null && (
              <line x1={getX(hoveredStrike)} y1="30" x2={getX(hoveredStrike)} y2={BOTTOM} className="stroke-border" strokeWidth="1" />
            )}

            {callPoints && <polyline fill="none" className="stroke-chart-1" strokeWidth="2.5" strokeLinejoin="round" points={callPoints} />}
            {putPoints && <polyline fill="none" className="stroke-chart-2" strokeWidth="2.5" strokeLinejoin="round" points={putPoints} />}

            {validCalls.map((d) => (
              <circle
                key={`c-${d.strike}`}
                cx={getX(d.strike)}
                cy={getY(d.call.impliedVolatility)}
                r={hoveredStrike === d.strike ? 5.5 : 3.5}
                className="fill-chart-1 stroke-card"
                strokeWidth="1.5"
              />
            ))}
            {validPuts.map((d) => (
              <circle
                key={`p-${d.strike}`}
                cx={getX(d.strike)}
                cy={getY(d.put.impliedVolatility)}
                r={hoveredStrike === d.strike ? 5.5 : 3.5}
                className="fill-chart-2 stroke-card"
                strokeWidth="1.5"
              />
            ))}

            {currentPrice >= minS && currentPrice <= maxS && (
              <VerticalMarker x={getX(currentPrice)} top={30} bottom={BOTTOM} badgeWidth={70} label={`$${currentPrice.toFixed(1)}`} />
            )}

            {/* Strike labels: min, mid, max */}
            {[minS, (minS + maxS) / 2, maxS].map((s, i) => (
              <text
                key={i}
                x={getX(s)}
                y={BOTTOM + 22}
                textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
                className="fill-muted-foreground font-mono text-[10px]"
              >
                {+s.toFixed(1)}
              </text>
            ))}
          </svg>

          {hover && (
            <ChartTooltip x={hover.x} y={hover.y} flip={hover.flip} className="w-44">
              <div className="flex flex-col gap-1">
                <div className="mb-0.5 border-b pb-1 font-mono font-semibold tabular-nums">${hover.row.strike}</div>
                <TooltipRow label="Call IV" labelClassName="text-chart-1" value={pct(validIv(hover.row.call?.impliedVolatility) ? hover.row.call.impliedVolatility : null)} />
                <TooltipRow label="Put IV" labelClassName="text-chart-2" value={pct(validIv(hover.row.put?.impliedVolatility) ? hover.row.put.impliedVolatility : null)} />
              </div>
            </ChartTooltip>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default memo(IvSmileChart);
