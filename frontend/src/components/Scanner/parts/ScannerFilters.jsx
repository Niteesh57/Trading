import { memo } from 'react';
import { LayoutGrid, List, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared';
import { SORT_OPTIONS } from './scannerUtils';

const ALL_SECTORS = '__all__';

function NumberFilter({ id, label, hint, value, onChange, placeholder, step }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {hint ? <Hint id={hint}>{label}</Hint> : label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-24 font-mono text-[13px]"
      />
    </div>
  );
}

function ScannerFilters({
  scanTypes,
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  minPrice,
  onMinPriceChange,
  minRvol,
  onMinRvolChange,
  minGap,
  onMinGapChange,
  sectors,
  sector,
  onSectorChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  hasActiveFilters,
  onReset,
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup type="single" value={activeFilter} onValueChange={onFilterChange} aria-label="Scan type" className="flex-wrap">
          {scanTypes.map((t) => (
            <ToggleGroupItem key={t.id} value={t.id}>
              {t.label}
              {t.count != null && <span className="font-mono text-muted-foreground tabular-nums">{t.count}</span>}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <div className="flex items-center gap-2">
          <Select value={sortBy} onValueChange={onSortChange}>
            <SelectTrigger size="sm" aria-label="Sort by" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  Sort: {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToggleGroup type="single" value={viewMode} onValueChange={onViewModeChange} aria-label="View">
            <Hint label="Table view">
              <ToggleGroupItem value="table" aria-label="Table view">
                <List />
              </ToggleGroupItem>
            </Hint>
            <Hint label="Card view">
              <ToggleGroupItem value="cards" aria-label="Card view">
                <LayoutGrid />
              </ToggleGroupItem>
            </Hint>
          </ToggleGroup>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="scanner-search" className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Search
          </Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="scanner-search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Ticker, name, sector"
              className="h-8 w-52 pr-8 pl-8 text-[13px]"
            />
            {searchQuery && (
              <Hint label="Clear search">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-0.5 size-6 -translate-y-1/2"
                >
                  <X className="size-3.5" />
                </Button>
              </Hint>
            )}
          </div>
        </div>

        <NumberFilter id="scanner-min-price" label="Min price" hint="price" value={minPrice} onChange={onMinPriceChange} placeholder="$0" step="1" />
        <NumberFilter id="scanner-min-rvol" label="Min RVOL" hint="rel_volume" value={minRvol} onChange={onMinRvolChange} placeholder="0x" step="0.1" />
        <NumberFilter id="scanner-min-gap" label="Min gap %" hint="gap_pct" value={minGap} onChange={onMinGapChange} placeholder="0%" step="0.5" />

        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <Hint id="sector">Sector</Hint>
          </span>
          <Select value={sector || ALL_SECTORS} onValueChange={(v) => onSectorChange(v === ALL_SECTORS ? '' : v)}>
            <SelectTrigger size="sm" aria-label="Sector" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_SECTORS}>All sectors</SelectItem>
              {sectors.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            Reset
          </Button>
        )}
      </div>
    </div>
  );
}

export default memo(ScannerFilters);
