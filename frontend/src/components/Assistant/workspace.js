import { STRATEGIES, runStrategy } from '@/lib/strategies';
import { INDICATORS, getIndicatorDef, normalizeParams } from '@/lib/indicators';
import { ALL_PERIODS, combineSupports, isComboAllowed, nearestValidCombo, isSecondsInterval } from '@/lib/timeframes';
import { normalizeCandles, timeToSec } from '@/lib/chartData';
import { restrictionItems, resolveStrategy } from '@/lib/chartState';
import { backtestRequestFor, cardModel } from '@/components/Strategies/parts/builderModel';
import { getStrategyPresets, getPremiumStrategies, getTickerHistory, analyzePremium } from '@/services/api';
import { currentSurface, PAGE_CONTROLS } from './surfaces';
import { capturePage, describePage, revealSection } from './page';

export async function loadCatalog(signal) {
  const [saved, premium] = await Promise.allSettled([getStrategyPresets(signal), getPremiumStrategies(signal)]);
  signal.throwIfAborted();
  const items = new Map();
  for (const strategy of STRATEGIES) items.set(strategy.id, { name: strategy.name, strategy, builtIn: true });
  for (const preset of (saved.value || [])) {
    const { strategy } = cardModel(preset);
    items.set(strategy.id, { name: strategy.name, strategy });
  }
  if (premium.value?.premium) {
    for (const s of premium.value.strategies) items.set('premium_' + s.id, { name: s.name, premium: s });
  }
  return items;
}

export function snapshot(app, registry, catalog) {
  const surface = currentSurface(registry, app.view);
  const controls = new Map(Object.entries(PAGE_CONTROLS).map(([id, choices]) => [id, { value: '', choices }]));
  for (const [id, control] of surface.controls) controls.set(id, control);
  return {
    view: app.view,
    symbol: ['chart', 'ticker'].includes(app.view) ? app.symbol : null,
    chart_symbol: app.symbol,
    tab: app.tab,
    period: app.period,
    interval: app.interval,
    active_strategy: resolveStrategy(app.chart.strategy)?.id || null,
    ...surface.context,
    page: capturePage(app.view, surface),
    active_indicators: [...new Set(app.chart.instances.filter(i => i.visible !== false).map(i => i.id))].slice(0, 150),
    strategies: [...catalog].slice(0, 250).map(([id, { name }]) => ({ id, name })),
    indicators: INDICATORS.map(i => i.id),
    controls: [...controls].slice(0, 80).map(([id, c]) => ({ id, value: c.value.slice(0, 160), choices: c.choices?.slice(0, 100) ?? null })),
  };
}

function timeframe(action, fallback, restrictions) {
  const wanted = { period: action.period || fallback.period, interval: action.interval || fallback.interval };
  if (isComboAllowed(restrictions, wanted.period, wanted.interval)) return wanted;
  if (action.interval && !action.period) {
    const period = ALL_PERIODS.find(p => isComboAllowed(restrictions, p, action.interval));
    if (period) return { period, interval: action.interval };
  }
  const nearest = nearestValidCombo(restrictions, wanted);
  if (!nearest || (action.period && nearest.period !== action.period) || (action.interval && nearest.interval !== action.interval)) {
    throw new Error('The chart cannot use that period and interval with these indicators.');
  }
  return nearest;
}

const pct = value => Number.isFinite(value) ? value.toFixed(2) + '%' : 'unavailable';
const barDate = value => new Date(timeToSec(value) * 1000).toISOString().slice(0, 10);

function describeTest(data, result, bars, symbol) {
  const { stats, warnings, assumptions } = result;
  const difference = stats.netProfitPct - stats.buyHoldPct;
  const benchmark = Number.isFinite(stats.buyHoldPct) ? ' Holding the same asset returned ' + pct(stats.buyHoldPct) +
    ', so the strategy ' + (difference >= 0 ? 'led' : 'trailed') + ' by ' + Math.abs(difference).toFixed(2) + ' percentage points.' : '';
  const proxy = data.source_symbol && data.source_symbol !== symbol ? ' using ' + data.source_symbol + ' as a proxy' : '';
  const sample = 'Historical simulation' + proxy + ' from ' + barDate(bars[0].time) + ' to ' + barDate(bars.at(-1).time) +
    ' (' + bars.length + ' bars, ' + data.interval + '). ';
  if (!stats.trades) return sample + 'No trades were generated. This sample cannot establish a strategy win rate. ' + warnings.filter(w => !w.startsWith('No trades')).join('. ');
  return sample + 'Net return ' + pct(stats.netProfitPct) +
    ', maximum drawdown ' + pct(stats.maxDrawdownPct) + ' and win rate ' + pct(stats.winRate) +
    ' across ' + stats.trades + ' trades.' + (result.trades.at(-1)?.open ? ' The last position is valued at the final close.' : '') +
    benchmark + ' Fees and slippage per fill were ' +
    pct(assumptions.feePct) + ' and ' + pct(assumptions.slippagePct) + '.' +
    (data.is_stale ? ' The price feed used cached history.' : '') +
    (warnings.length ? ' ' + warnings.slice(0, 4).join('. ') + '.' : '') + ' Future returns can differ.';
}

async function strategyAction(action, app, context, catalog, signal) {
  const item = catalog.get(action.id);
  if (!item) throw new Error('That strategy is unavailable for this account.');
  const symbol = action.symbol || context.symbol || context.chart_symbol;
  const apply = action.mode === 'apply';
  if (action.mode === 'remove') {
    if (item.premium || resolveStrategy(app.chart.strategy)?.id !== action.id) throw new Error('That strategy is not active on the stock chart.');
    app.chart.actions.removeStrategy();
    return 'Removed ' + item.name + ' from the stock chart.';
  }
  if (item.premium) {
    const s = item.premium;
    if (action.mode === 'explain') return s.name + '. ' + s.summary;
    const interval = action.interval || (s.timeframes.some(t => t.id === context.interval && t.supported) ? context.interval : '1d');
    if (!s.timeframes.some(t => t.id === interval && t.supported)) throw new Error('This premium strategy does not support that interval.');
    const period = action.period || '1y';
    const data = await analyzePremium({ strategy: s.id, symbol, interval, period }, signal);
    signal.throwIfAborted();
    if (!data.available) throw new Error(data.reason || 'The premium analysis is unavailable for this symbol.');
    if (apply) app.openPremium({ id: s.id, symbol, interval, period });
    const stats = data.stats;
    return (apply ? 'Applied ' : 'Tested ') + s.name + ' on ' + symbol + ' (' + interval + ', ' + period + '). ' +
      (stats ? 'The chart window is ' + period + '. The simulation uses default settings across all ' + data.bars + ' historical bars. Net return ' + pct(stats.return_pct) +
        ', maximum drawdown ' + pct(stats.max_drawdown_pct) + ', win rate ' + pct(stats.win_rate) +
        ' across ' + stats.trades + ' trades. Future returns can differ.' : 'Historical statistics are unavailable.');
  }

  const def = item.strategy;
  const { text, hasRules } = cardModel(def);
  if (action.mode === 'explain') {
    const entry = text.entryText.replace(/^Buy when /i, 'The simulated entry occurs when ');
    const exit = text.exitText.replace(/^Sell when /i, 'The simulated exit occurs when ');
    return [def.name, entry, exit, text.stopText, text.indicatorLines.join(', ')].filter(Boolean).join('. ');
  }

  // A backtest is independent of unrelated overlays. When applying, keep the user's manual indicators.
  const manual = apply ? app.chart.instances.filter(i => !i.fromStrategy) : [];
  const restrictions = combineSupports([
    ...restrictionItems(manual, null), { id: def.id, supports: def.supports },
    ...def.indicators.map(i => ({ id: i.id, supports: getIndicatorDef(i.id)?.supports })),
  ]);
  const useChartRange = !def.timeframe && ['ticker', 'chart', 'indices'].includes(context.view);
  const defaults = useChartRange ? context : backtestRequestFor(def);
  const combo = timeframe(action, defaults, restrictions);
  if (apply) {
    app.chart.actions.applyStrategy(item.builtIn ? { strategyId: def.id } : { strategyDef: def });
    app.showChart(symbol, combo);
  }
  const header = (apply ? 'Applied ' : 'Backtest for ') + def.name + (apply ? ' to ' : ' on ') + symbol + ' (' + combo.period + ', ' + combo.interval + '). ';
  if (!hasRules) return header + 'This indicator preset has no entry or exit rules to test.';
  if (isSecondsInterval(combo.interval)) return header + 'This interval uses live ticks. Historical simulation is unavailable.';
  try {
    const data = await getTickerHistory(symbol, combo.period, combo.interval, signal, app.chart.adjusted);
    signal.throwIfAborted();
    const bars = normalizeCandles(data?.candles);
    if (bars.length < 2) return header + 'There were too few historical bars to evaluate performance.';
    if (!isComboAllowed(restrictions, data.period, data.interval)) return header + 'The provider returned a timeframe that this strategy cannot test.';
    const result = runStrategy(def, bars, {}, { interval: data.interval });
    const text = header + describeTest(data, result, bars, symbol);
    const { stats, assumptions } = result;
    if (![stats.netProfitPct, stats.buyHoldPct, stats.maxDrawdownPct, assumptions.positionPct].every(Number.isFinite)) return text;
    return { text, sample: {
      name: item.name, symbol, source_symbol: data.source_symbol || symbol, interval: data.interval, period: data.period,
      start: timeToSec(bars[0].time), end: timeToSec(bars.at(-1).time), bars: bars.length,
      trades: stats.trades, net: stats.netProfitPct, drawdown: stats.maxDrawdownPct, hold: stats.buyHoldPct,
      fee: assumptions.feePct, slippage: assumptions.slippagePct, position_pct: assumptions.positionPct,
      capital: assumptions.initialCapital, adjusted: Boolean(app.chart.adjusted), stale: Boolean(data.is_stale),
    } };
  } catch (err) {
    if (!apply || signal.aborted) throw err;
    return header + 'The historical simulation could not be completed.';
  }
}

function configureChart(action, app, context) {
  const symbol = action.symbol || context.symbol || context.chart_symbol;
  const { chart } = app;
  const def = action.indicator && getIndicatorDef(action.indicator);
  if (action.indicator && !def) throw new Error('Unknown chart indicator.');
  if (action.indicator_period && !def?.params.some(p => p.key === 'period')) throw new Error('That indicator has no period setting.');
  const params = def && normalizeParams(def.id, action.indicator_period ? { period: action.indicator_period } : {});
  const removing = action.indicator_mode === 'remove';
  const matches = def ? chart.instances.filter(i => i.id === def.id && (!action.indicator_period || i.params?.period === params.period)) : [];
  if (removing && matches.length !== 1) throw new Error(matches.length ? 'Specify the period of the indicator to remove.' : 'That indicator is not on the chart.');
  const remaining = removing ? chart.instances.filter(i => i.uid !== matches[0].uid) : chart.instances;
  const restrictions = combineSupports([...restrictionItems(remaining, chart.strategy), { id: def?.id, supports: removing ? null : def?.supports }]);
  const combo = timeframe(action, context, restrictions);
  if (removing) chart.actions.removeIndicator(matches[0].uid);
  else if (def) {
    const existing = matches.find(i => JSON.stringify(normalizeParams(def.id, i.params)) === JSON.stringify(params));
    if (!existing) chart.actions.addIndicator(def.id, params);
    else if (existing.visible === false) chart.actions.toggleIndicatorVisible(existing.uid);
  }
  if (action.style) chart.actions.setCandleStyle(action.style);
  if (action.volume !== undefined) chart.actions.setShowVolume(action.volume);
  if (action.adjusted !== undefined) chart.actions.setAdjusted(action.adjusted);
  app.showChart(symbol, combo);
  const changes = [
    def && ((removing ? 'removed ' : '') + def.name + (params.period ? ' (' + params.period + ')' : '')),
    action.style, action.volume !== undefined && (action.volume ? 'volume on' : 'volume off'),
    action.adjusted !== undefined && (action.adjusted ? 'adjusted prices' : 'raw prices'),
  ].filter(Boolean);
  return symbol + ' chart · ' + combo.period + ' / ' + combo.interval + (changes.length ? ' · ' + changes.join(', ') : '') + '.';
}

export async function executeAction(action, app, context, catalog, registry, signal) {
  signal.throwIfAborted();
  const surface = currentSurface(registry, app.view);
  switch (action.kind) {
    case 'strategy':
      return strategyAction(action, app, context, catalog, signal);
    case 'chart':
      return configureChart(action, app, context);
    case 'navigate':
      if (['admin', 'users'].includes(action.view) && !app.isAdmin) throw new Error('Administrator access is required.');
      app.navigate(action);
      if (action.view === 'ticker') return 'You’re on the ' + (action.symbol || app.symbol) + ' stock ' + (action.tab || 'overview') + '.';
      if (action.view === 'chart') return 'Opened the ' + (action.symbol || app.symbol) + ' chart.';
      return 'Opened ' + [action.view, action.symbol, action.tab, action.index, action.tier].filter(Boolean).join(' · ') + '.';
    case 'set_control': {
      let control = surface.controls.get(action.id);
      if (!control && Object.hasOwn(PAGE_CONTROLS, action.id)) {
        const view = action.id.split('.')[0];
        if (app.view !== view) app.navigate({ view });
        const deadline = Date.now() + 5000;
        while (!control && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 50));
          signal.throwIfAborted();
          control = currentSurface(registry, view).controls.get(action.id);
        }
      }
      if (!control || (control.choices && !control.choices.includes(action.value))) throw new Error('That control is no longer available.');
      await control.set(action.value);
      return 'Set ' + action.id.split('.').at(-1) + ' to ' + (action.value || 'all') + '.';
    }
    case 'read_workspace':
      return describePage(app, registry);
    case 'show_section':
      return revealSection(app.view, action.id);
    default:
      throw new Error('Unknown workspace action.');
  }
}
