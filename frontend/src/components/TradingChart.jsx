import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FlaskConical, Maximize2, RotateCw, SlidersHorizontal } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Hint, SkeletonChart } from '@/components/shared';
import { PeriodSelector, IntervalSelector, CandleStyleSelector } from '@/components/shared/ChartControls';
import { getPeriodRule } from '@/lib/chartIntervals';
import { tradeFocusRange } from '@/lib/chartData';
import { nearestValidCombo } from '@/lib/timeframes';
import { useChartSession } from '@/hooks/useChartSession';
import { useChartCommands, useLiveStreamStatus, useTimeframeGuard } from '@/hooks/useChartControls';
import { useChartCompare } from '@/hooks/useCompare';
import ChartCanvas from './chart/ChartCanvas';
import CompareControl from './chart/CompareControl';
import StrategyReport from './chart/StrategyReport';
import { DataSourceLabel, RestrictionNotice, StrategyBadge } from './chart/ChartStatus';

/**
 * Inline chart card (stock page, index page). Settings (indicator instances, strategy, price basis) come from the
 * shared `chart` object returned by useIndicatorSettings(); candles come from `historyData`.
 */
export default function TradingChart({
  symbol,
  historyData,
  currentPeriod,
  onPeriodChange,
  currentInterval = '1d',
  onIntervalChange,
  loading,
  chart,
  onOpenIndicatorModal,
  onOpenFullscreen,
  latestTick = null,
  isMarketOpen = undefined,
}) {
  const canvasRef = useRef(null);
  const liveConnected = useLiveStreamStatus(isMarketOpen);
  const [reportOpen, setReportOpen] = useState(false);
  const [selectedTradeId, setSelectedTradeId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);

  const onLiveBar = useCallback((bar) => canvasRef.current?.updateBar(bar), []);
  const session = useChartSession({
    historyData,
    interval: currentInterval,
    latestTick,
    instances: chart.instances,
    strategy: chart.strategy,
    adjustedSetting: chart.adjusted,
    onLiveBar,
  });
  const { candles, restrictions, strategyDef, strategyResult } = session;

  // Compare mode (peer % return overlay, benchmark, relative strength). State is per symbol.
  const cmpState = useChartCompare({ symbol, period: currentPeriod, interval: currentInterval, adjusted: chart.adjusted !== false, enabled: !session.liveOnly });
  const compare = cmpState.compare;

  const commands = useChartCommands({ chart, period: currentPeriod, interval: currentInterval, onChangeTimeframe: onPeriodChange });
  useTimeframeGuard({ restrictions, period: currentPeriod, interval: currentInterval, onChange: onPeriodChange });

  const strategyId = strategyDef?.id ?? null;
  useEffect(() => {
    setSelectedTradeId(null);
    setFocusRequest(null);
  }, [strategyId]);

  const handlePeriod = useCallback(
    (period) => {
      if (!period || !onPeriodChange) return;
      const rule = getPeriodRule(period);
      const interval = rule.allowedIntervals.includes(String(currentInterval).toLowerCase()) ? currentInterval : rule.defaultInterval;
      const combo = nearestValidCombo(restrictions, { period, interval }) || { period, interval };
      onPeriodChange(combo.period, combo.interval);
    },
    [onPeriodChange, currentInterval, restrictions]
  );

  const handleInterval = useCallback(
    (next) => {
      if (!next) return;
      if (onIntervalChange) onIntervalChange(next);
      else if (onPeriodChange) onPeriodChange(currentPeriod, next);
    },
    [onIntervalChange, onPeriodChange, currentPeriod]
  );

  const handleRetry = useCallback(() => {
    onPeriodChange?.(currentPeriod, getPeriodRule(currentPeriod).defaultInterval);
  }, [onPeriodChange, currentPeriod]);

  const handleSelectTrade = useCallback(
    (trade) => {
      setSelectedTradeId(trade.id);
      const range = tradeFocusRange(trade, candles.length);
      if (range) setFocusRequest({ ...range, nonce: Date.now() });
    },
    [candles.length]
  );

  const highlightTrade = useMemo(
    () => (selectedTradeId === null ? null : strategyResult?.trades?.find((t) => t.id === selectedTradeId) || null),
    [selectedTradeId, strategyResult]
  );

  const { actions } = chart;
  const hasCandles = candles.length > 0;
  const noData = historyData && !hasCandles && !session.liveOnly;
  const openModal = (tab) => onOpenIndicatorModal?.({ period: currentPeriod, interval: currentInterval, onChangeTimeframe: onPeriodChange, candles, symbol, tab });

  const overlay = !hasCandles ? (
    <div className="absolute inset-0 z-20 p-3">
      {session.liveOnly ? (
        <div className="flex h-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-6 text-center">
          <p className="text-sm font-medium">Building {currentInterval} candles from live ticks…</p>
          <p className="max-w-sm text-[13px] text-muted-foreground">
            {liveConnected ? 'The chart fills in as trades arrive.' : 'Waiting for the live feed. Seconds candles only exist while the market is open.'}
          </p>
        </div>
      ) : (
        <>
          <SkeletonChart className="h-full" />
          {noData && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
              <p className="text-sm font-medium">No chart data</p>
              <p className="max-w-xs text-[13px] text-muted-foreground">Couldn&apos;t load candles for {symbol}. Retrying automatically.</p>
              {onPeriodChange && (
                <Button variant="outline" size="sm" onClick={handleRetry} className="mt-1">
                  <RotateCw />
                  Retry
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  ) : null;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <PeriodSelector value={currentPeriod} onChange={handlePeriod} restrictions={restrictions} />
        <IntervalSelector
          value={currentInterval}
          currentPeriod={currentPeriod}
          onChange={handleInterval}
          isLiveConnected={liveConnected}
          restrictions={restrictions}
        />
        <CandleStyleSelector value={chart.candleStyle} onChange={actions.setCandleStyle} />

        <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <Hint id="indicators" asChild>
          <Button variant="outline" size="sm" onClick={() => openModal()} disabled={!onOpenIndicatorModal}>
            <SlidersHorizontal />
            Indicators
            {chart.instances.length > 0 && (
              <Badge variant="secondary" className="ml-0.5 min-w-5 font-mono tabular-nums">
                {chart.instances.length}
              </Badge>
            )}
          </Button>
        </Hint>

        <Hint id="strategy_open" asChild>
          <Button variant="outline" size="sm" onClick={() => openModal('Strategies')} disabled={!onOpenIndicatorModal}>
            <FlaskConical />
            Strategies
          </Button>
        </Hint>

        <Hint id="chart_volume_toggle" body={session.volumeAvailable ? undefined : session.volumeReason} asChild>
          <span className="inline-flex">
            <Button
              variant={chart.showVolume && session.volumeAvailable ? 'secondary' : 'ghost'}
              size="xs"
              aria-pressed={chart.showVolume && session.volumeAvailable}
              disabled={!session.volumeAvailable}
              onClick={() => actions.setShowVolume(!chart.showVolume)}
            >
              Volume
            </Button>
          </span>
        </Hint>

        {cmpState.enabled && <CompareControl {...cmpState.controlProps} />}

        {strategyDef && <StrategyBadge name={strategyDef.name} onRemove={commands.removeStrategy} onOpen={() => setReportOpen(true)} />}

        {onOpenFullscreen && (
          <Hint id="chart_fullscreen" asChild>
            <Button variant="outline" size="icon-sm" className="ml-auto" onClick={() => onOpenFullscreen(symbol)} aria-label="Full screen chart">
              <Maximize2 />
            </Button>
          </Hint>
        )}
      </div>

      {restrictions && <RestrictionNotice restrictions={restrictions} className="border-b px-3 py-1.5" />}

      <ChartCanvas
        ref={canvasRef}
        candles={candles}
        historyCandles={session.historyCandles}
        liveOnly={session.liveOnly}
        candleStyle={chart.candleStyle}
        showVolume={chart.showVolume}
        results={session.results}
        strategyResult={strategyResult}
        highlightTrade={highlightTrade}
        focusRequest={focusRequest}
        compare={compare}
        loading={loading}
        overlay={overlay}
        onToggleIndicator={actions.toggleIndicatorVisible}
        onRemoveIndicator={actions.removeIndicator}
        onChangeParams={actions.updateIndicatorParams}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5">
        <DataSourceLabel dataSource={session.dataSource} />
        {chart.instances.length > 0 && (
          <Button variant="ghost" size="xs" onClick={commands.resetAll} className="text-muted-foreground">
            Reset all
          </Button>
        )}
      </div>

      {strategyDef && (
        <div className="border-t">
          <button
            type="button"
            className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            onClick={() => setReportOpen((v) => !v)}
            aria-expanded={reportOpen}
          >
            <span>Strategy report: {strategyDef.name}</span>
            {reportOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
          {reportOpen && (
            <StrategyReport
              strategyDef={strategyDef}
              result={strategyResult}
              selectedTradeId={selectedTradeId}
              onSelectTrade={handleSelectTrade}
              onRemove={commands.removeStrategy}
              className="px-3 pt-1 pb-4"
            />
          )}
        </div>
      )}
    </Card>
  );
}
