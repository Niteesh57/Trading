import { Children, createContext, isValidElement, useContext, useId, useLayoutEffect } from 'react';

export const Surfaces = createContext(null);
export const AssistantView = createContext(null);

// Discoverable before lazy pages mount. Execution still goes through the mounted component's setter.
export const PAGE_CONTROLS = {
  'scanner.filter': ['all', 'orb', 'rvol', 'gappers', 'vwap'],
  'scanner.sort': ['score', 'gap', 'rvol', 'change'],
  'scanner.layout': ['table', 'cards'], 'scanner.search': null,
  'calendar.layout': ['day', '15day'], 'calendar.search': null,
  'calendar.category': ['all', 'earnings', 'dividend', 'economic', 'ipo', 'split'],
  'universe.layout': ['grid', 'list'], 'universe.sort': ['market_cap', 'symbol', 'change'], 'universe.search': null,
  'indices.index_tab': ['overview', 'options', 'constituents'],
  'investors.type': ['ALL', 'INDIVIDUAL', 'INSTITUTIONAL'], 'investors.search': null,
  'strategies.search': null, 'account.tab': ['watchlists', 'presets', 'password'],
};

export const useAssistantSurfaces = () => useContext(Surfaces);

// Components publish the same choices and setters as their manual controls.
// Readings are evaluated on request, so market ticks never rerender the assistant.
export function useAssistantSurface(scope, surface) {
  const registry = useAssistantSurfaces();
  useLayoutEffect(() => {
    if (!registry || !surface) return undefined;
    const key = Symbol(scope);
    registry.set(key, { scope, surface });
    return () => registry.delete(key);
  }, [registry, scope, surface]);
}

export function field(value, choices, set) {
  return { value: String(value ?? ''), choices, set };
}

export function useStockReport(topic, data, loading, read, reveal, prepare, ready) {
  const view = useContext(AssistantView);
  useAssistantSurface('ticker.' + topic, view === 'ticker' ? {
    report: { topic, symbol: data?.symbol, loading, read, reveal, prepare, ready },
  } : null);
}

export function currentSurface(registry, view) {
  const controls = new Map();
  const context = {};
  const readings = [];
  const pageData = [];
  let stocks, revealStock, readIndicators, readChartKnowledge, report;
  for (const { scope, surface } of registry.values()) {
    if (scope.split('.')[0] !== view) continue;
    Object.assign(context, surface.context);
    if (surface.read) readings.push(surface.read);
    if (surface.pageData) pageData.push(surface.pageData);
    if (surface.stocks) stocks = surface.stocks;
    if (surface.revealStock) revealStock = surface.revealStock;
    if (surface.report) report = surface.report;
    if (surface.readIndicators) readIndicators = surface.readIndicators;
    if (surface.readChartKnowledge) readChartKnowledge = surface.readChartKnowledge;
    for (const [name, control] of Object.entries(surface.controls || {})) controls.set(scope + '.' + name, control);
  }
  return { controls, context, readings, pageData, stocks, revealStock, readIndicators, readChartKnowledge, report };
}

// Shared selectors expose only values offered by their React items, including disabled-state
// checks. Never call an arbitrary component, DOM event or URL supplied by a provider.
const RESEARCH_VIEWS = new Set(['ticker', 'chart', 'indices', 'universe', 'scanner', 'strategies', 'premium', 'calendar', 'investors']);

function choicesIn(children, item, skip, values) {
  Children.forEach(children, child => {
    if (!isValidElement(child) || child.props.disabled || child.type === skip) return;
    if (child.type === item) {
      if (typeof child.props.value === 'string' && child.props.value.length <= 160) values.push(child.props.value);
    } else if (child.props.children) {
      choicesIn(child.props.children, item, skip, values);
    }
  });
}

export function useAssistantChoice(label, value, onChange, children, item, skip) {
  const view = useContext(AssistantView);
  const id = useId();
  const name = String(label).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 65);
  const enabled = RESEARCH_VIEWS.has(view) && typeof onChange === 'function' && typeof value === 'string';
  useAssistantSurface(view + '.controls' + id, enabled ? {
    get controls() {
      const choices = [];
      choicesIn(children, item, skip, choices);
      return choices.length ? { [name]: field(value, choices, onChange) } : {};
    },
  } : null);
}
