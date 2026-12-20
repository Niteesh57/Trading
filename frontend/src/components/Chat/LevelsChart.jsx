import { useEffect, useRef, useState } from 'react';
import { LineSeries } from 'lightweight-charts';
import { ChartLine, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { useLwChart } from '@/components/chart/useLwChart';
import { mainSeriesOptions, mainSeriesType } from '@/components/chart/chartSeries';
import { DrawingsPrimitive } from '@/components/chart/drawings/DrawingsPrimitive';
import { chartPalette } from '@/theme/chartTheme';
import { candleSeconds, mergeDrawings } from '@/lib/drawings';
import { drawingService } from '@/services/drawingService';

/**
 * Price chart on a chat result card with the result's levels drawn on it (AI levels dashed, the user's own solid)
 * and moving-average lines. `highlightId` makes one drawing stand out (the table row under the pointer).
 */
function LevelsCanvas({ data, highlightId }) {
  const ref = useRef(null);
  const primitive = useRef(null);
  const { chart, resolvedTheme } = useLwChart(ref, { height: 300, timeVisible: false });

  useEffect(() => {
    if (!chart || !data?.candles?.length) return undefined;
    const p = chartPalette();
    const series = chart.addSeries(mainSeriesType('candles'), { ...mainSeriesOptions('candles', p), priceLineVisible: false }, 0);
    series.setData(data.candles);
    const lines = (data.lines || []).map((l) => {
      const s = chart.addSeries(LineSeries, { color: l.color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, 0);
      s.setData(l.points.map((pt) => ({ time: pt.time, value: pt.value })));
      return s;
    });
    const prim = new DrawingsPrimitive();
    series.attachPrimitive(prim);
    prim.setState({ drawings: data.drawings || [], secs: candleSeconds(data.candles), palette: p });
    primitive.current = prim;
    chart.timeScale().fitContent();
    return () => {
      try {
        series.detachPrimitive(prim);
        for (const s of lines) chart.removeSeries(s);
        chart.removeSeries(series);
      } catch {
        // chart already removed
      }
      if (primitive.current === prim) primitive.current = null;
    };
  }, [chart, data, resolvedTheme]);

  useEffect(() => {
    primitive.current?.setState({ highlightId });
  }, [highlightId, chart, data, resolvedTheme]);

  return <div ref={ref} className="h-[300px] w-full" />;
}

export function LevelsPanel({ chart: data, highlightId, onOpenSymbol }) {
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(false);
  const symbol = data.symbol;
  const aiIds = new Set(data.ai_drawing_ids || []);
  const aiDrawings = (data.drawings || []).filter((d) => aiIds.has(d.id));

  const addToChart = async () => {
    setSaving(true);
    try {
      const existing = await drawingService.load(symbol);
      const { drawings, added: count } = mergeDrawings(existing, aiDrawings);
      await drawingService.save(symbol, drawings);
      setAdded(true);
      toast.success(count ? `Added ${count} AI drawing${count === 1 ? '' : 's'} to your ${symbol} chart.` : `Your ${symbol} chart already has these levels.`,
        onOpenSymbol ? { action: { label: 'Open chart', onClick: () => onOpenSymbol(symbol) } } : undefined);
    } catch (err) {
      toast.error(`Could not add the levels: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-b">
      <div className="px-2 pt-2">
        <LevelsCanvas data={data} highlightId={highlightId} />
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 text-xs text-muted-foreground">
        {(data.lines || []).map((l) => (
          <span key={l.name} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-(--swatch)" style={{ '--swatch': l.color }} aria-hidden />
            {l.name}
          </span>
        ))}
        {aiDrawings.length > 0 && <span>Dashed lines are found by AI; solid lines are yours. Point at a row to highlight its line.</span>}
        <span className="ml-auto flex gap-2">
          {aiDrawings.length > 0 && (
            <Button type="button" size="xs" variant={added ? 'outline' : 'default'} onClick={addToChart} disabled={saving}>
              <PenLine />{saving ? 'Adding…' : added ? 'Added to chart' : 'Add to my chart'}
            </Button>
          )}
          {onOpenSymbol && (
            <Button type="button" size="xs" variant="outline" onClick={() => onOpenSymbol(symbol)}>
              <ChartLine />Open {symbol} chart
            </Button>
          )}
        </span>
      </div>
    </div>
  );
}
