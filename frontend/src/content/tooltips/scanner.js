/** Extra tooltip entries for the scanner area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  orb_15m: {
    title: 'Opening range breakout (15m)',
    body: 'Breakout means price is above the high of the first 15 minutes; breakdown means it is below the low.',
  },
  vwap_spread: { title: 'VWAP spread', body: 'How far the current price is above or below the session VWAP, in percent.' },
  spy_benchmark: { title: 'SPY benchmark', body: "Today's change in SPY, used as the market reference for these stocks." },
  win_rate: { title: 'Win rate', body: 'Share of past trades from this setup that closed with a profit.' },
};
