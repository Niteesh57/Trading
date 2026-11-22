import { useMemo, useState } from 'react';
import { Activity, BarChart2, Layers, Target } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/shared';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  buildStrikeRows,
  computeMarketStructure,
  computeMaxPain,
  computeStrategyPayoff,
  findAtmStrike,
  selectVisibleStrikes,
} from './options/analytics';
import { LEFT, PLOT_W } from './options/chartGeometry';
import MarketStructureStats from './options/MarketStructureStats';
import OpenInterestChart from './options/OpenInterestChart';
import VolumeChart from './options/VolumeChart';
import IvSmileChart from './options/IvSmileChart';
import PayoffSimulator from './options/PayoffSimulator';

export default function OptionsGraphs({ calls = [], puts = [], currentPrice = 100, selectedExpiration = '', summary = {} }) {
  const [activeGraph, setActiveGraph] = useState('open_interest'); // open_interest | volume | iv_smile | payoff
  const [layoutMode, setLayoutMode] = useState('diverging'); // diverging | side_by_side | stacked
  const [strikeRangeMode, setStrikeRangeMode] = useState('active'); // tight | active | broad | all | slider
  const [strikeCountSlider, setStrikeCountSlider] = useState(20);

  // Strategy payoff state
  const [selectedStrategy, setSelectedStrategy] = useState('long_call');
  const [contractQty, setContractQty] = useState(1);
  const [customPriceTarget, setCustomPriceTarget] = useState(currentPrice || 100);

  // Open interest is 0 for intraday daily index contracts until OCC clears overnight.
  const hasZeroOI = useMemo(
    () => (summary?.total_call_open_interest ?? 0) === 0 && (summary?.total_put_open_interest ?? 0) === 0,
    [summary]
  );

  const strikesData = useMemo(() => buildStrikeRows(calls, puts), [calls, puts]);
  const atmStrike = useMemo(() => findAtmStrike(strikesData, currentPrice), [strikesData, currentPrice]);
  const marketStructure = useMemo(() => computeMarketStructure(strikesData), [strikesData]);
  const maxPain = useMemo(
    () => computeMaxPain(strikesData, { useVolume: marketStructure.isVolumeBased, fallback: atmStrike }),
    [strikesData, atmStrike, marketStructure.isVolumeBased]
  );

  const visibleStrikes = useMemo(
    () => selectVisibleStrikes(strikesData, currentPrice, strikeRangeMode, strikeCountSlider),
    [strikesData, currentPrice, strikeRangeMode, strikeCountSlider]
  );

  const maxVol = useMemo(() => {
    const peak = Math.max(1, ...visibleStrikes.map((d) => Math.max(d.call?.volume || 0, d.put?.volume || 0)));
    return peak * 1.15;
  }, [visibleStrikes]);

  // When OI is zero the OI chart plots volume, so scale by volume.
  const maxOI = useMemo(() => {
    if (hasZeroOI) return maxVol;
    const peak = Math.max(1, ...visibleStrikes.map((d) => Math.max(d.call?.openInterest || 0, d.put?.openInterest || 0)));
    return peak * 1.15;
  }, [visibleStrikes, hasZeroOI, maxVol]);

  // Bar-chart geometry shared by the OI and volume charts.
  const geom = useMemo(() => {
    const numBars = visibleStrikes.length;
    const step = numBars > 0 ? PLOT_W / numBars : 10;

    let spotX = null;
    if (currentPrice && numBars) {
      const first = visibleStrikes[0].strike;
      const last = visibleStrikes[numBars - 1].strike;
      if (currentPrice >= first && currentPrice <= last) {
        let prevIdx = 0;
        for (let i = 0; i < numBars - 1; i++) {
          if (visibleStrikes[i].strike <= currentPrice && visibleStrikes[i + 1].strike >= currentPrice) {
            prevIdx = i;
            break;
          }
        }
        const s1 = visibleStrikes[prevIdx].strike;
        const s2 = visibleStrikes[prevIdx + 1]?.strike ?? s1;
        const ratio = s2 === s1 ? 0 : (currentPrice - s1) / (s2 - s1);
        const cx1 = LEFT + (prevIdx + 0.5) * step;
        const cx2 = LEFT + (prevIdx + 1.5) * step;
        spotX = cx1 + ratio * (cx2 - cx1);
      }
    }

    const maxPainIdx = visibleStrikes.findIndex((d) => d.strike === maxPain);
    const maxPainX = maxPainIdx >= 0 ? LEFT + (maxPainIdx + 0.5) * step : null;

    // A 4–5 digit strike label needs ~62px of horizontal room.
    const labelStride = numBars <= 0 ? 1 : Math.max(1, Math.ceil(62 / Math.max(step, 1)));

    return { step, spotX, maxPainX, labelStride };
  }, [visibleStrikes, currentPrice, maxPain]);

  // Strikes used by the strategy presets.
  const otmCallStrike = useMemo(() => {
    const higher = strikesData.filter((d) => d.strike > currentPrice);
    return higher.length ? higher[Math.min(1, higher.length - 1)].strike : atmStrike;
  }, [strikesData, currentPrice, atmStrike]);

  const otmPutStrike = useMemo(() => {
    const lower = strikesData.filter((d) => d.strike < currentPrice);
    return lower.length ? lower[Math.max(0, lower.length - 2)].strike : atmStrike;
  }, [strikesData, currentPrice, atmStrike]);

  const farOtmCallStrike = useMemo(() => {
    const higher = strikesData.filter((d) => d.strike > otmCallStrike);
    return higher.length ? higher[Math.min(2, higher.length - 1)].strike : otmCallStrike + 5;
  }, [strikesData, otmCallStrike]);

  const farOtmPutStrike = useMemo(() => {
    const lower = strikesData.filter((d) => d.strike < otmPutStrike);
    return lower.length ? lower[Math.max(0, lower.length - 2)].strike : Math.max(1, otmPutStrike - 5);
  }, [strikesData, otmPutStrike]);

  const strategyPayoff = useMemo(
    () =>
      computeStrategyPayoff({
        strategy: selectedStrategy,
        spot: currentPrice,
        rows: strikesData,
        atmStrike,
        otmCallStrike,
        otmPutStrike,
        farOtmCallStrike,
        farOtmPutStrike,
        qty: contractQty,
        target: customPriceTarget,
      }),
    [selectedStrategy, currentPrice, strikesData, atmStrike, otmCallStrike, otmPutStrike, farOtmCallStrike, farOtmPutStrike, contractQty, customPriceTarget]
  );

  const barProps = {
    strikes: visibleStrikes,
    totalStrikes: strikesData.length,
    geom,
    currentPrice,
    atmStrike,
    summary,
    layoutMode,
    onLayoutChange: setLayoutMode,
    strikeRangeMode,
    onStrikeRangeChange: setStrikeRangeMode,
    strikeCountSlider,
    onStrikeCountChange: setStrikeCountSlider,
  };

  if (!strikesData.length) {
    return <Card><EmptyState title="No options chart data" description="There are no contracts available for this expiration. Choose another expiration to view its charts." /></Card>;
  }

  return (
    <Tabs value={activeGraph} onValueChange={setActiveGraph} className="gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4 pt-4">
          <TabsList variant="pill" className="max-w-full overflow-x-auto">
            <TabsTrigger value="open_interest">
              <Layers />
              Open interest
            </TabsTrigger>
            <TabsTrigger value="volume">
              <BarChart2 />
              Volume
            </TabsTrigger>
            <TabsTrigger value="iv_smile">
              <Activity />
              IV smile
            </TabsTrigger>
            <TabsTrigger value="payoff">
              <Target />
              Payoff
            </TabsTrigger>
          </TabsList>
          <MarketStructureStats currentPrice={currentPrice} marketStructure={marketStructure} maxPain={maxPain} />
        </CardContent>
      </Card>

      <TabsContent value="open_interest">
        <OpenInterestChart
          {...barProps}
          maxOI={maxOI}
          maxPain={maxPain}
          marketStructure={marketStructure}
          hasZeroOI={hasZeroOI}
          selectedExpiration={selectedExpiration}
          onViewVolume={() => setActiveGraph('volume')}
        />
      </TabsContent>

      <TabsContent value="volume">
        <VolumeChart {...barProps} maxVol={maxVol} />
      </TabsContent>

      <TabsContent value="iv_smile">
        <IvSmileChart strikes={visibleStrikes} currentPrice={currentPrice} />
      </TabsContent>

      <TabsContent value="payoff">
        <PayoffSimulator
          payoff={strategyPayoff}
          currentPrice={currentPrice}
          selectedExpiration={selectedExpiration}
          strategy={selectedStrategy}
          onStrategyChange={setSelectedStrategy}
          qty={contractQty}
          onQtyChange={setContractQty}
          target={customPriceTarget}
          onTargetChange={setCustomPriceTarget}
        />
      </TabsContent>
    </Tabs>
  );
}
