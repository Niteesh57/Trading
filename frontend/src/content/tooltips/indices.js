/** Extra tooltip entries for the indices area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  contribution_pts: { title: 'Point contribution', body: 'How many index points this stock added or removed today, based on its weight and price move.' },
  index_drag: { title: 'Top drag', body: 'Members pulling the index down the most today, by point contribution.' },
  index_boost: { title: 'Top boost', body: 'Members lifting the index the most today, by point contribution.' },
  weight_method: { title: 'Weighting', body: 'How members are weighted: by market cap (bigger companies count more) or by share price.' },
  unchanged: { title: 'Unchanged', body: 'Number of index members flat on the day.' },
  index_total_cap: { title: 'Total market cap', body: 'Combined market value of all index members.' },
  market_notes: { title: 'Market notes', body: 'Short observations generated from today’s breadth, movers and options data.' },
};
