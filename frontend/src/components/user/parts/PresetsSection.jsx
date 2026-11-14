import { useState } from 'react';
import { Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/misc';
import { EmptyState, Hint, SkeletonRows } from '@/components/shared';
import { usePresets } from './usePresets';

function activeIndicatorList(indicators) {
  const keys = Object.keys(indicators || {}).filter((k) => indicators[k]);
  return keys.length ? keys.join(', ') : 'Default';
}

/**
 * Saved indicator presets: save current setup, apply, delete.
 * `onApplied` runs after onApplyPreset (UserPlatformModal closes itself there).
 */
export function PresetsSection({ onApplyPreset, onApplied, activeIndicators, className }) {
  const { presets, loading, isSubmitting, save, remove } = usePresets({ activeIndicators });
  const [name, setName] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await save(name);
    if (ok) setName('');
  };

  return (
    <Card className={cn('min-w-0', className)}>
      <CardHeader className="flex-wrap items-center">
        <div>
          <CardTitle>
            <Hint id="strategy_preset">Indicator presets</Hint>{' '}
            <span className="font-normal text-muted-foreground">{presets.length}</span>
          </CardTitle>
          <CardDescription>Save the chart's current indicators and reapply them later.</CardDescription>
        </div>
        <form onSubmit={handleSave} className="flex w-full gap-2 sm:w-auto">
          <Input
            aria-label="Preset name"
            placeholder="Preset name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-8 sm:w-48"
          />
          <Button type="submit" size="sm" variant="outline" disabled={isSubmitting || !name.trim()}>
            <Plus />
            Save current
          </Button>
        </form>
      </CardHeader>
      <CardContent className="px-2">
        {loading && presets.length === 0 ? (
          <SkeletonRows rows={3} className="px-3" />
        ) : presets.length === 0 ? (
          <EmptyState icon={SlidersHorizontal} title="No presets saved" description="Name your current indicator setup above to save it." className="py-10" />
        ) : (
          <ul className="flex flex-col divide-y">
            {presets.map((pr) => (
              <li key={pr.preset_id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium" title={pr.name}>
                      {pr.name}
                    </span>
                    {pr.timeframe && (
                      <Badge variant="outline" className="font-mono">
                        {pr.timeframe}
                      </Badge>
                    )}
                  </div>
                  <span className="truncate text-[12px] text-muted-foreground" title={activeIndicatorList(pr.indicators)}>
                    {activeIndicatorList(pr.indicators)}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      onApplyPreset?.(pr.indicators);
                      onApplied?.();
                    }}
                  >
                    Apply
                  </Button>
                  <Hint label="Delete preset">
                    <Button variant="ghost" size="icon-xs" aria-label={`Delete ${pr.name}`} onClick={() => remove(pr.preset_id)}>
                      <Trash2 />
                    </Button>
                  </Hint>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default PresetsSection;
