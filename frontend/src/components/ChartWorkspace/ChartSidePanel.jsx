import { useSyncExternalStore } from 'react';
import { FlaskConical, Plus, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EmptyState, Hint } from '@/components/shared';
import { IndicatorLegendRow, instanceLabel, legendValues } from '@/components/chart/IndicatorLegend';
import StrategyReport from '@/components/chart/StrategyReport';
import { SERIES_TEXT_CLASSES } from '@/components/chart/chartSeries';
import { formatIndicatorValue } from '@/lib/chartData';
import { cn } from '@/lib/utils';
import { formatCurrency, formatLegendDate, formatVolume } from '@/utils/formatters';

/** Tiny external store so crosshair moves re-render only the Data tab, not the whole workspace. */
export function createCrosshairStore() {
  let snapshot = null;
  const listeners = new Set();
  return {
    get: () => snapshot,
    set(next) {
      snapshot = next;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

function DataRow({ label, children, className }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-[12px]">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-mono tabular-nums', className)}>{children}</span>
    </div>
  );
}

function DataTab({ store, candles, results }) {
  const hover = useSyncExternalStore(store.subscribe, store.get, store.get);
  const last = candles[candles.length - 1] || null;
  const bar = hover?.ohlc ? { ...hover.ohlc, volume: hover.volume } : last;
  const time = hover ? hover.time : last?.time;
  if (!bar) return <EmptyState title="No data yet" />;
  const up = bar.close >= bar.open;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col divide-y rounded-lg border px-3">
        <DataRow label={hover ? 'At crosshair' : 'Last candle'}>{formatLegendDate(time)}</DataRow>
        <DataRow label="Open">{formatCurrency(bar.open)}</DataRow>
        <DataRow label="High">{formatCurrency(bar.high)}</DataRow>
        <DataRow label="Low">{formatCurrency(bar.low)}</DataRow>
        <DataRow label="Close" className={up ? 'text-gain' : 'text-loss'}>
          {formatCurrency(bar.close)}
        </DataRow>
        <DataRow label="Volume">{bar.volume ? formatVolume(bar.volume) : '-'}</DataRow>
      </div>
      {results
        .filter((r) => r.inst.visible !== false && !r.error)
        .map((item) => {
          const values = legendValues(item, hover ? (hover.values[item.inst.uid] ?? {}) : null);
          return (
            <div key={item.inst.uid} className="flex flex-col divide-y rounded-lg border px-3">
              <div className="py-1.5 text-[12px] font-semibold">{instanceLabel(item)}</div>
              {values.map((v) => (
                <DataRow key={v.key} label={v.label} className={SERIES_TEXT_CLASSES[v.slot]}>
                  {formatIndicatorValue(v.value)}
                </DataRow>
              ))}
            </div>
          );
        })}
    </div>
  );
}

/**
 * Right-hand panel of the full-screen chart: applied indicators (edit / hide / remove), the strategy report
 * and a data window with the values under the crosshair.
 */
export default function ChartSidePanel({
  tab,
  onTabChange,
  session,
  chart,
  commands,
  crosshairStore,
  selectedTradeId,
  onSelectTrade,
  onOpenIndicators,
  onOpenStrategies,
}) {
  const { actions } = chart;
  return (
    <Tabs value={tab} onValueChange={onTabChange} className="min-h-0 flex-1 gap-0">
      <TabsList variant="line" className="shrink-0 px-2">
        <TabsTrigger value="indicators">Indicators</TabsTrigger>
        <TabsTrigger value="strategy">Strategy</TabsTrigger>
        <TabsTrigger value="data">
          <Hint id="chart_data_panel">Data</Hint>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="indicators" className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="xs" onClick={onOpenIndicators}>
              <Plus />
              Add indicator
            </Button>
            {(chart.instances.length > 0 || chart.strategy) && (
              <Hint id="strategy_reset_all" asChild>
                <Button variant="ghost" size="xs" onClick={commands.resetAll}>
                  <RotateCcw />
                  Reset all
                </Button>
              </Hint>
            )}
          </div>
          {session.results.length === 0 ? (
            <EmptyState title="No indicators" description="Add one to draw it on the chart." />
          ) : (
            session.results.map((item) => (
              <IndicatorLegendRow
                key={item.inst.uid}
                item={item}
                className="border bg-card"
                onToggle={() => actions.toggleIndicatorVisible(item.inst.uid)}
                onRemove={() => actions.removeIndicator(item.inst.uid)}
                onChangeParams={(params) => actions.updateIndicatorParams(item.inst.uid, params)}
              />
            ))
          )}
        </div>
      </TabsContent>

      <TabsContent value="strategy" className="min-h-0 flex-1 overflow-y-auto p-3">
        {session.strategyDef ? (
          <StrategyReport
            strategyDef={session.strategyDef}
            result={session.strategyResult}
            selectedTradeId={selectedTradeId}
            onSelectTrade={onSelectTrade}
            onRemove={commands.removeStrategy}
          />
        ) : (
          <EmptyState
            icon={FlaskConical}
            title="No strategy applied"
            description="Apply one to see buy and sell signals and a backtest."
            action={
              <Button variant="outline" size="sm" onClick={onOpenStrategies}>
                Choose a strategy
              </Button>
            }
          />
        )}
      </TabsContent>

      <TabsContent value="data" className="min-h-0 flex-1 overflow-y-auto p-3">
        <DataTab store={crosshairStore} candles={session.candles} results={session.results} />
      </TabsContent>
    </Tabs>
  );
}
