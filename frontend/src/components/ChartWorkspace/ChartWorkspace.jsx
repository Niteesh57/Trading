import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { quoteReading } from '@/components/Assistant/page';
import { ArrowLeft, FlaskConical, Maximize, Minimize, PanelRightClose, PanelRightOpen, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ChartLoading, EmptyState, Hint, LivePrice, PriceChange } from '@/components/shared';
import { CommandPalette } from '@/components/shared/CommandPalette';
import { PeriodSelector, IntervalSelector, CandleStyleSelector } from '@/components/shared/ChartControls';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import ChartCanvas from '@/components/chart/ChartCanvas';
import { DataSourceLabel, RestrictionNotice, StrategyBadge } from '@/components/chart/ChartStatus';
import { getPeriodRule } from '@/lib/chartIntervals';
import { tradeFocusRange } from '@/lib/chartData';
import { nearestValidCombo } from '@/lib/timeframes';
import { useChartSession } from '@/hooks/useChartSession';
import { useChartCommands, useLiveStreamStatus, useTimeframeGuard } from '@/hooks/useChartControls';
import { useChartCompare } from '@/hooks/useCompare';
import CompareControl from '@/components/chart/CompareControl';
import { mergeQuote, useLiveQuote } from '@/services/liveQuotes';
import { formatCurrency, formatLegendDate, formatPercent } from '@/utils/formatters';
import ChartSidePanel, { createCrosshairStore } from './ChartSidePanel';
import { useChartDrawings } from '@/components/chart/drawings/useChartDrawings';
import { DrawingToolbar, SelectedDrawingBar } from '@/components/chart/drawings/DrawingToolbar';
import { queueChatPrompt } from '@/components/Chat/pendingPrompt';
import { toast } from '@/components/ui/sonner';
import { describeDrawings } from '@/lib/drawings';

const MAGNET_KEY = 'af_chart_magnet';
const TOOL_KEYS = { KeyH: 'hline', KeyT: 'trend', KeyR: 'ray', KeyF: 'fib', KeyZ: 'rect' };

function useBrowserFullscreen() {
  const [active, setActive] = useState(() => typeof document !== 'undefined' && Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const supported = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);
  return { active, toggle, supported };
}

/**
 * Full-screen chart page (/chart/:SYMBOL): slim top bar, the chart filling the viewport with native panes,
 * and a collapsible right panel (bottom sheet on phones) with Indicators / Strategy / Data tabs.
 * App owns the data and the timeframe; this component renders and edits chart settings.
 */
export default function ChartWorkspace({
  symbol,
  overview,
  historyData,
  loading,
  period,
  interval,
  onChangeTimeframe,
  chart,
  isMarketOpen,
  onBack,
  onSelectSymbol,
  onChangeView,
  onOpenIndicatorModal,
}) {
  const canvasRef = useRef(null);
  const crosshairStore = useMemo(() => createCrosshairStore(), []);
  const [panelOpen, setPanelOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState('indicators');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedTradeId, setSelectedTradeId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(null);
  const fullscreen = useBrowserFullscreen();
  const liveConnected = useLiveStreamStatus(isMarketOpen);

  /* ── drawings: saved per user and symbol ── */
  const { drawings, setDrawings, undo: undoDrawings, canUndo, status: drawingStatus } = useChartDrawings(symbol);
  const [drawTool, setDrawTool] = useState('cursor');
  const [selectedDrawingId, setSelectedDrawingId] = useState(null);
  const [magnet, setMagnet] = useState(() => {
    try {
      return localStorage.getItem(MAGNET_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    setSelectedDrawingId(null);
    setDrawTool('cursor');
  }, [symbol]);
  useEffect(() => {
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const tool = TOOL_KEYS[e.code];
      if (!tool) return;
      e.preventDefault();
      setDrawTool(tool);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const selectedDrawing = drawings.find((d) => d.id === selectedDrawingId) || null;
  const allHidden = drawings.length > 0 && drawings.every((d) => d.hidden);
  const toggleMagnet = (on) => {
    setMagnet(on);
    try {
      localStorage.setItem(MAGNET_KEY, on ? '1' : '0');
    } catch {
      // storage blocked
    }
  };
  const updateSelected = (patch) =>
    setDrawings((list) => list.map((d) => (d.id === selectedDrawingId ? Object.fromEntries(Object.entries({ ...d, ...patch }).filter(([, v]) => v !== undefined)) : d)));
  const deleteSelected = () => {
    setDrawings((list) => list.filter((d) => d.id !== selectedDrawingId));
    setSelectedDrawingId(null);
  };
  const clearDrawings = () => {
    const n = drawings.length;
    setDrawings([]);
    setSelectedDrawingId(null);
    toast(`Removed ${n} drawing${n === 1 ? '' : 's'} from ${symbol}`, { action: { label: 'Undo', onClick: undoDrawings } });
  };
  const askAiAboutLevels = () => {
    queueChatPrompt(drawings.some((d) => !d.hidden)
      ? `Test the levels and lines I drew on ${symbol}: which ones are working? Also find its support, resistance and chart patterns.`
      : `Find support and resistance levels, trend lines and chart patterns for ${symbol}.`);
    onChangeView?.('assistant');
  };

  const tick = useLiveQuote(symbol);
  const quote = useMemo(() => mergeQuote(overview, tick), [overview, tick]);

  const onLiveBar = useCallback((bar) => canvasRef.current?.updateBar(bar), []);
  const session = useChartSession({
    historyData,
    interval,
    latestTick: tick,
    instances: chart.instances,
    strategy: chart.strategy,
    adjustedSetting: chart.adjusted,
    onLiveBar,
  });
  const { candles, restrictions, strategyDef, strategyResult } = session;
  const { actions } = chart;
  const cmpState = useChartCompare({ symbol, period, interval, adjusted: chart.adjusted !== false, enabled: !session.liveOnly });

  const commands = useChartCommands({ chart, period, interval, onChangeTimeframe });
  useTimeframeGuard({ restrictions, period, interval, onChange: onChangeTimeframe });

  const strategyId = strategyDef?.id ?? null;
  useEffect(() => {
    setSelectedTradeId(null);
    setFocusRequest(null);
  }, [strategyId]);

  const handlePeriod = useCallback(
    (next) => {
      if (!next) return;
      const rule = getPeriodRule(next);
      const nextInterval = rule.allowedIntervals.includes(String(interval).toLowerCase()) ? interval : rule.defaultInterval;
      const combo = nearestValidCombo(restrictions, { period: next, interval: nextInterval }) || { period: next, interval: nextInterval };
      onChangeTimeframe(combo.period, combo.interval);
    },
    [interval, restrictions, onChangeTimeframe]
  );
  const handleInterval = useCallback((next) => next && onChangeTimeframe(period, next), [onChangeTimeframe, period]);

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

  const openModal = (tab) => onOpenIndicatorModal?.({ period, interval, onChangeTimeframe, candles, symbol, tab });
  const hasCandles = candles.length > 0;
  useAssistantSurface('chart', {
    pageData: () => ({ quote: quoteReading(quote) }),
    controls: { panel: field(panelTab, ['indicators', 'strategy', 'data'], tab => {
      setPanelTab(tab);
      if (window.innerWidth < 1024) setSheetOpen(true);
      else setPanelOpen(true);
    }) },
    read: () => {
      const hover = crosshairStore.get();
      const bar = hover?.ohlc || candles.at(-1);
      const stats = strategyResult?.stats;
      return [
        `${symbol}, ${period} / ${interval}. ${candles.length} bars.`,
        bar && `${hover?.ohlc ? 'Candle at the crosshair' : 'Last candle'} (${formatLegendDate(hover?.ohlc ? hover.time : bar.time)}). Open ${bar.open}, high ${bar.high}, low ${bar.low}, close ${bar.close}.`,
        'Visible indicators (' + (chart.instances.filter(i => i.visible !== false).map(i => i.id).join(', ') || 'none') + ').',
        strategyDef && 'The active strategy is ' + strategyDef.name + '.',
        drawings.length > 0 && 'Drawings on the chart: ' + describeDrawings(drawings).join('; ') + '.',
        stats && `Simulated return ${formatPercent(stats.netProfitPct)}, maximum drawdown ${formatPercent(stats.maxDrawdownPct, false)} across ${stats.trades} trades.`,
      ].filter(Boolean).join(' ');
    },
  });

  const panel = (
    <ChartSidePanel
      tab={panelTab}
      onTabChange={setPanelTab}
      session={session}
      chart={chart}
      commands={commands}
      crosshairStore={crosshairStore}
      selectedTradeId={selectedTradeId}
      onSelectTrade={handleSelectTrade}
      onOpenIndicators={() => openModal()}
      onOpenStrategies={() => openModal('Strategies')}
    />
  );

  const openStrategyTab = () => {
    setPanelTab('strategy');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) setSheetOpen(true);
    else setPanelOpen(true);
  };

  return (
    <div data-assistant-view="chart" className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-12 min-w-0 shrink-0 items-center gap-2 border-b px-2 sm:px-3">
        <Hint id="chart_back" asChild>
          <Button variant="ghost" size="icon-sm" onClick={onBack} aria-label="Back">
            <ArrowLeft />
          </Button>
        </Hint>

        <Hint id="chart_search_symbol" asChild>
          <Button variant="outline" size="sm" onClick={() => setPaletteOpen(true)} className="gap-1.5 font-mono font-semibold">
            <Search />
            {symbol}
          </Button>
        </Hint>

        {quote?.currentPrice != null && (
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0">
            <LivePrice value={quote.currentPrice} format={formatCurrency} className="text-[13px] font-semibold" />
            {quote.priceChangePct != null && (
              <PriceChange value={quote.priceChangePct} size="sm">
                {formatPercent(quote.priceChangePct)}
              </PriceChange>
            )}
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <ThemeToggle />
          {fullscreen.supported && (
            <Hint id="chart_browser_fullscreen" asChild>
              <Button variant="ghost" size="icon-sm" onClick={fullscreen.toggle} className="hidden sm:inline-flex" aria-label="Toggle browser full screen" aria-pressed={fullscreen.active}>
                {fullscreen.active ? <Minimize /> : <Maximize />}
              </Button>
            </Hint>
          )}
          <Hint id="indicator_panel_toggle" asChild>
            <Button
              variant={panelOpen ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label="Toggle side panel"
              aria-pressed={panelOpen}
              onClick={() => (window.innerWidth < 1024 ? setSheetOpen(true) : setPanelOpen((v) => !v))}
            >
              {panelOpen ? <PanelRightClose /> : <PanelRightOpen />}
            </Button>
          </Hint>
        </div>
      </header>

      {/* Keep every control reachable without squeezing the chart or clipping tablet toolbars. */}
      <div className="min-w-0 shrink-0 overflow-x-auto overscroll-x-contain border-b">
        <div className="flex w-max min-w-full items-center gap-2 px-2 py-1.5 sm:px-3">
          <PeriodSelector value={period} onChange={handlePeriod} restrictions={restrictions} className="shrink-0" />
          <IntervalSelector value={interval} currentPeriod={period} onChange={handleInterval} isLiveConnected={liveConnected} restrictions={restrictions} className="shrink-0" />
          <div className="mx-1 h-5 w-px shrink-0 bg-border" />
          <CandleStyleSelector value={chart.candleStyle} onChange={actions.setCandleStyle} />
          <Hint id="indicators" asChild>
            <Button variant="outline" size="sm" onClick={() => openModal()} aria-label="Indicators">
              <SlidersHorizontal />
              <span>Indicators</span>
              {chart.instances.length > 0 && <Badge variant="secondary" className="min-w-5 font-mono tabular-nums">{chart.instances.length}</Badge>}
            </Button>
          </Hint>
          <Hint id="strategy_open" asChild>
            <Button variant="outline" size="sm" onClick={() => openModal('Strategies')}>
              <FlaskConical /> Strategies
            </Button>
          </Hint>
          {cmpState.enabled && <CompareControl {...cmpState.controlProps} />}
          {strategyDef && <StrategyBadge name={strategyDef.name} onRemove={commands.removeStrategy} onOpen={openStrategyTab} className="shrink-0" />}
        </div>
      </div>

      {restrictions && <RestrictionNotice restrictions={restrictions} className="shrink-0 border-b px-3 py-1.5" />}

      <div className="flex min-h-0 flex-1">
        <DrawingToolbar
          tool={drawTool}
          onTool={(t) => {
            setDrawTool(t);
            if (t !== 'cursor') setSelectedDrawingId(null);
          }}
          magnet={magnet}
          onMagnet={toggleMagnet}
          allHidden={allHidden}
          onToggleHidden={() => setDrawings((list) => list.map((d) => ({ ...d, hidden: !allHidden || undefined })))}
          canUndo={canUndo}
          onUndo={undoDrawings}
          count={drawings.length}
          onClear={clearDrawings}
          onAskAi={askAiAboutLevels}
          status={drawingStatus}
        />
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <SelectedDrawingBar drawing={selectedDrawing} onChange={updateSelected} onDelete={deleteSelected} onClose={() => setSelectedDrawingId(null)} />
          <ChartCanvas
            ref={canvasRef}
            className="absolute inset-0"
            heightClass="h-full"
            candles={candles}
            historyCandles={session.historyCandles}
            liveOnly={session.liveOnly}
            candleStyle={chart.candleStyle}
            showVolume={chart.showVolume}
            results={session.results}
            strategyDef={strategyDef}
            interval={session.effectiveInterval}
            strategyResult={strategyResult}
            highlightTrade={highlightTrade}
            focusRequest={focusRequest}
            compare={cmpState.compare}
            period={period}
            loading={loading}
            onToggleIndicator={actions.toggleIndicatorVisible}
            onRemoveIndicator={actions.removeIndicator}
            onChangeParams={actions.updateIndicatorParams}
            onCrosshair={crosshairStore.set}
            drawings={drawings}
            drawingsEditable
            drawingTool={drawTool}
            magnet={magnet}
            selectedDrawingId={selectedDrawingId}
            onSelectDrawing={setSelectedDrawingId}
            onDrawingsChange={setDrawings}
            onDrawingToolDone={() => setDrawTool('cursor')}
            onDrawingsUndo={undoDrawings}
            overlay={
              !hasCandles ? (
                <div className="absolute inset-0 z-20 p-4">
                  {session.liveOnly ? (
                    <ChartLoading className="h-full" title={`Waiting for ${interval} candles`} description={liveConnected ? 'The chart fills in as trades arrive.' : 'Waiting for the live feed. Seconds candles build while the market is open.'} />
                  ) : loading ? (
                    <ChartLoading className="h-full" title={`Loading ${symbol} chart`} description="Preparing price history and indicators…" />
                  ) : (
                    <EmptyState className="h-full" title="No chart data available" description={`Price history for ${symbol} is unavailable. Try another range or interval.`} />
                  )}
                </div>
              ) : null
            }
          />
        </main>

        {panelOpen && (
          <aside className="hidden w-80 shrink-0 flex-col border-l bg-card lg:flex xl:w-96">
            {panel}
          </aside>
        )}
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t px-3 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
        <DataSourceLabel dataSource={session.dataSource} />
        {chart.instances.length > 0 && (
          <Button variant="ghost" size="xs" onClick={commands.resetAll} className="text-muted-foreground">
            Reset all
          </Button>
        )}
      </footer>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent data-assistant-overlay="Chart details" side="bottom" className="h-[75dvh] gap-0 p-0 lg:hidden">
          <SheetHeader className="p-4 pb-2">
            <SheetTitle>{symbol} chart</SheetTitle>
            <SheetDescription className="sr-only">Indicators, strategy report and chart data</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col">{panel}</div>
        </SheetContent>
      </Sheet>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onSelectSymbol={onSelectSymbol} onChangeView={onChangeView} />
    </div>
  );
}
