/**
 * Content of the "Release notes" dialog. This is the only file to edit for a new release:
 * bump `version` and `date`, then rewrite `sections` and (when status changes) `CONNECTORS`.
 * The dialog UI lives in components/ReleaseNotes and never needs to change.
 *
 * Section `type` is one of: 'new' | 'improved' | 'fixed'.
 * Connector `icon` is one of: 'claude' | 'chatgpt' | 'whatsapp' (see components/ReleaseNotes/ConnectorIcons.jsx).
 */

export const RELEASE = {
  version: '1.75',
  date: 'Nov 11, 2026',
  title: 'Strategy builder, backtesting and a faster data layer',
  summary:
    'Build your own rule-based strategies, backtest them on any chart, and enjoy a faster, more reliable app. The product is now called Advanced Formula.',
  sections: [
    {
      type: 'new',
      items: [
        {
          title: 'Strategy builder',
          description: 'Create strategies from indicator rules (entry and exit conditions), save them to your account and apply them to any chart.',
        },
        {
          title: 'Backtesting',
          description:
            'Run a strategy over historical candles and get a report with trades, win rate, profit factor, net profit, max drawdown and a buy-and-hold comparison.',
        },
        {
          title: '19 built-in strategies',
          description: 'Ready-made trend, momentum, breakout, mean-reversion and volume strategies (EMA cross, Supertrend, Bollinger, Donchian and more).',
        },
        {
          title: 'New chart workspace',
          description: 'A rebuilt chart with a side panel, indicator legend and status bar, and chart settings that are kept in the URL so you can share a view.',
        },
        {
          title: 'Mobile navigation',
          description: 'A bottom tab bar on phones and tablets for switching between Indices, Scanner, Events, Universe and Profiles.',
        },
        {
          title: 'Advanced Formula',
          description: 'New name, new logo and a refreshed sign-in screen.',
        },
      ],
    },
    {
      type: 'improved',
      items: [
        {
          title: 'Faster pages',
          description: 'Index constituents are cached for 5 minutes, database connections are kept warm, and the extra check before every query is gone (about 300 ms saved per query).',
        },
        {
          title: 'New database',
          description: 'Your data now lives on Supabase PostgreSQL, with connections that stay alive when idle.',
        },
        {
          title: 'Rebuilt indicator library',
          description: 'Momentum, trend, volume and volatility indicators are computed in batches, so charts with many indicators draw faster.',
        },
        {
          title: 'Live market stream',
          description: 'Quotes and candles update over a more efficient WebSocket connection.',
        },
        {
          title: 'Cleaner interface',
          description: 'Consistent buttons, dialogs, menus and tables across the app, and the Nasdaq index is now simply labelled "Nasdaq".',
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
