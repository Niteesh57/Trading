import { currentSurface } from './surfaces';

const titles = {
  ticker: 'Stock research', chart: 'Stock chart', indices: 'Benchmark indices', universe: 'Stock universe',
  scanner: 'Morning scanner', strategies: 'Strategy library', premium: 'Premium strategies', calendar: 'Events & news',
  investors: 'Investors', account: 'My account', admin: 'Administration', users: 'User directory', 'change-password': 'Change password',
};

const marketViews = new Set(['ticker', 'chart', 'indices', 'universe', 'scanner', 'strategies', 'premium', 'calendar', 'investors']);
const clean = (value, max) => String(value ?? '').trim().slice(0, max);

function researchRoot(view) {
  if (!marketViews.has(view)) return null;
  const openPanels = document.querySelectorAll('[data-assistant-overlay][data-state="open"]');
  return openPanels[openPanels.length - 1] || document.querySelector('[data-assistant-view="' + view + '"]');
}

function sections(root) {
  const found = new Map();
  for (const node of root?.querySelectorAll('h1,h2,h3') || []) {
    const name = clean(node.innerText, 120);
    if (!name || !node.getClientRects().length) continue;
    const id = 'heading_' + name.toLowerCase().replace(/[^\p{L}\d]+/gu, '_').slice(0, 100);
    if (!found.has(id)) found.set(id, { id, name, node });
    if (found.size === 32) break;
  }
  return found;
}

export function targetNode(view, id) {
  const root = researchRoot(view);
  if (!root || !id) return null;
  const node = [...root.querySelectorAll('[data-assistant-target]')].find(el => el.dataset.assistantTarget === id && el.getClientRects().length);
  if (node) return node;
  if (id.startsWith('heading_')) {
    const heading = sections(root).get(id)?.node;
    return heading?.closest('[data-slot="card"],section') || heading;
  }
  return null;
}

export function pageLocation(app) {
  return { view: app.view, tab: app.tab || null, title: titles[app.view] || app.view,
    symbol: ['chart', 'ticker'].includes(app.view) ? app.symbol : null };
}

export function revealSection(view, id) {
  const found = sections(researchRoot(view)).get(id);
  if (!found) throw new Error('That section is no longer on this page.');
  found.node.scrollIntoView({ block: 'start', behavior: 'instant' });
  return 'Scrolled to ' + found.name + '.';
}

export function eventTarget(event) {
  return event.event_id == null ? undefined : 'event_' + String(event.event_id).slice(0, 110);
}

export function calendarDay(day, rows, guided = false, calendar) {
  const events = rows.slice(0, 24).map(row => {
    const d = row.details || {};
    return {
      title: clean(row.title || row.company_name || row.event_type, 320), kind: clean(row.event_type, 180),
      ...(guided && { target: eventTarget(row) }),
      symbol: clean(row.ticker, 180), time: clean(row.event_time, 180),
      impact: clean(row.impact ?? row.importance ?? d.impact ?? d.importance, 180),
      actual: clean(d.actual ?? d.reported_eps, 180), forecast: clean(d.expected ?? d.eps_estimate, 180),
      previous: clean(d.last, 180), source: clean(row.source, 180),
    };
  }).filter(row => row.title);
  return {
    day, count: rows.length, events,
    ...(calendar?.market_region === 'US' && { market_region: 'US', unavailable_categories: calendar.unavailable_categories || [] }),
  };
}

export function newsPage(rows, hasMore) {
  return { more: hasMore || rows.length > 12, items: rows.slice(0, 12).map(row => ({
    title: clean(row.headline, 500), source: clean(row.source, 180),
    published: Number.isSafeInteger(row.datetime) && row.datetime > 0 ? row.datetime : null,
    url: clean(row.url, 1500),
  })).filter(row => row.title) };
}

export function quoteReading(quote) {
  if (!quote?.symbol) return null;
  const number = value => Number.isFinite(value) ? value : null;
  return { symbol: quote.symbol, name: clean(quote.name, 180), currency: clean(quote.currency, 16),
    price: number(quote.currentPrice), change_pct: number(quote.priceChangePct), beta: number(quote.beta),
    trailing_pe: number(quote.trailingPE ?? quote.peRatio), forward_pe: number(quote.forwardPE), market_cap: number(quote.marketCap) };
}

export function capturePage(view, surface) {
  const page = { title: titles[view] || view, readings: [] };
  const add = text => {
    const value = clean(text, 1400);
    if (value && !page.readings.includes(value) && page.readings.length < 8) page.readings.push(value);
  };
  for (const read of surface.readings) add(read());
  for (const collect of surface.pageData) Object.assign(page, collect());
  if (!marketViews.has(view)) return page;

  const root = researchRoot(view);
  if (!root) return page;
  if (root.dataset.assistantOverlay) {
    page.title = root.dataset.assistantOverlay;
    page.readings.unshift(clean(root.innerText, 1400));
    page.readings = page.readings.slice(0, 8);
  }
  page.sections = [...sections(root).values()].map(({ id, name }) => ({ id, name }));
  const heading = root.querySelector('h1')?.innerText?.trim();
  if (heading && !root.dataset.assistantOverlay) page.title = clean(heading, 180);
  // The tab panel contains the active ticker's rendered financial data. Forms, chat,
  // drawer contents and inactive pages lie outside this research surface.
  for (const panel of root.querySelectorAll('[data-assistant-reading]')) add(panel.innerText);
  const visible = Array.from(root.querySelectorAll('h1,h2,h3,tr,[data-assistant-headline],[role="button"][aria-pressed]'))
    .filter(node => {
      const bounds = node.getBoundingClientRect();
      return bounds.height > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight;
    }).map(node => clean(node.innerText, 200)).filter(Boolean).slice(0, 12);
  page.viewport = clean([...new Set(visible)].join(' · '), 900);
  return page;
}

export function describePage(app, registry) {
  const page = capturePage(app.view, currentSurface(registry, app.view));
  const symbol = ['chart', 'ticker'].includes(app.view) ? app.symbol : null;
  const instrument = symbol && [symbol, app.tab].filter(Boolean).join(' · ');
  const context = { title: page.title, view: app.view, symbol, tab: app.tab, quote: page.quote?.symbol === symbol ? page.quote : null };
  return { page: context, text: [page.title, instrument, page.viewport && 'In view: ' + page.viewport, ...page.readings].filter(Boolean).join('\n').slice(0, 6000) };
}
