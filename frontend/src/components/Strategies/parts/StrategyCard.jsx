import { memo, useMemo } from 'react';
import { CircleX, Copy, FlaskConical, MoreHorizontal, Pencil, Play, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Hint } from '@/components/shared';
import { cardModel, intervalLabel } from './builderModel';

/**
 * One strategy: built-in template, saved strategy with rules, or an older indicator-only preset.
 * `item` is a StrategyDef (templates) or a saved preset as returned by the API.
 * There are no performance numbers here on purpose: results only exist after a backtest on real candles.
 */
function StrategyCard({ item, isTemplate, isApplied, onApply, onBacktest, onEdit, onDuplicate, onDelete, onRemoveApplied }) {
  const model = useMemo(() => cardModel(item), [item]);
  const { text, supports, hasRules } = model;

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="truncate" title={model.name}>
            {model.name}
          </CardTitle>
          {model.description && <CardDescription className="line-clamp-2">{model.description}</CardDescription>}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {isApplied && (
            <Hint id="sb_applied" asChild>
              <Badge variant="gain">Applied</Badge>
            </Hint>
          )}
          <Badge variant="outline">{model.category}</Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3">
        {hasRules ? (
          <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3 text-[12px]">
            <p>{text.entryText}</p>
            <p>{text.exitText}</p>
            {text.stopText && <p className="text-muted-foreground">{text.stopText}</p>}
          </div>
        ) : (
          <p className="text-[12px] text-muted-foreground">Indicator preset: adds these indicators to the chart. It has no entry or exit rules, so it produces no signals.</p>
        )}

        {text.indicatorLines.length > 0 ? (
          <ul className="flex flex-col gap-0.5 font-mono text-[11px] text-muted-foreground">
            {text.indicatorLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <span className="text-[12px] text-muted-foreground">Uses price only, no indicators.</span>
        )}
        {model.dropped.length > 0 && <p className="text-[11px] text-warn">Not in the indicator library: {model.dropped.join(', ')}</p>}

        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
          <Hint id="sb_supports" asChild>
            <Badge variant={supports.restricted ? 'warn' : 'outline'}>{supports.label}</Badge>
          </Hint>
          {!isTemplate && model.timeframe && (
            <Badge variant="outline" className="font-mono">
              {intervalLabel(model.timeframe)}
            </Badge>
          )}
          {supports.minBars > 0 && <Badge variant="outline">{supports.minBars}+ bars</Badge>}
        </div>
        {supports.note && <p className="text-[11px] text-muted-foreground">{supports.note}</p>}
      </CardContent>

      <CardFooter className="flex-wrap gap-1">
        <Button size="sm" onClick={() => onApply(item)}>
          <Play /> Apply to chart
        </Button>
        {isApplied && onRemoveApplied && (
          <Hint id="sb_remove_applied" asChild>
            <Button size="sm" variant="outline" onClick={onRemoveApplied}>
              <CircleX /> Remove from chart
            </Button>
          </Hint>
        )}
        <Hint id="sb_backtest" asChild>
          <Button size="sm" variant="outline" disabled={!hasRules} onClick={() => onBacktest(item)}>
            <FlaskConical /> Backtest preview
          </Button>
        </Hint>
        <div className="ml-auto flex items-center gap-0.5">
          <Hint label={isTemplate ? 'Customize as a copy' : 'Edit strategy'}>
            <Button variant="ghost" size="icon-sm" onClick={() => onEdit(item)} aria-label={isTemplate ? 'Customize as a copy' : 'Edit strategy'}>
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
              <DropdownMenuItem onSelect={() => onDuplicate(item)}>
                <Copy /> Duplicate
              </DropdownMenuItem>
              {!isTemplate && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(item)}>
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

export default memo(StrategyCard);
