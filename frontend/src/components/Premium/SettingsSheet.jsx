import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, ScrollArea } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared';

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function validate(field, raw) {
  if (field.type !== 'int' && field.type !== 'number') return '';
  const v = Number(raw);
  if (raw === '' || Number.isNaN(v)) return 'Enter a number.';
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

  const invalid = (strategy?.settings || []).some((f) => validate(f, draft[f.key] ?? defaults[f.key]));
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
          <SheetDescription>Defaults are the values taught in the course, unless testing showed a better one (noted under the field).</SheetDescription>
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
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between gap-2 border-t p-4">
          <Hint label="Put every setting back to the value taught in the course" asChild>
            <span>
              <Button variant="ghost" size="sm" onClick={() => setDraft({ ...defaults })} disabled={!changed}>
                <RotateCcw /> Reset to course settings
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
