import { useEffect, useState } from 'react';
import { Eye, EyeOff, RotateCcw, Settings2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/misc';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { defaultParams, describeIndicator } from '@/lib/indicators';
import { formatIndicatorValue, lastValue } from '@/lib/chartData';
import { SERIES_DOT_CLASSES, SERIES_TEXT_CLASSES, slotFor } from './chartSeries';

/** Text shown for an instance: the exact mapping, e.g. "EMA(9) of close". */
export function instanceLabel(item) {
  const { inst, def } = item;
  if (!def) return item.legacy?.name || inst.id.replace(/[_%]/g, ' ');
  try {
    return describeIndicator(inst.id, inst.params);
  } catch {
    return def.name;
  }
}

/** Plots that get a value in the legend: [{ key, label, slot, value }], value from the crosshair or the last bar. */
export function legendValues(item, hover) {
  const out = [];
  if (item.def && item.outputs) {
    const hasDirection = item.def.outputs.some((o) => o.key === 'direction') && item.def.outputs.some((o) => o.key === 'line');
    for (const o of item.def.outputs) {
      if (hasDirection && o.key === 'direction') continue;
      const value = hover ? (hover[o.key] ?? null) : lastValue(item.outputs[o.key]);
      out.push({ key: o.key, label: o.label, slot: slotFor(o.colorSlot, item.variant), value });
    }
  } else if (item.legacy) {
    item.legacy.plots.forEach((plot, i) => {
      const value = hover ? (hover[String(i)] ?? null) : (plot.data[plot.data.length - 1]?.value ?? null);
      out.push({ key: String(i), label: plot.title, slot: slotFor(plot.colorIdx), value });
    });
  }
  return out;
}

export function itemDotClass(item) {
  const first = item.def ? item.def.outputs[0] : null;
  const slot = first ? slotFor(first.colorSlot, item.variant) : slotFor(item.legacy?.plots?.[0]?.colorIdx ?? 0);
  return SERIES_DOT_CLASSES[slot];
}

function ParamField({ spec, value, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  if (spec.type === 'select') {
    return (
      <Select value={String(value)} onValueChange={(v) => onCommit(spec.key, v)}>
        <SelectTrigger size="sm" className="w-28">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {spec.options.map((o) => (
            <SelectItem key={o} value={String(o)}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const clamp = (n) => Math.min(spec.max, Math.max(spec.min, spec.type === 'int' ? Math.round(n) : n));
  const settle = () => {
    const n = Number(draft);
    if (draft === '' || !Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const next = clamp(n);
    setDraft(String(next));
    if (next !== value) onCommit(spec.key, next);
  };

  return (
    <Input
      type="number"
      inputMode="decimal"
      value={draft}
      min={spec.min}
      max={spec.max}
      step={spec.step}
      className="h-8 w-24 font-mono tabular-nums"
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(n) && n >= spec.min && n <= spec.max && n !== value) {
          onCommit(spec.key, spec.type === 'int' ? Math.round(n) : n);
        }
      }}
      onBlur={settle}
      onKeyDown={(e) => {
        if (e.key === 'Enter') settle();
      }}
      aria-label={spec.label}
    />
  );
}

/** Parameter editor for one instance: number inputs with min/max/step, selects, reset to default. */
export function ParamsEditor({ item, onChange }) {
  const { inst, def } = item;
  if (!def) return <p className="text-[12px] text-muted-foreground">This indicator has no editable parameters.</p>;
  const defaults = defaultParams(inst.id);
  const isDefault = def.params.every((p) => inst.params[p.key] === defaults[p.key]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] font-semibold">{def.name}</span>
        <span className="text-[11px] text-muted-foreground">{instanceLabel(item)}</span>
      </div>
      {def.params.length === 0 && <p className="text-[12px] text-muted-foreground">No parameters.</p>}
      {def.params.map((spec) => (
        <div key={spec.key} className="flex items-center justify-between gap-3">
          <Label className="text-[12px]">{spec.label}</Label>
          <ParamField spec={spec} value={inst.params[spec.key]} onCommit={(key, v) => onChange({ ...inst.params, [key]: v })} />
        </div>
      ))}
      <Hint id="indicator_reset_params" asChild>
        <Button variant="outline" size="xs" disabled={isDefault} onClick={() => onChange({ ...defaults })} className="self-start">
          <RotateCcw />
          Reset to default
        </Button>
      </Hint>
    </div>
  );
}

export function ParamsPopover({ item, onChange, children }) {
  return (
    <Popover>
      <Hint id="indicator_settings" asChild>
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-72">
        <ParamsEditor item={item} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

/**
 * One legend line: colour dot, exact description, live value(s), hide / settings / remove.
 * `hover` = crosshair values for this instance ({ plotKey: value }) or null for last-bar values.
 */
export function IndicatorLegendRow({ item, hover = null, onToggle, onRemove, onChangeParams, className }) {
  const { inst } = item;
  const hidden = inst.visible === false;
  const values = hidden || item.error ? [] : legendValues(item, hover);
  const isLegacy = !item.def;
  const label = instanceLabel(item);
  return (
    <div data-assistant-target={'indicator_' + inst.uid}
      className={cn(
        'pointer-events-auto flex max-w-full items-center gap-1.5 rounded-md bg-card/85 px-1.5 py-0.5 text-[11px]',
        hidden && 'opacity-60',
        className
      )}
    >
      <span className={cn('size-2 shrink-0 rounded-full', itemDotClass(item))} />
      <span className={cn('truncate font-medium', hidden && 'line-through')} title={label}>
        {label}
      </span>
      {isLegacy && (
        <Hint id="indicator_beta" asChild>
          <Badge variant="outline" className="h-4 px-1 text-[10px]">
            Beta
          </Badge>
        </Hint>
      )}
      {inst.fromStrategy && (
        <Hint id="indicator_from_strategy" asChild>
          <Badge variant="secondary" className="h-4 px-1 text-[10px]">
            Strategy
          </Badge>
        </Hint>
      )}
      {item.error && <span className="truncate text-warn">{item.error}</span>}
      {values.map((v) => (
        <span key={v.key} className={cn('font-mono tabular-nums', SERIES_TEXT_CLASSES[v.slot])}>
          {formatIndicatorValue(v.value)}
        </span>
      ))}
      <span className="ml-0.5 flex shrink-0 items-center">
        <Hint id={hidden ? 'indicator_show' : 'indicator_hide'} asChild>
          <Button variant="ghost" size="icon-xs" className="size-5" onClick={onToggle} aria-label={hidden ? 'Show indicator' : 'Hide indicator'}>
            {hidden ? <EyeOff /> : <Eye />}
          </Button>
        </Hint>
        {onChangeParams && item.def && (
          <ParamsPopover item={item} onChange={onChangeParams}>
            <Button variant="ghost" size="icon-xs" className="size-5" aria-label="Indicator settings">
              <Settings2 />
            </Button>
          </ParamsPopover>
        )}
        <Hint id="indicator_remove" asChild>
          <Button variant="ghost" size="icon-xs" className="size-5" onClick={onRemove} aria-label="Remove indicator">
            <X />
          </Button>
        </Hint>
      </span>
    </div>
  );
}
