import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BarChart2, Info, Layers, Table as TableIcon } from 'lucide-react';
import { formatCurrency, formatVolume } from '@/utils/formatters';
import { ChartLoading, EmptyState, Hint, Metric, MetricGrid, SkeletonPanel, SkeletonRows } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { atmImpliedVol, buildStrikeRows, computeMaxPain, daysToExpiration, dteLabel, findAtmStrike } from './options/analytics';
import { ControlLabel } from './options/chartParts';
import { SideBySideChain, SingleTypeChain } from './options/OptionsChainTable';

import { useStockReport } from '../Assistant/surfaces';
import { optionsReport } from '../Assistant/stockReports';

const OptionsGraphs = lazy(() => import('./OptionsGraphs'));

function readPref(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export default function OptionsTab({ symbol = 'NVDA', optionsData, currentPrice, onSelectExpiration, loading }) {
  const [activeViewMode, setActiveViewMode] = useState(() => readPref('quantpulse_options_viewmode', 'graphs'));
  const [optionTypeView, setOptionTypeView] = useState(() => readPref('quantpulse_options_typeview', 'both'));
  const [strikeFilter, setStrikeFilter] = useState(() => readPref('quantpulse_options_strikefilter', 'near'));

  useEffect(() => {
    try {
      localStorage.setItem('quantpulse_options_viewmode', activeViewMode);
      localStorage.setItem('quantpulse_options_typeview', optionTypeView);
      localStorage.setItem('quantpulse_options_strikefilter', strikeFilter);
    } catch {
      /* storage unavailable */
    }
  }, [activeViewMode, optionTypeView, strikeFilter]);

  const expirations = useMemo(() => optionsData?.expirations || [], [optionsData]);
  const selected_expiration = optionsData?.selected_expiration;
  const calls = useMemo(() => optionsData?.calls || [], [optionsData]);
  const puts = useMemo(() => optionsData?.puts || [], [optionsData]);
  const summary = useMemo(() => optionsData?.summary || {}, [optionsData]);

  // Expiration choices, excluding expired dates.
  const expirationOptions = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return expirations
      .map((exp) => {
        const dte = dteLabel(exp);
        return { value: exp, dte, isExpired: dte === 'Expired' || exp < todayStr };
      })
      .filter((item) => !item.isExpired);
  }, [expirations]);

  // If the selected expiration has expired, advance to the first valid one.
  useEffect(() => {
    if (expirationOptions.length > 0 && selected_expiration && onSelectExpiration) {
      const isSelectedValid = expirationOptions.some((opt) => opt.value === selected_expiration);
      if (!isSelectedValid) onSelectExpiration(expirationOptions[0].value);
    }
  }, [expirationOptions, selected_expiration, onSelectExpiration]);

  // Spot for the chain. ETF proxies (SPY, DIA, IJR…) use their own price rather than the parent index.
  const effectiveSpotPrice = useMemo(() => {
    if (optionsData?.underlying_price && typeof optionsData.underlying_price === 'number' && optionsData.underlying_price > 0) {
      return optionsData.underlying_price;
    }
    const allStrikes = [...calls, ...puts].map((c) => c.strike).filter((s) => typeof s === 'number');
    if (allStrikes.length > 0) {
      const minStrike = Math.min(...allStrikes);
      const maxStrike = Math.max(...allStrikes);
      if (currentPrice && (currentPrice > maxStrike * 1.8 || currentPrice < minStrike * 0.5)) {
        const sorted = [...allStrikes].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
      }
    }
    return currentPrice || 100;
  }, [optionsData, currentPrice, calls, puts]);

  // Derived chain stats: ATM IV, expected move, max pain.
  const derived = useMemo(() => {
    const rows = buildStrikeRows(calls, puts);
    const atm = findAtmStrike(rows, effectiveSpotPrice);
    const zeroOI = (summary.total_call_open_interest ?? 0) === 0 && (summary.total_put_open_interest ?? 0) === 0;
    const maxPain = computeMaxPain(rows, { useVolume: zeroOI, fallback: atm });
    const iv = atmImpliedVol(rows, atm);
    const days = Math.max(1, daysToExpiration(selected_expiration) ?? 1);
    const move = iv && effectiveSpotPrice ? effectiveSpotPrice * iv * Math.sqrt(days / 365) : null;
    return { maxPain, iv, move, zeroOI };
  }, [calls, puts, effectiveSpotPrice, summary, selected_expiration]);

  // Strike filter for the chain table.
  const { filteredCalls, filteredPuts, sortedStrikes } = useMemo(() => {
    const filterContracts = (contracts, isCall) => {
      const filtered = contracts.filter((c) => {
        const strike = c.strike;
        if (!strike) return false;
        if (strikeFilter === 'near' && effectiveSpotPrice) {
          return Math.abs(strike - effectiveSpotPrice) / effectiveSpotPrice <= 0.2;
        }
        if (strikeFilter === 'itm') return isCall ? strike < effectiveSpotPrice : strike > effectiveSpotPrice;
        if (strikeFilter === 'otm') return isCall ? strike >= effectiveSpotPrice : strike <= effectiveSpotPrice;
        return true;
      });
      // Never leave the table empty: fall back to the full list.
      return filtered.length === 0 && contracts.length > 0 ? contracts : filtered;
    };
    const fc = filterContracts(calls, true);
    const fp = filterContracts(puts, false);
    return { filteredCalls: fc, filteredPuts: fp, sortedStrikes: buildStrikeRows(fc, fp) };
  }, [calls, puts, strikeFilter, effectiveSpotPrice]);

  function prepareChain(q) {
    if (activeViewMode === 'graphs') setActiveViewMode('table');
    setStrikeFilter('all');
    setOptionTypeView(q.side || 'both');
    if (q.expiration && q.expiration !== selected_expiration && expirationOptions.some(e => e.value === q.expiration)) {
      onSelectExpiration?.(q.expiration);
    }
  }
  const chainReady = q => activeViewMode !== 'graphs' && strikeFilter === 'all' && optionTypeView === (q.side || 'both') &&
    (!q.expiration || selected_expiration === q.expiration || !expirationOptions.some(e => e.value === q.expiration));
  useStockReport('options', optionsData, loading, q => optionsReport(optionsData, currentPrice, q), target => {
    if (!target.startsWith('strike_')) return false;
    setActiveViewMode('table'); setStrikeFilter('all'); setOptionTypeView('both');
    return true;
  }, prepareChain, chainReady);

  if (loading) {
    return (
      <div role="status" aria-label="Loading options data" aria-busy="true" className="flex flex-col gap-4">
        <SkeletonPanel />
        <Card>
          <CardContent className="pt-5">
            <SkeletonRows rows={8} />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!optionsData) {
    return <Card data-assistant-target="options"><EmptyState icon={Info} title="Options data unavailable" description="The option chain could not be loaded. Reopen this tab to try again." /></Card>;
  }

  if (!optionsData.has_options) {
    return (
      <Card data-assistant-target="options">
        <EmptyState icon={Info} title="No listed options" description={`${symbol} does not trade standard equity options on US exchanges.`} />
      </Card>
    );
  }

  const pcr = summary.put_call_volume_ratio;
  const pcrTone = pcr == null ? null : pcr < 0.7 ? 'gain' : pcr > 1.0 ? 'loss' : 'secondary';
  const showTable = activeViewMode === 'table' || activeViewMode === 'both';
  const showGraphs = activeViewMode === 'graphs' || activeViewMode === 'both';

  return (
    <div className="flex flex-col gap-4">
      {/* Expiration, key stats, view switch */}
      <Card data-assistant-target="options">
        <CardHeader className="flex-wrap items-end">
          <div className="flex flex-col gap-1.5">
            <ControlLabel>
              <Hint id="expiration">Expiration</Hint>
            </ControlLabel>
            <Select value={selected_expiration || undefined} onValueChange={(val) => onSelectExpiration?.(val)}>
              <SelectTrigger size="sm" className="min-w-52 font-mono tabular-nums" aria-label="Expiration date">
                <SelectValue placeholder="Select expiration" />
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {expirationOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="font-mono tabular-nums">
                    {opt.value}
                    <span className="ml-2 text-muted-foreground">{opt.dte}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Tabs value={activeViewMode} onValueChange={setActiveViewMode}>
            <TabsList variant="pill">
              <TabsTrigger value="graphs">
                <BarChart2 />
                Graphs
              </TabsTrigger>
              <TabsTrigger value="table">
                <TableIcon />
                Chain
              </TabsTrigger>
              <TabsTrigger value="both">
                <Layers />
                Both
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent>
          <MetricGrid cols={6}>
            <Metric
              label="Volume C / P"
              hint="option_volume"
              value={
                <>
                  <span className="text-gain">{formatVolume(summary.total_call_volume)}</span>
                  <span className="text-muted-foreground"> / </span>
                  <span className="text-loss">{formatVolume(summary.total_put_volume)}</span>
                </>
              }
            />
            <Metric
              label="Open int. C / P"
              hint="open_interest"
              value={`${formatVolume(summary.total_call_open_interest)} / ${formatVolume(summary.total_put_open_interest)}`}
            />
            <Metric
              label="P/C ratio"
              hint="put_call_ratio"
              value={
                <span className="inline-flex items-center gap-1.5">
                  {pcr != null ? pcr : '—'}
                  {pcr != null && (
                    <Badge variant={pcrTone}>{pcr < 0.7 ? 'Bullish' : pcr > 1.0 ? 'Bearish' : 'Neutral'}</Badge>
                  )}
                </span>
              }
            />
            <Metric label="ATM IV" hint="iv" value={derived.iv != null ? `${(derived.iv * 100).toFixed(1)}%` : null} />
            <Metric
              label="Expected move"
              hint="expected_move"
              value={derived.move != null ? `±${formatCurrency(derived.move)}` : null}
              sub={derived.move != null ? `±${((derived.move / effectiveSpotPrice) * 100).toFixed(1)}%` : null}
            />
            <Metric
              label={derived.zeroOI ? 'Max pain (vol)' : 'Max pain'}
              hint="max_pain"
              value={derived.maxPain != null ? formatCurrency(derived.maxPain) : null}
            />
          </MetricGrid>
        </CardContent>
      </Card>

      {showGraphs && (
        <Suspense fallback={<ChartLoading title="Preparing options charts" description="Loading open interest, volume and volatility views…" className="h-[320px] sm:h-[450px]" />}>
          <OptionsGraphs
            calls={calls}
            puts={puts}
            currentPrice={effectiveSpotPrice}
            selectedExpiration={selected_expiration}
            summary={summary}
          />
        </Suspense>
      )}

      {showTable && (
        <Card className="overflow-hidden">
          <CardHeader className="flex-wrap items-center">
            <CardTitle>Option chain</CardTitle>
            <div className="flex flex-wrap items-center gap-3">
              <ToggleGroup type="single" size="xs" value={strikeFilter} onValueChange={setStrikeFilter} aria-label="Strike range">
                <ToggleGroupItem value="near">Near (±20%)</ToggleGroupItem>
                <ToggleGroupItem value="itm">ITM</ToggleGroupItem>
                <ToggleGroupItem value="otm">OTM</ToggleGroupItem>
                <ToggleGroupItem value="all">All</ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup type="single" size="xs" value={optionTypeView} onValueChange={setOptionTypeView} aria-label="Contract type">
                <ToggleGroupItem value="both">Calls & puts</ToggleGroupItem>
                <ToggleGroupItem value="calls">
                  Calls <span className="font-mono tabular-nums opacity-70">{filteredCalls.length}</span>
                </ToggleGroupItem>
                <ToggleGroupItem value="puts">
                  Puts <span className="font-mono tabular-nums opacity-70">{filteredPuts.length}</span>
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </CardHeader>
          <div className="border-t">
            {optionTypeView === 'both' ? (
              <SideBySideChain rows={sortedStrikes} spot={effectiveSpotPrice} />
            ) : (
              <SingleTypeChain contracts={optionTypeView === 'calls' ? filteredCalls : filteredPuts} type={optionTypeView} />
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
