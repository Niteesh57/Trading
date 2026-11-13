/**
 * Benchmarks offered in Compare mode. ETFs are used for most entries because they are investable and, with the
 * "adjusted prices" setting on, include dividends (total-return style). Cash indices are price-return only.
 */
export const DEFAULT_BENCHMARK = 'SPY';

export const BENCHMARK_GROUPS = [
  {
    label: 'US broad market',
    items: [
      { symbol: 'SPY', name: 'S&P 500' },
      { symbol: 'QQQ', name: 'Nasdaq-100' },
      { symbol: 'DIA', name: 'Dow Jones 30' },
      { symbol: 'IWM', name: 'Russell 2000 (small cap)' },
      { symbol: 'MDY', name: 'S&P MidCap 400' },
      { symbol: 'IJR', name: 'S&P SmallCap 600' },
      { symbol: 'VTI', name: 'Total US market' },
    ],
  },
  {
    label: 'Style & factor',
    items: [
      { symbol: 'IWF', name: 'Russell 1000 Growth' },
      { symbol: 'IWD', name: 'Russell 1000 Value' },
      { symbol: 'MTUM', name: 'Momentum factor' },
      { symbol: 'QUAL', name: 'Quality factor' },
      { symbol: 'USMV', name: 'Minimum volatility' },
    ],
  },
  {
    label: 'Sectors (SPDR)',
    items: [
      { symbol: 'XLK', name: 'Technology' },
      { symbol: 'XLF', name: 'Financials' },
      { symbol: 'XLE', name: 'Energy' },
      { symbol: 'XLV', name: 'Health care' },
      { symbol: 'XLY', name: 'Consumer discretionary' },
      { symbol: 'XLP', name: 'Consumer staples' },
      { symbol: 'XLI', name: 'Industrials' },
      { symbol: 'XLB', name: 'Materials' },
      { symbol: 'XLU', name: 'Utilities' },
      { symbol: 'XLRE', name: 'Real estate' },
      { symbol: 'XLC', name: 'Communication services' },
    ],
  },
  {
    label: 'Industries',
    items: [
      { symbol: 'SMH', name: 'Semiconductors' },
      { symbol: 'IBB', name: 'Biotechnology' },
      { symbol: 'KRE', name: 'Regional banks' },
    ],
  },
  {
    label: 'International',
    items: [
      { symbol: 'ACWI', name: 'MSCI All Country World' },
      { symbol: 'EFA', name: 'Developed markets ex-US' },
      { symbol: 'EEM', name: 'Emerging markets' },
      { symbol: 'VGK', name: 'Europe' },
      { symbol: 'EWJ', name: 'Japan' },
    ],
  },
  {
    label: 'Bonds, commodities & dollar',
    items: [
      { symbol: 'AGG', name: 'US aggregate bonds' },
      { symbol: 'TLT', name: '20+ year Treasuries' },
      { symbol: 'HYG', name: 'High-yield corporate bonds' },
      { symbol: 'GLD', name: 'Gold' },
      { symbol: 'USO', name: 'Crude oil' },
      { symbol: 'UUP', name: 'US dollar index' },
    ],
  },
  {
    label: 'Cash indices (price return)',
    items: [
      { symbol: '^GSPC', name: 'S&P 500 index' },
      { symbol: '^NDX', name: 'Nasdaq-100 index' },
      { symbol: '^DJI', name: 'Dow Jones index' },
      { symbol: '^RUT', name: 'Russell 2000 index' },
    ],
  },
];

const BY_SYMBOL = new Map(BENCHMARK_GROUPS.flatMap((g) => g.items).map((i) => [i.symbol, i]));

export const benchmarkName = (symbol) => BY_SYMBOL.get(symbol)?.name || null;
export const isKnownBenchmark = (symbol) => BY_SYMBOL.has(symbol);

/** SPY has no meaningful RS against itself: use QQQ there. */
export const defaultBenchmarkFor = (symbol) => (String(symbol).toUpperCase() === DEFAULT_BENCHMARK ? 'QQQ' : DEFAULT_BENCHMARK);
