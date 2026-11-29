import assert from 'node:assert/strict';
import test from 'node:test';
import { financialReport, holdingsReport, optionsReport, estimateTarget } from '../src/components/Assistant/stockReports.js';
import { speechText } from '../src/components/Assistant/voices.js';

const periods = ['2026-06-30', '2025-06-30', '2024-06-30', '2023-06-30'];
const annual = { periods, metrics: [
  { name: 'Net Income', values: Object.fromEntries(periods.map((p, i) => [p, [15, 5, -3, 0][i]])) },
  { name: 'Operating Expense', values: Object.fromEntries(periods.map((p, i) => [p, [9, 5, 6, null][i]])) },
] };

test('annual comparisons use the named fiscal year, retain zero, and never substitute a missing base', () => {
  const data = { income_statement: { annual } };
  const facts = financialReport(data, { year: 2025, history: true });
  assert.equal(facts.base_year, 2024);
  assert.equal(facts.rows[0].value, 5);
  assert.equal(facts.rows[0].previous, -3);
  assert.equal(facts.rows[0].older, 0);
  assert.equal(facts.rows[1].sentiment, 'beneficial');
  assert.equal(facts.rows[1].older, null);
  assert.deepEqual(financialReport(data, { year: 2025, base_year: 2020 }).rows, []);
});

test('volume rankings use the whole selected expiration, distinguish zero from missing and preserve the actual strike target', () => {
  const chain = { has_options: true, selected_expiration: '2026-12-18', underlying_price: 100,
    calls: [{ strike: 170, volume: 200 }, { strike: 95, volume: 10 }, { strike: 110, volume: null }],
    puts: [{ strike: 170, volume: 0 }, { strike: 95, volume: 190 }, { strike: 110, volume: 800 }] };
  const facts = optionsReport(chain, null, {});
  assert.equal(facts.tied, 2);
  assert.deepEqual(facts.rows.map(r => r.strike), [95, 170]);
  assert.equal(facts.rows[1].puts, 0);
  assert.equal(optionsReport(chain, 100, { side: 'puts' }).rows[0].target, 'strike_110');
  assert.deepEqual(optionsReport(chain, 100, { expiration: '2026-12-25' }).rows, []);
  assert.equal(optionsReport({}, null, {}).spot, null);
});

test('a filing date and a spoken market time are legible, including when replaying old replies', () => {
  assert.equal(speechText('459,026,815 shares (2026-09-30T00:00:00).'), '459.03 million shares (30 September 2026).');
  assert.equal(speechText('2026-05-21T14:30:00Z'), '21 May 2026 at 2:30 PM UTC');
  assert.equal(speechText('$3.00 B and 0.1520%'), '$3 billion and 0.152%');
  const data = {institutional_holders:[{ Holder:'A', Shares:0, 'Date Reported':'2026-05-21T00:00:00-04:00' }]};
  assert.deepEqual([holdingsReport(data, {}).rows[0].shares, holdingsReport(data, {}).rows[0].reported], [0, '2026-05-21']);
  assert.notEqual(estimateTarget('eps', '0q'), estimateTarget('eps', '+1q'));
});
