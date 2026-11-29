import { currentSurface } from './surfaces';
import { pageLocation, targetNode } from './page';

const anchors = { trend: 'ma', indicators: 'ma', active_indicators: 'chart_indicators', opening: 'opening', analysts: 'analysts', insights: 'insights', stock_events: 'stock_events', events: 'events' };
const numeric = v => Number.isFinite(v) ? v : null;
const samePlace = (a, b) => a.view === b.view && a.symbol === b.symbol && a.tab === b.tab && a.period === b.period && a.interval === b.interval;

export async function inspectWorkspace(action, getApp, registry, signal, waitFor) {
  const start = getApp();
  const { topic } = action;
  const surface = () => currentSurface(registry, start.view);
  const locate = () => targetNode(start.view, anchors[topic]);
  function current() {
    const app = getApp();
    if (!samePlace(app, start) || (action.symbol && app.symbol !== action.symbol)) throw new Error('The page changed before I could read it.');
    return app;
  }
  const ready = await waitFor(() => {
    const app = current();
    if (action.kind === 'chart_knowledge') return !app.loading && !app.loadingHistory && Boolean(surface().readChartKnowledge);
    if (action.report) {
      const report = surface().report;
      return !app.loading && report?.topic === topic && !report.loading && (!report.symbol || report.symbol === app.symbol);
    }
    if (topic === 'stocks') return Array.isArray(surface().stocks?.());
    if (app.loading || (['trend', 'indicators', 'active_indicators'].includes(topic) && app.loadingHistory)) return false;
    const node = locate();
    if (topic === 'active_indicators' && !surface().readIndicators) return false;
    return node && node.getAttribute('aria-busy') !== 'true' && (topic !== 'events' || !action.brief?.topics.includes('headlines') ||
      targetNode('calendar', 'market_news')?.getAttribute('aria-busy') === 'false');
  }, signal, 12000);
  if (!ready) throw new Error('The requested section has not finished loading its data.');
  const app = current();
  const page = pageLocation(app);
  if (action.report) {
    const report = surface().report;
    report.prepare?.(action.report);
    if (report.ready && !await waitFor(() => {
      const here = current();
      const mounted = surface().report;
      return !here.loading && mounted?.topic === topic && !mounted.loading && (!mounted.symbol || mounted.symbol === here.symbol) && mounted.ready(action.report);
    }, signal, 16000)) throw new Error('The requested report settings did not finish loading.');
    current();
    return { text: 'Read the displayed ' + topic + '.', page, inspection: { report: surface().report.read(action.report) } };
  }
  if (action.kind === 'chart_knowledge') {
    return { text: 'Read the chart ' + action.subject + '.', page, knowledge: surface().readChartKnowledge(action) };
  }
  let inspection = {};
  if (topic === 'trend' || topic === 'indicators') {
    const history = app.historyData;
    const s = history?.symbol === app.symbol && history.candles?.length && history.signals?.summary !== 'NO DATA' ? history.signals || {} : {};
    inspection = { ma: s.ma_status || '', macd: s.macd_status || '', rsi: numeric(s.rsi_value),
      rsi_status: s.rsi_status || '', interval: app.interval, stale: Boolean(history?.is_stale) };
  } else if (topic === 'active_indicators') {
    inspection = surface().readIndicators(action.limit || 3, action.indicator);
  } else if (topic === 'opening') {
    const q = app.overview?.symbol === app.symbol ? app.overview : {};
    inspection = { opening: numeric(q.open), previous: numeric(q.previousClose), last_price: numeric(q.currentPrice), currency: q.currency || '' };
  } else if (topic === 'analysts') {
    const data = app.analystData;
    const row = (!data?.symbol || data.symbol === app.symbol) && data?.recommendations?.find(r => r.period === '0m');
    const counts = ['strongBuy', 'buy', 'hold', 'sell', 'strongSell'].map(k => row?.[k]);
    inspection.ratings = counts.every(n => Number.isSafeInteger(n) && n >= 0) ? counts : null;
  } else if (topic === 'stocks') {
    const rows = surface().stocks();
    const last = action.after ? rows.findIndex(row => row.symbol === action.after) : -1;
    if (action.after && last < 0) throw new Error('The previous stock is no longer in this list. Ask for the top stocks again.');
    inspection.stocks = rows.slice(last + 1, last + 1 + (action.limit || 3)).map(r => ({
      symbol: r.symbol, name: (r.name || r.company_name || '').slice(0, 180), change: numeric(r.price_change_pct),
      net: numeric(r.net_return_pct), score: numeric(r.momentum_score),
    }));
  } else if (topic === 'events') {
    const wanted = action.brief?.day;
    const layout = surface().controls.get('calendar.layout');
    if (layout?.value === '15day' && action.brief?.topics.includes('events')) {
      layout.set('day');
      await waitFor(() => { current(); return surface().controls.get('calendar.layout')?.value === 'day'; }, signal);
    }
    const date = surface().controls.get('calendar.date');
    if (wanted && date?.choices?.includes(wanted) && date.value !== wanted) {
      date.set(wanted);
      if (!await waitFor(() => { current(); return surface().controls.get('calendar.date')?.value === wanted; }, signal)) {
        throw new Error('The calendar did not reach the requested date.');
      }
    }
    const shown = surface();
    for (const collect of shown.pageData) Object.assign(inspection, collect(true));
    inspection.controls = [...shown.controls].filter(([id]) => ['calendar.date','calendar.category','calendar.search','calendar.news.category','calendar.news.search'].includes(id))
      .map(([id, c]) => ({ id, value: c.value }));
  } else {
    inspection.excerpt = (locate()?.innerText || '').trim().slice(0, 2400);
  }
  return { text: 'Read the displayed ' + topic.replace('_', ' ') + '.', inspection, page };
}
