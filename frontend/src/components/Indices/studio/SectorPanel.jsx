import { memo, useState } from 'react';
import { LayoutGrid, Layers, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared/Hint';
import { PriceChange } from '@/components/shared';
import { cn } from '@/lib/utils';
import SectorTreemap from '../SectorTreemap';

const SectorCard = memo(function SectorCard({ sec, selected, onSelect }) {
  const upPct = ((sec.gainers || 0) / (sec.count || 1)) * 100;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={() => onSelect(selected ? 'All' : sec.sector)}
      className={cn(
        'flex cursor-pointer flex-col gap-2 rounded-lg border bg-card p-3 text-left transition-colors duration-150 outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selected && 'border-foreground/60 bg-muted/50'
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate text-[13px] font-medium">{sec.sector}</span>
          {sec.symbol && (
            <Badge variant="outline" className="font-mono">
              {sec.symbol}
            </Badge>
          )}
          {sec.is_theme && <Badge variant="secondary">Theme</Badge>}
        </span>
        <PriceChange value={sec.avg_change_pct} size="sm" showArrow={false} className="px-0" />
      </span>
      <span className="flex items-center justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
        <span>
          <span className="text-gain">{sec.gainers || 0} up</span> / <span className="text-loss">{sec.losers || 0} down</span>
        </span>
        <span>{(sec.total_weight_pct || 0).toFixed(1)}% wt</span>
      </span>
      <span className="h-1 w-full overflow-hidden rounded-full bg-loss/30">
        <span className="block h-full w-(--up) bg-gain" style={{ '--up': `${upPct}%` }} />
      </span>
    </button>
  );
});

/** Sector heatmap (treemap) or card grid; clicking a sector filters the movers. */
function SectorPanel({ sectors, selectedSector, onSelectSector }) {
  const [mode, setMode] = useState('treemap');
  if (!sectors || sectors.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Hint id="sector_heatmap">Sectors</Hint>
          <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">{sectors.length}</span>
        </CardTitle>
        <CardAction>
          {selectedSector !== 'All' && (
            <Button variant="ghost" size="xs" onClick={() => onSelectSector('All')}>
              {selectedSector}
              <X />
            </Button>
          )}
          <ToggleGroup type="single" size="xs" value={mode} onValueChange={setMode} aria-label="Sector view">
            <ToggleGroupItem value="treemap" aria-label="Heatmap">
              <Layers />
              Heatmap
            </ToggleGroupItem>
            <ToggleGroupItem value="cards" aria-label="Grid">
              <LayoutGrid />
              Grid
            </ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        {mode === 'treemap' ? (
          <SectorTreemap sectors={sectors} selectedSector={selectedSector} onSelectSector={onSelectSector} height={420} />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sectors.map((sec) => (
              <SectorCard key={sec.sector} sec={sec} selected={selectedSector === sec.sector} onSelect={onSelectSector} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default memo(SectorPanel);
