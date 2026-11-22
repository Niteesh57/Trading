import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, ScrollArea } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared';

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function relationships(values) {
  if (Number(values.bx_short_l1) >= Number(values.bx_short_l2)) return 'B-Xtrender short L1 must be smaller than short L2.';
  if (values.gp_low == null) return '';
  const low = Number(values.gp_low), high = Number(values.gp_high), entry = Number(values.entry_level), deep = Number(values.ote);
  if (low >= high) return 'Golden pocket start must be below its end.';
  if (high >= deep) return 'Golden pocket end must be below the optimal entry boundary.';
  if (entry < low || entry > deep) return 'Entry level must lie between the golden pocket start and optimal entry boundary.';
  if (values.stop_mode === 'smz_close' && entry >= deep) return 'Close-based zone stops need an entry level below the optimal entry boundary.';
  return '';
}

function validate(field, raw) {
  if (field.type !== 'int' && field.type !== 'number') return '';
  const v = Number(raw);
  if (raw === '' || raw == null || !Number.isFinite(v)) return 'Enter a finite number.';
  if (field.type === 'int' && !Number.isInteger(v)) return 'Whole number only.';
  if (v < field.min || v > field.max) return `Between ${field.min} and ${field.max}.`;
  return '';
}

function Field({ field, value, onChange }) {
  const error = validate(field, value);
  const id = `ps-${field.key}`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs font-medium">
        {field.label}
      </Label>
      {field.type === 'select' ? (
        <Select value={String(value)} onValueChange={onChange}>
          <SelectTrigger id={id} size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {field.options.map((o) => (
              <SelectItem key={o} value={o}>
                {o.replace(/_/g, ' ')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : field.type === 'multiselect' ? (
        <ToggleGroup type="multiple" size="sm" value={value} onValueChange={onChange} className="flex-wrap" aria-label={field.label}>
          {field.options.map((o) => (
            <ToggleGroupItem key={o} value={o}>
              {o.replace(/_/g, ' ')}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : (
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          min={field.min}
          max={field.max}
          step={field.step ?? (field.type === 'int' ? 1 : 'any')}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          className="h-8 text-[13px]"
        />
      )}
      {error ? <span className="text-[11px] text-loss">{error}</span> : field.help ? <span className="text-[11px] leading-snug text-muted-foreground">{field.help}</span> : null}
    </div>
  );
}

/**
 * Settings form generated from the server's schema. `overrides` holds only the values that differ from the defaults;
 * onApply receives the new overrides (an empty object = the video's settings).
 */
export default function SettingsSheet({ open, onOpenChange, strategy, interval, overrides, onApply }) {
  const defaults = strategy?.defaults?.[interval] || strategy?.defaults?.['1d'] || {};
  const [draft, setDraft] = useState({});

  useEffect(() => {
    if (open) setDraft({ ...defaults, ...overrides });
  }, [open, strategy?.id, interval]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const map = new Map();
    for (const f of strategy?.settings || []) {
      if (!map.has(f.group)) map.set(f.group, []);
      map.get(f.group).push(f);
    }
    return [...map.entries()];
  }, [strategy]);

  const relationshipError = relationships({ ...defaults, ...draft });
  const invalid = Boolean(relationshipError) || (strategy?.settings || []).some((f) => validate(f, draft[f.key] ?? defaults[f.key]));
  const changed = (strategy?.settings || []).filter((f) => !sameValue(f.type === 'int' || f.type === 'number' ? Number(draft[f.key]) : draft[f.key], defaults[f.key])).length;

  const apply = () => {
    const out = {};
    for (const f of strategy.settings) {
      const v = f.type === 'int' || f.type === 'number' ? Number(draft[f.key]) : draft[f.key];
      if (!sameValue(v, defaults[f.key])) out[f.key] = v;
    }
    onApply(out);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b p-4">
          <SheetTitle>{strategy?.name} settings</SheetTitle>
          <SheetDescription>These are implementation defaults for this timeframe. Changing them changes the historical simulation and requires fresh validation.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-6 p-4">
            {groups.map(([group, fields]) => (
              <section key={group} className="flex flex-col gap-3">
                <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{group}</h3>
                {fields.map((f) => (
                  <Field key={f.key} field={f} value={draft[f.key] ?? defaults[f.key] ?? ''} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} />
                ))}
              </section>
            ))}
            {relationshipError && <p role="alert" className="text-xs text-loss">{relationshipError}</p>}
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between gap-2 border-t p-4">
          <Hint label="Restore the implementation defaults for this timeframe" asChild>
            <span>
              <Button variant="ghost" size="sm" onClick={() => setDraft({ ...defaults })} disabled={!changed}>
                <RotateCcw /> Reset to defaults
              </Button>
            </span>
          </Hint>
          <Button size="sm" onClick={apply} disabled={invalid}>
            Apply{changed ? ` (${changed} changed)` : ''}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
