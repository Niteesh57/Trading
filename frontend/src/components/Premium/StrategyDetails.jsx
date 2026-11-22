import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Hint } from '@/components/shared';
import { fmtMoney, fmtNum, fmtPct, fmtTime } from './premiumFormat';

const display = (value) => Array.isArray(value) ? (value.join(', ') || 'None') : String(value ?? '—').replace(/_/g, ' ');

/** Explain the exact parameters returned by the engine, rather than an assumed preset. */
export default function StrategyDetails({ strategy, data, selectedTrade, intraday }) {
  if (!data?.available) return null;
  const s = data.settings;
  const volume = strategy.id === 'p2';
  const confluence = strategy.id === 'p3';
  const bx = data.bx;
  const i = (bx?.times?.length || 0) - 1;
  const trend = { 1: 'Uptrend', '-1': 'Downtrend', 0: 'Unresolved / compression' }[data.structure?.trend] || 'Unavailable';
  const profileFrame = data.interval === '1d' ? 'completed weekly bars' : data.interval === '1wk' ? 'previous weekly bars' : 'completed daily bars';
  const t = selectedTrade;
  const exitFills = (t?.exits || []).filter((exit) => exit.reason !== 'open_at_end');
  const terminalMark = (t?.exits || []).find((exit) => exit.reason === 'open_at_end');
  const runnerRule = {
    bx_higher_low: `After T1, exit the remainder on a confirmed higher histogram low below zero for shorts, or a lower high above zero for longs. Pivot confirmation takes ${s.bx_pivot ?? 2} later bars; the exit fills at the next open.`,
    bx_turn: 'After T1, exit the remainder at the next open after the signal turns upward below zero for shorts, or downward above zero for longs.',
    bx_rise: 'After T1, exit the remainder at the next open after a rising negative histogram bar for shorts, or a falling positive bar for longs.',
    none: 'No momentum exit is enabled for the remainder; stop and structure-reversal exits still apply.',
  }[s.t2_rule];
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold">How this strategy works</h3>
          <Badge variant="secondary">Historical simulation</Badge>
        </div>
        <div className="grid gap-4 text-xs leading-relaxed md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h4 className="font-medium">Entry and exit rules</h4>
            {volume ? (
              <>
                <p>Enabled setups: {display(s.setups)}. A bounce buys at {s.entry === 'poc' ? 'the point of control' : 'the top of the volume block'} after a pullback. A breakout waits for a close above a thick block and enters at the next open. Entries use the profile available before the decision.</p>
                <p>The target is the next qualifying thick block across at least {s.gap_rows} consecutive thin rows, or the profile boundary when the pocket reaches its edge. Minimum reward:risk is {fmtNum(s.min_rr, 1)}:1.</p>
                <p>The stop is {fmtNum(s.stop_buffer_atr)} ATR(14) below the block&apos;s bottom for a bounce, or below its top for a breakout. A close below it exits at the next open; losses can exceed the planned risk. {s.max_hold_bars ? `The time stop is ${s.max_hold_bars} bars.` : 'No time stop is enabled.'} B-Xtrender confirmation: {display(s.require_bx)}.</p>
              </>
            ) : (
              <>
                <p>A swing needs {s.pivot_left} bars to its left and {s.pivot_right} bars to its right. It becomes known only after those {s.pivot_right} later bars close. A {s.bos_mode === 'close' ? 'close' : 'wick'} beyond a confirmed swing establishes the structure break.</p>
                <p>Direction: {display(s.direction)}. The leg must span at least {fmtNum(s.min_leg_atr, 1)} ATR(14). Entry is at retracement {s.entry_level}; {s.fill_mode === 'touch' ? 'a touch models a resting limit fill' : 'a close within the entry zone schedules the next opening fill'}. Minimum reward:risk is {fmtNum(s.min_rr, 1)}:1.</p>
                <p>The protective stop is at the swing extreme with the configured buffer. {s.stop_mode === 'smz_close' ? 'An additional close beyond the deep zone schedules an exit at the next open.' : ''} Take {fmtPct(s.t1_fraction * 100)} at the equal high/low. Stop after target: {display(s.after_t1_stop)}. {s.t1_fraction < 1 ? runnerRule : ''}</p>
                {confluence && <p>Confluence uses {s.htf_bars_back} {profileFrame}. Required checks: {display(s.require)}. At least {s.min_score} of volume block, POC, thin path and B-Xtrender direction must pass. These checks filter entries; they do not establish a probability of success.</p>}
              </>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h4 className="font-medium">Indicator calculations</h4>
            <p>B-Xtrender short = RSI({s.bx_short_l3}) of EMA({s.bx_short_l1}) − EMA({s.bx_short_l2}), minus 50. Its signal is a T3 smoother (length 5, factor 0.7). Positive/negative values indicate relative momentum; brighter histogram bars move further in that direction.</p>
            <p>ATR(14) smooths true range using Wilder&apos;s method. True range includes gaps from the previous close. Missing warm-up values are unavailable, not zero.</p>
            {(volume || confluence) && <p>The volume profile spreads each candle&apos;s volume across its high–low range into {s.rows} rows. This is an estimate from candles, not trade-by-trade volume. The largest row is the POC. Thick/thin rows use {s.thick_mult}× / {s.thin_mult}× the median of positive-volume rows; value area contains about {fmtPct(s.value_area * 100)} of volume.</p>}
            {volume ? (data.profile ? <p>Latest profile: POC {fmtNum(data.profile.poc)}; value area {fmtNum(data.profile.val)}–{fmtNum(data.profile.vah)}, using {s.bars_back} bars. This snapshot is not the historical profile at every trade.</p> : <p>The current volume profile is unavailable; review the data-quality notes. Earlier historical trades may still be shown.</p>) : <>
              <p>Market structure on {data.window.to}: {trend}. A structure exit closes an existing position after a confirmed reversal.</p>
              <p>B-Xtrender readings: short-term momentum {fmtNum(bx?.short?.[i])}, longer-term momentum {fmtNum(bx?.long?.[i])}, signal line {fmtNum(bx?.signal?.[i])}.</p>
            </>}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Simulation starts with {fmtMoney(s.initial_capital)}, sizes positions to {fmtPct(s.risk_pct, 2)} of equity in planned entry-to-stop risk, and caps position notional at account equity. This is a sizing target, not a maximum loss. Fees {fmtPct(s.fee_pct, 2)} and slippage {fmtPct(s.slippage_pct, 2)} per side are model inputs. Gap risk, short borrowing and real liquidity can change executable results. The visible range crops the chart; statistics use all loaded history.
        </p>
        {(data.data_quality || data.methodology) && (
          <div className="flex flex-col gap-1 text-[11px] leading-relaxed text-muted-foreground">
            {data.data_quality && <p>{data.data_quality.source} · {data.data_quality.adjusted ? 'Adjusted prices' : 'Unadjusted prices'} · {data.data_quality.input_bars ?? data.bars} input bars · {data.data_quality.excluded_incomplete_bars ?? 0} unfinished/out-of-session bars excluded. Last completed bar: {data.data_quality.last_completed_bar || 'Unavailable'}.</p>}
            {data.methodology?.execution && <p>{data.methodology.execution}</p>}
            {data.methodology?.split && <p>{data.methodology.split}</p>}
            <p>Validation: {display(data.methodology?.validation_status || 'exploratory')}. Engine: {data.methodology?.engine_version || 'Unversioned'}. {data.data_quality?.fetched_at ? `Data fetched ${data.data_quality.fetched_at}.` : ''}</p>
          </div>
        )}
        <details className="rounded-lg border px-3 py-2">
          <summary className="cursor-pointer text-xs font-medium">All effective settings for this run</summary>
          <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
            {strategy.settings.map((field) => (
              <div key={field.key} className="flex min-w-0 justify-between gap-3">
                <dt className="text-muted-foreground"><Hint label={field.help || field.label}>{field.label}</Hint></dt>
                <dd className="text-right font-mono tabular-nums">{display(s[field.key])}</dd>
              </div>
            ))}
          </dl>
        </details>
        {t && (
          <div className="flex flex-col gap-2 rounded-lg border px-3 py-3 text-xs leading-relaxed" aria-live="polite">
            <h4 className="font-medium">Selected {t.kind || t.side} trade · {fmtTime(t.entry, intraday)}</h4>
            {t.decision && <p>Decision bar: {fmtTime(t.decision, intraday)}. Simulated entry bar: {fmtTime(t.entry, intraday)}. Times identify bars, not exact intrabar execution times.</p>}
            <p>Entry {fmtNum(t.entry_px)} · initial stop {fmtNum(t.stop_px)} · first target {fmtNum(t.t1_px ?? t.target_px)} · planned reward:risk {fmtNum(t.planned_rr, 1)}:1. {t.zone_id ? `Zone ${t.zone_id}.` : ''}</p>
            {t.active_stop_px != null && t.active_stop_px !== t.stop_px && <p>Stop after adjustment: {fmtNum(t.active_stop_px)}.</p>}
            {t.info?.block && <p>Entry volume block: {t.info.block.map((v) => fmtNum(v)).join('–')}.</p>}
            {t.confluence && <p>Entry confirmations: {Object.entries(t.confluence).filter(([key]) => key !== 'score').map(([key, value]) => `${display(key)} ${value ? 'passed' : 'failed'}`).join(' · ')}. Score: {t.confluence.score}/4.</p>}
            <p>Simulated exit fills: {exitFills.length ? exitFills.map((x) => `${fmtPct(x.frac * 100)} at ${fmtNum(x.px)} (${display(x.reason)})`).join('; ') : 'None'}.</p>
            {terminalMark && <p className="text-muted-foreground">Remaining position: {fmtPct(terminalMark.frac * 100)} valued at {fmtNum(terminalMark.px)} at the end of the data, including estimated liquidation costs in the reported result. This is a valuation mark; it did not receive a strategy exit signal.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
