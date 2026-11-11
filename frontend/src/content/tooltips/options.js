/** Extra tooltip entries for the options area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  call_wall: { title: 'Call wall', body: 'Strike with the most call open interest (or volume before OI settles). Often acts as resistance.' },
  put_floor: { title: 'Put floor', body: 'Strike with the most put open interest (or volume before OI settles). Often acts as support.' },
  volume_profile: { title: 'Volume by strike', body: 'Call and put contracts traded today at each strike.' },
  max_profit: { title: 'Max profit', body: 'Largest possible gain for the position at expiration.' },
  max_loss: { title: 'Max loss', body: 'Largest possible loss for the position at expiration.' },
  net_premium: { title: 'Net premium', body: 'Total premium paid (or credit received) to open the position, for all contracts.' },
  pnl_target: { title: 'P&L at target', body: 'Profit or loss at expiration if the stock finishes at the target price.' },
};
