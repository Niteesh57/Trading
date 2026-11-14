/**
 * Content of the "Release notes" dialog. This is the only file to edit for a new release:
 * bump `version` and `date`, then rewrite `sections` and (when status changes) `CONNECTORS`.
 * The dialog UI lives in components/ReleaseNotes and never needs to change.
 *
 * Section `type` is one of: 'new' | 'improved' | 'fixed'.
 * Connector `icon` is one of: 'claude' | 'chatgpt' | 'whatsapp' (see components/ReleaseNotes/ConnectorIcons.jsx).
 */

export const RELEASE = {
  version: '1.80',
  date: 'Nov 13, 2026',
  title: 'Compare stocks, benchmarks and stock insights',
  summary:
    'Compare a stock with peers and benchmarks right on the chart, read third-party research on every stock page, and get full-screen charts for indices.',
  sections: [
    {
      type: 'new',
      items: [
        {
          title: 'Compare mode',
          description:
            'Overlay up to 4 other symbols on the chart as % return from the first bar of the range. Search by ticker or company name. Available on the stock chart, the index chart and the full-screen chart.',
        },
        {
          title: 'Benchmarks and relative strength',
          description:
            'Measure a stock against the market, a sector, another region, bonds or gold, or search any ticker as your own benchmark. Turn on the relative strength pane to see when the stock is beating or lagging it.',
        },
        {
          title: 'Stock insights',
          description:
            'A new Insights card above About on every stock page: technical outlook, support and resistance, valuation, analyst rating and target price, bull and bear case, and company scores versus the sector.',
        },
        {
          title: 'Research reports and SEC filings',
          description: 'Open the full analyst reports and recent SEC filings on Yahoo Finance straight from the Insights card.',
        },
        {
          title: 'Full screen for indices',
          description: 'The S&P 500, Nasdaq, Dow and other index charts now open in the full-screen chart workspace.',
        },
      ],
    },
    {
      type: 'improved',
      items: [
        {
          title: 'Cleaner lists',
          description: 'Search results and the universe grid no longer show a stored price. The live price is on the stock page.',
        },
        {
          title: 'Wider About section',
          description: 'The company description now fills the card and flows into two columns on large screens.',
        },
        {
          title: 'More tooltips',
          description: 'Hover help on the new Compare controls and every Insights section.',
        },
        {
          title: 'Benchmark picker',
          description: 'The benchmark list uses the same dropdown style as the rest of the app, grouped by market, sector, international and more.',
        },
      ],
    },
    {
      type: 'fixed',
      items: [
        {
          title: 'Missing company logos',
          description: 'A logo that failed to load once no longer stays as text for the whole session. It retries, and failures are forgotten after a few minutes.',
        },
      ],
    },
  ],
};
export const CONNECTORS = {
  title: 'Connectors',
  description: 'Bring Advanced Formula into the tools you already use.',
  items: [
    {
      id: 'claude',
      icon: 'claude',
      name: 'Claude',
      hint: 'Connect this website to Claude to ask questions about your portfolio and get insights on your holdings and watchlists.',
    },
    {
      id: 'chatgpt',
      icon: 'chatgpt',
      name: 'ChatGPT',
      hint: 'Connect this website to ChatGPT to review your portfolio, strategies and market data in a conversation.',
    },
    {
      id: 'whatsapp',
      icon: 'whatsapp',
      name: 'WhatsApp',
      hint: 'Get portfolio insights and price alerts from this website straight to your WhatsApp.',
    },
  ],
};
