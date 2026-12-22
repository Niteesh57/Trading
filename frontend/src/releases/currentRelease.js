/**
 * Content of the "Release notes" dialog. This is the only file to edit for a new release:
 * bump `version` and `date`, then rewrite `sections` and (when status changes) `CONNECTORS`.
 * The dialog UI lives in components/ReleaseNotes and never needs to change.
 *
 * `TEST_QUERIES` lists example assistant questions; add new ones when a feature ships.
 * Section `type` is one of: 'new' | 'improved' | 'fixed'.
 * Connector `icon` is one of: 'claude' | 'chatgpt' | 'whatsapp' (see components/ReleaseNotes/ConnectorIcons.jsx).
 */

export const RELEASE = {
  version: '1.82',
  date: 'Dec 20, 2026',
  title: 'Chart drawing, AI levels and four new premium strategies',
  summary:
    'Draw lines, levels and Fibonacci on the full-screen chart and let the AI test them. Four research-backed premium strategies join the Premium section, and a simpler top bar and a Super Tools section keep the Super Assistant one click away.',
  sections: [
    {
      type: 'new',
      items: [
        {
          title: 'Drawing tools on the full-screen chart',
          description:
            'Draw horizontal levels, trend lines, rays, Fibonacci retracements and zones. Move, recolour, label, lock or delete them, and undo with Ctrl+Z. Drawings are saved to your account and come back when you return to the stock.',
        },
        {
          title: 'AI level analysis in chat',
          description:
            'Ask for support and resistance, trend lines, Fibonacci, double tops and bottoms, volume profile, monthly pivots, price channels or volume breakouts. The answer shows how often each level held or broke, whether it also shows on the weekly chart, and a chart you can add to your own with one click.',
        },
        {
          title: 'Four new premium strategies',
          description:
            '52-Week-High Momentum Breakout, RSI(2) Pullback, Momentum Leaders and Supertrend Trend Following. Each was tested with costs on years and stocks not used to choose its settings, and shows its current setup on the chart.',
        },
        {
          title: 'Momentum Leaders list',
          description: 'The rankings for Momentum Leaders list today\'s strongest stocks by volatility-adjusted 6- and 12-month momentum, as in the NSE Nifty200 Momentum 30 method.',
        },
        {
          title: 'Super Tools and Super Assistant',
          description: 'The assistant moved from the floating button to Super Tools at the bottom of the sidebar. Click it to open the full chat page, or double-click to open it as a side panel over the page you are on. Ctrl+Shift+Space still opens it from anywhere.',
        },
        {
          title: 'Portfolio risk and moving-average questions',
          description: 'Ask about concentration, sectors, beta, volatility and worst days in your portfolio, or which moving averages a stock respects and when it crossed them.',
        },
      ],
    },
    {
      type: 'improved',
      items: [
        {
          title: 'Simpler top bar',
          description: 'Pages are grouped into Markets, Research and My money. After you change page the menu folds to the current page and an arrow; click the arrow to open it sideways.',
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

/** Example questions for the Super Assistant, shown under "Test queries" in the dialog. Click one to copy it. */
export const TEST_QUERIES = {
  title: 'Test queries',
  description: 'Questions to try in the Super Assistant. Click one to copy it, then paste it into the chat.',
  groups: [
    {
      title: 'Levels',
      hint: 'Support, resistance, volume profile, pivots, channels and breakouts',
      queries: [
        'Find support and resistance for NVDA',
        'Show the volume profile for AAPL. Where is the point of control?',
        'What are the monthly pivot points for MSFT?',
        'Draw a price channel for TSLA',
        'Any volume-confirmed breakouts on AMD recently?',
        'Is there a double top or double bottom on META?',
        'Fibonacci retracement of the last big swing on AMZN',
        'Do NVDA\'s support levels also show on the weekly chart?',
        'Only show pivots and volume profile for GOOGL',
      ],
    },
    {
      title: 'Your drawings',
      hint: 'Draw a line, zone or Fibonacci on the full-screen chart first',
      queries: [
        'Is my level working on AAPL?',
        'Is the trend line I drew on TSLA holding?',
        'Test my Fibonacci on NVDA',
        'Where should I buy MSFT?',
      ],
    },
    {
      title: 'Moving averages',
      queries: [
        'Is AAPL above its 50 and 200-day average?',
        'Is the 200-day acting as support for NVDA?',
        'Any golden cross or death cross on AMD?',
      ],
    },
    {
      title: 'Portfolio and risk',
      queries: [
        'How risky is my portfolio?',
        'What is my portfolio beta and worst drawdown?',
        'Which of my stocks move together?',
        'How did my portfolio do against the S&P 500 this year?',
        'Show my positions and P&L',
      ],
    },
    {
      title: 'Premium strategies',
      queries: [
        'Which stocks work best with the Momentum Leaders strategy?',
        'Top stocks for the 52-week-high breakout',
        'Where is RSI(2) pullback most profitable?',
        'Supertrend rankings: best stocks',
        'Backtest Supertrend on AAPL over 5 years',
        'What strategies are available?',
      ],
    },
    {
      title: 'Scans and screens',
      queries: [
        'Stocks with RSI under 30 in the S&P 500',
        'MACD bullish crossovers today',
        'Bollinger squeeze stocks',
        'Strongest trends by ADX',
        'Gap-up stocks today',
        'Unusual volume stocks today',
        'Top performers this month',
        'Sector performance this week',
      ],
    },
    {
      title: 'Stocks and market',
      queries: [
        'Explain NVDA',
        'Compare AAPL, MSFT and GOOGL',
        'Strongest stocks today',
        'Biggest gainers and losers',
        'News on TSLA',
        'Earnings this week',
        'What does Warren Buffett hold?',
      ],
    },
    {
      title: 'Options',
      queries: [
        'Option chain for AAPL',
        'Most tradable NVDA options',
      ],
    },
    {
      title: 'Follow-ups',
      hint: 'Ask these one after another in the same chat',
      queries: [
        'Find support for AAPL',
        'Now the weekly',
        'What about MSFT?',
      ],
    },
  ],
};
