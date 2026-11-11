import { memo } from 'react';
import { Copy, MoreHorizontal, Pencil, Play, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Hint } from '@/components/shared';
import { indicatorId, indicatorName } from './presetCatalog';

function PresetCard({ preset, isTemplate, onApply, onEdit, onDuplicate, onDelete }) {
  const indicators = preset.indicators || [];
  const winRate = preset.win_rate ?? preset.winRate;
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="truncate" title={preset.name}>
            {preset.name}
          </CardTitle>
          {preset.description && <CardDescription className="line-clamp-2">{preset.description}</CardDescription>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="outline" className="font-mono uppercase">
            {preset.timeframe || '1d'}
          </Badge>
          {isTemplate && <Badge variant="secondary">Template</Badge>}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap gap-1">
          {indicators.length ? (
            indicators.map((ind) => (
              <Badge key={indicatorId(ind)} variant="secondary">
                {indicatorName(ind)}
              </Badge>
            ))
          ) : (
            <span className="text-[12px] text-muted-foreground">No indicators</span>
          )}
        </div>
        {winRate != null && (
          <div className="flex items-center gap-2 text-[12px]">
            <span className="text-muted-foreground">
              <Hint id="win_rate">Win rate</Hint>
            </span>
            <span className="font-mono tabular-nums">{Number(winRate).toFixed(1)}%</span>
          </div>
        )}
      </CardContent>

      <CardFooter className="gap-1">
        <Button size="sm" onClick={() => onApply(preset)}>
          <Play /> Apply to chart
        </Button>
        <div className="ml-auto flex items-center gap-0.5">
          <Hint label={isTemplate ? 'Customize as a copy' : 'Edit preset'}>
            <Button variant="ghost" size="icon-sm" onClick={() => onEdit(preset)} aria-label={isTemplate ? 'Customize as a copy' : 'Edit preset'}>
              <Pencil />
            </Button>
          </Hint>
          <DropdownMenu>
            <Hint label="More actions">
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onDuplicate(preset)}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              {!isTemplate && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(preset)}>
                    <Trash2 /> Delete
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardFooter>
    </Card>
  );
}

export default memo(PresetCard);
