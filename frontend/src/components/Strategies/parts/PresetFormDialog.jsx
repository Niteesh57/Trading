import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, ScrollArea, Textarea } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { AVAILABLE_INDICATORS_CATALOG, TIMEFRAMES, indicatorId } from './presetCatalog';

const GROUPS = AVAILABLE_INDICATORS_CATALOG.reduce((acc, ind) => {
  (acc[ind.category] ||= []).push(ind);
  return acc;
}, {});

/**
 * Create / edit form. `initial` = { name, description, timeframe, indicators }.
 * `mode` = 'create' | 'edit' | 'copy' (editing a built-in template saves a copy).
 */
export default function PresetFormDialog({ open, onOpenChange, initial, mode = 'create', onSubmit }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [timeframe, setTimeframe] = useState('1d');
  const [indicators, setIndicators] = useState([]);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(initial?.name || '');
    setDescription(initial?.description || '');
    setTimeframe(initial?.timeframe || '1d');
    setIndicators(initial?.indicators || []);
    setNameError('');
  }, [open, initial]);

  const selectedIds = useMemo(() => new Set(indicators.map(indicatorId)), [indicators]);

  const toggle = (ind) => {
    setIndicators((list) =>
      selectedIds.has(ind.id) ? list.filter((i) => indicatorId(i) !== ind.id) : [...list, { id: ind.id, name: ind.name }]
    );
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Name is required.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), timeframe, indicators });
    } finally {
      setSaving(false);
    }
  };

  const title = mode === 'edit' ? 'Edit preset' : mode === 'copy' ? 'Customize template' : 'New preset';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {mode === 'copy' && <DialogDescription>Built-in templates are read-only. Saving creates your own copy.</DialogDescription>}
          </DialogHeader>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_10rem]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="preset-name">Name</Label>
              <Input
                id="preset-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError('');
                }}
                placeholder="e.g. Trend follower"
                aria-invalid={Boolean(nameError)}
                autoFocus
              />
              {nameError && <p className="text-[12px] text-loss">{nameError}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>
                <Hint id="interval">Timeframe</Hint>
              </Label>
              <Select value={timeframe} onValueChange={setTimeframe}>
                <SelectTrigger aria-label="Timeframe" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMEFRAMES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="preset-description">Rules and notes</Label>
            <Textarea
              id="preset-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Entry and exit rules, stop placement, rationale"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>
                <Hint id="indicators">Indicators</Hint>
              </Label>
              <span className="text-[12px] text-muted-foreground">{indicators.length} selected</span>
            </div>
            <ScrollArea className="h-72 rounded-lg border">
              <div className="flex flex-col gap-3 p-2">
                {Object.entries(GROUPS).map(([category, items]) => (
                  <div key={category} className="flex flex-col gap-0.5">
                    <span className="px-2 pt-1 pb-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{category}</span>
                    {items.map((ind) => {
                      const on = selectedIds.has(ind.id);
                      return (
                        <button
                          key={ind.id}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          onClick={() => toggle(ind)}
                          className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <span
                            className={cn(
                              'flex size-4 shrink-0 items-center justify-center rounded border',
                              on && 'border-foreground bg-foreground text-background'
                            )}
                          >
                            {on && <Check className="size-3" />}
                          </span>
                          <span className="text-[13px] font-medium">{ind.name}</span>
                          <span className="truncate text-[12px] text-muted-foreground">{ind.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save preset'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
