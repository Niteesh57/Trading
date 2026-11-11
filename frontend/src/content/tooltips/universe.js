/** Extra tooltip entries for the universe area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  investor_portfolio_value: {
    title: 'Reported portfolio',
    body: 'Total market value of the positions disclosed in the latest SEC filing (13F or Form 4).',
  },
  net_worth: { title: 'Net worth', body: 'Estimated personal wealth from public sources such as Forbes or Bloomberg.' },
  holdings_count: { title: 'Holdings', body: 'Number of distinct stocks in the reported portfolio.' },
  top_holding: { title: 'Top holding', body: 'Largest position in the portfolio by market value.' },
  portfolio_weight: { title: 'Portfolio weight', body: "Position's share of the total reported portfolio value." },
  reported_shares: { title: 'Shares', body: 'Number of shares held as of the filing date.' },
  shares_change: { title: 'Position change', body: 'Percentage change in shares held since the previous filing.' },
  filing_source: { title: 'Filing', body: 'Filing date or source document the position was taken from.' },
  cik: { title: 'CIK', body: 'Central Index Key: the SEC identifier used to look up this filer on EDGAR.' },
};
