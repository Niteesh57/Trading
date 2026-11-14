import { useMemo, useState } from 'react';
import { AlertTriangle, FlaskConical, Plus, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Switch, Textarea } from '@/components/ui/misc';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { toast } from '@/components/ui/sonner';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { getIndicatorDef, describeIndicator } from '@/lib/indicators';
import {
  OPERATOR_OPTIONS, PRICE_OPTIONS, addIndicatorToState, buildPayload, ensureAtrIndicator, errorsFor, indicatorCatalog, intervalOptions,
  newGroup, newRow, periodOptions, previewGroup, removeIndicatorFromState, renameAlias, resolveTimeframe, restrictionChips, seriesOptions,
  validateBuilderState,
} from './builderModel';

/** Errors that only mean "not filled in yet": shown in red after the first save/test attempt. */
const isRequiredError = (e) => e.scope === 'name' || /^Add at least one/.test(e.message);

function Section({ title, hint, description, actions, children }) {
  return (
    <section className="flex flex-col gap-3 border-b p-5 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold">{hint ? <Hint id={hint}>{title}</Hint> : title}</h3>
          {description && <p className="mt-0.5 text-[12px] text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function FieldErrors({ errors, attempted }) {
  const shown = errors.filter((e) => attempted || !isRequiredError(e));
  if (!shown.length) return null;
  return (
    <ul className="flex flex-col gap-0.5">
      {shown.map((e, k) => (
        <li key={k} className="text-[12px] text-loss">
          {e.message}
        </li>
      ))}
    </ul>
  );
}

/** Alias editor: commits on blur/Enter so half-typed names never break the rules that use them. */
function AliasInput({ value, onCommit }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft === value) return;
    const error = onCommit(draft);
    if (error) setDraft(value);
  };
  return (
    <Input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
      aria-label="Indicator alias"
      className="h-8 w-28 font-mono text-[13px]"
      maxLength={24}
      spellCheck={false}
    />
  );
}

function ParamField({ spec, value, onChange }) {
  const id = `param-${spec.key}`;
  if (spec.type === 'select') {
    const options = (spec.options || []).map((o) => (o && typeof o === 'object' ? o : { value: o, label: String(o) }));
    return (
      <div className="flex flex-col gap-1">
        <Label className="text-[11px] text-muted-foreground">{spec.label}</Label>
        <Select value={String(value)} onValueChange={onChange}>
          <SelectTrigger aria-label={spec.label} className="h-8 w-28 text-[13px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((o) => (
              <SelectItem key={o.value} value={String(o.value)}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">
        {spec.label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-24 font-mono text-[13px]"
        title={`${spec.min} to ${spec.max}`}
      />
    </div>
  );
}

function IndicatorRow({ inst, errors, onParam, onRename, onRemove }) {
  const def = getIndicatorDef(inst.id);
  const text = useMemo(() => {
    try {
      return describeIndicator(inst.id, inst.params);
    } catch {
      return '';
    }
  }, [inst.id, inst.params]);
  if (!def) return null;
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Hint id="sb_alias" asChild>
          <div>
            <AliasInput value={inst.alias} onCommit={onRename} />
          </div>
        </Hint>
        <span className="text-[13px] font-medium">{def.name}</span>
        <Badge variant="outline">{def.kind === 'overlay' ? 'On price' : 'Own pane'}</Badge>
        {restrictionChips([inst]).map((c) => (
          <Badge key={c.key} variant="warn">
            {c.text}
          </Badge>
        ))}
        <Hint label="Remove indicator">
          <Button type="button" variant="ghost" size="icon-sm" className="ml-auto" onClick={onRemove} aria-label={`Remove ${inst.alias}`}>
            <Trash2 />
          </Button>
        </Hint>
      </div>
      {def.params.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {def.params.map((spec) => (
            <ParamField key={spec.key} spec={spec} value={inst.params[spec.key] ?? spec.default} onChange={(v) => onParam(spec.key, v)} />
          ))}
        </div>
      )}
      {text && (
        <p className="font-mono text-[11px] text-muted-foreground">
          {inst.alias} = {text}
        </p>
      )}
      <FieldErrors errors={errors} attempted />
    </div>
  );
}

function IndicatorPicker({ timeframe, onAdd }) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => indicatorCatalog(timeframe), [timeframe]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <Plus /> Add indicator
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <Command>
          <CommandInput placeholder="Search indicators" aria-label="Search indicators" />
          <CommandList className="max-h-80">
            <CommandEmpty>No indicator matches.</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g.category} heading={g.category}>
                {g.items.map(({ def, disabled, reason }) => {
                  const chip = restrictionChips([{ id: def.id }])[0];
                  const item = (
                    <CommandItem
                      value={`${def.name} ${def.id} ${def.category}`}
                      disabled={disabled}
                      onSelect={() => {
                        onAdd(def.id);
                        setOpen(false);
                      }}
                    >
                      <span className="font-medium">{def.name}</span>
                      <span className="truncate text-[12px] text-muted-foreground">{def.shortName}</span>
                      {chip && <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{chip.text}</span>}
                    </CommandItem>
                  );
                  return disabled ? (
                    <Hint key={def.id} label={reason} side="left" asChild>
                      <div>{item}</div>
                    </Hint>
                  ) : (
                    <div key={def.id}>{item}</div>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const operandKey = (o) => (o.kind === 'series' ? `s:${o.series}` : o.kind === 'price' ? `p:${o.price}` : 'n');

function OperandPicker({ operand, options, label, onChange }) {
  const known = options.some((o) => o.value === operand.series);
  const setKey = (key) => {
    if (key === 'n') onChange({ ...operand, kind: 'value', offset: 0 });
    else if (key.startsWith('p:')) onChange({ ...operand, kind: 'price', price: key.slice(2) });
    else onChange({ ...operand, kind: 'series', series: key.slice(2) });
  };
  return (
    <div className="flex items-center gap-1.5">
      <Select value={operandKey(operand)} onValueChange={setKey}>
        <SelectTrigger aria-label={label} className="h-8 w-44 text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.length > 0 && (
            <SelectGroup>
              <SelectLabel>Indicators</SelectLabel>
              {options.map((o) => (
                <SelectItem key={o.value} value={`s:${o.value}`}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectGroup>
          )}
          {operand.kind === 'series' && !known && <SelectItem value={`s:${operand.series}`}>{operand.series} (missing)</SelectItem>}
          <SelectGroup>
            <SelectLabel>Price</SelectLabel>
            {PRICE_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={`p:${o.value}`}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectGroup>
            <SelectLabel>Fixed value</SelectLabel>
            <SelectItem value="n">Number</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      {operand.kind === 'value' ? (
        <Input
          type="number"
          inputMode="decimal"
          step="any"
          value={operand.value}
          onChange={(e) => onChange({ ...operand, value: e.target.value })}
          aria-label={`${label} value`}
          className="h-8 w-24 font-mono text-[13px]"
        />
      ) : (
        <Hint label="Bars ago: 0 uses the current bar, 1 the previous bar" asChild>
          <Input
            type="number"
            min={0}
            step={1}
            value={operand.offset || ''}
            placeholder="0"
            onChange={(e) => onChange({ ...operand, offset: e.target.value === '' ? 0 : Number(e.target.value) })}
            aria-label={`${label} bars ago`}
            className="h-8 w-14 font-mono text-[13px]"
          />
        </Hint>
      )}
    </div>
  );
}

function RuleSection({ which, state, setState, errors, attempted }) {
  const group = state[which];
  const options = useMemo(() => seriesOptions(state.indicators), [state.indicators]);
  const title = which === 'entry' ? 'Entry rule' : 'Exit rule';
  const update = (fn) => setState((s) => ({ ...s, [which]: fn(s[which]) }));
  const setRow = (k, patch) => update((g) => ({ ...g, rows: g.rows.map((r, i) => (i === k ? { ...r, ...patch } : r)) }));
  const preview = previewGroup(state, which);
  const groupErrors = errors.filter((e) => e.index === undefined);

  return (
    <Section
      title={title}
      hint={which === 'entry' ? 'sb_entry' : 'sb_exit'}
      description={which === 'entry' ? 'Buy when these conditions are true on a bar close; the order fills at the next open.' : 'Sell when these conditions are true on a bar close.'}
      actions={
        !group.raw && (
          <Button type="button" size="sm" variant="outline" onClick={() => update((g) => ({ ...g, rows: [...g.rows, newRow(state.indicators)] }))}>
            <Plus /> Add condition
          </Button>
        )
      }
    >
      {group.raw ? (
        <div className="flex flex-col gap-2 rounded-lg border border-dashed p-3 text-[12px] text-muted-foreground">
          <p>This rule uses nested groups, which the row editor cannot show. It runs as written; the plain-English text is below.</p>
          <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => update(() => newGroup())}>
            Replace with simple conditions
          </Button>
        </div>
      ) : (
        <>
          {group.rows.length > 1 && (
            <div className="flex items-center gap-2">
              <Hint id="sb_group_mode" asChild>
                <div>
                  <ToggleGroup type="single" size="xs" value={group.mode} onValueChange={(mode) => update((g) => ({ ...g, mode }))} aria-label={`${title} combination`}>
                    <ToggleGroupItem value="all">All of (AND)</ToggleGroupItem>
                    <ToggleGroupItem value="any">Any of (OR)</ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </Hint>
            </div>
          )}
          {group.rows.length === 0 && <p className="text-[12px] text-muted-foreground">No conditions yet.</p>}
          <div className="flex flex-col gap-1.5">
            {group.rows.map((row, k) => {
              const rowErrors = errorsFor(errors, which, k);
              return (
                <div key={k} className="flex flex-col gap-1">
                  {k > 0 && <span className="px-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{group.mode === 'all' ? 'and' : 'or'}</span>}
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
                    <OperandPicker operand={row.left} options={options} label="Left side" onChange={(left) => setRow(k, { left })} />
                    <Select value={row.op} onValueChange={(op) => setRow(k, { op })}>
                      <SelectTrigger aria-label="Operator" className="h-8 w-44 text-[13px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {OPERATOR_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <OperandPicker operand={row.right} options={options} label="Right side" onChange={(right) => setRow(k, { right })} />
                    <Hint label="Remove condition">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="ml-auto"
                        onClick={() => update((g) => ({ ...g, rows: g.rows.filter((_, i) => i !== k) }))}
                        aria-label={`Remove condition ${k + 1}`}
                      >
                        <X />
                      </Button>
                    </Hint>
                  </div>
                  <FieldErrors errors={rowErrors} attempted />
                </div>
              );
            })}
          </div>
        </>
      )}
      {preview && (
        <p className="rounded-md bg-muted/40 px-3 py-2 text-[12px]">
          <span className="font-medium">{preview.split(' when ')[0]} when </span>
          {preview.split(' when ').slice(1).join(' when ')}
        </p>
      )}
      <FieldErrors errors={groupErrors} attempted={attempted} />
    </Section>
  );
}

function NumberField({ id, label, hint, value, onChange, step = 'any', min = 0, max, suffix, error }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-[11px] tracking-wide text-muted-foreground uppercase">
        <Hint id={hint}>{label}</Hint>
      </Label>
      <div className="flex items-center gap-1.5">
        <Input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={Boolean(error)} className="h-8 w-28 font-mono text-[13px]" />
        {suffix && <span className="text-[12px] text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  );
}

/** Intervals/periods that the chosen indicators would break are disabled (with the reason on hover), never hidden. */
function TimeframeSelect({ label, value, options, onChange, hint }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-[11px] tracking-wide text-muted-foreground uppercase">
        <Hint id={hint}>{label}</Hint>
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="h-8 w-32 text-[13px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) =>
            o.disabled ? (
              <Hint key={o.id} label={o.reason} side="right" asChild>
                <div>
                  <SelectItem value={o.id} disabled>
                    {o.label}
                  </SelectItem>
                </div>
              </Hint>
            ) : (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            )
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * Strategy builder dialog. Mount it when needed; it owns the form state.
 * Props:
 *  initial  { state, dropped?, notice? } from stateFromStrategy()/newBuilderState()
 *  mode     'create' | 'edit' | 'copy'
 *  onSave(payload) -> Promise   called with buildPayload(state)
 *  onTest(strategyDef)          opens the backtest preview for the current (valid) definition
 *  onClose()
 */
export default function StrategyBuilder({ initial, mode = 'create', onSave, onTest, onClose }) {
  const [state, setState] = useState(initial.state);
  const [notice, setNotice] = useState(initial.notice || '');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);

  const validation = useMemo(() => validateBuilderState(state, { allowIndicatorOnly: Boolean(initial.allowIndicatorOnly) }), [state, initial.allowIndicatorOnly]);
  const ints = useMemo(() => intervalOptions(state.indicators), [state.indicators]);
  const pers = useMemo(() => periodOptions(state.indicators), [state.indicators]);
  const chips = useMemo(() => restrictionChips(state.indicators), [state.indicators]);
  const errors = validation.errors;
  const timeframe = useMemo(() => ({ interval: state.interval, period: state.period }), [state.interval, state.period]);

  const patch = (p) => setState((s) => ({ ...s, ...p }));

  const changeTimeframe = (p, changed) => {
    const r = resolveTimeframe(state.indicators, { period: state.period, interval: state.interval, ...p }, changed);
    patch({ period: r.period, interval: r.interval });
    setNotice(r.notice);
  };

  const addIndicator = (id) => {
    const next = addIndicatorToState(state, id);
    const r = resolveTimeframe(next.indicators, { period: next.period, interval: next.interval }, 'interval');
    setState({ ...next, period: r.period, interval: r.interval });
    setNotice(r.notice);
  };

  const removeIndicator = (alias) => {
    const { state: next, reset } = removeIndicatorFromState(state, alias);
    setState(next);
    if (reset) setNotice(`${reset} condition${reset > 1 ? 's' : ''} that used "${alias}" now use the close price. Review them.`);
    else setNotice('');
  };

  const setParam = (alias, key, value) =>
    setState((s) => ({ ...s, indicators: s.indicators.map((i) => (i.alias === alias ? { ...i, params: { ...i.params, [key]: value } } : i)) }));

  const rename = (from, to) => {
    const r = renameAlias(state, from, to);
    if (r.error) {
      toast.error(r.error);
      return r.error;
    }
    setState(r.state);
    return '';
  };

  const setStopType = (type) =>
    setState((s) => {
      const next = { ...s, stop: { ...s.stop, type, value: type === 'atr' ? 2 : 8 } };
      return type === 'atr' ? ensureAtrIndicator(next) : next;
    });

  const guard = () => {
    if (validation.ok) return true;
    setAttempted(true);
    toast.error(validation.messages[0] || 'Fix the highlighted fields first.');
    return false;
  };

  const handleSave = async () => {
    if (!guard()) return;
    setSaving(true);
    try {
      await onSave(buildPayload(state));
    } finally {
      setSaving(false);
    }
  };

  const handleTest = () => {
    if (!guard()) return;
    if (validation.indicatorOnly) toast.info('Add entry and exit conditions to run a backtest.');
    else onTest?.(validation.strategy);
  };

  const title = mode === 'edit' ? 'Edit strategy' : mode === 'copy' ? 'Customize template' : 'New strategy';
  const top = (scope) => errorsFor(errors, scope);

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b p-5">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {mode === 'copy' ? 'Built-in templates are read-only. Saving creates your own copy.' : 'Choose a timeframe and indicators, then write the entry and exit rules.'}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {(notice || initial.dropped?.length > 0) && (
            <div className="flex flex-col gap-1 border-b bg-warn-soft px-5 py-3 text-[12px] text-warn">
              {notice && (
                <p className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{notice}</span>
                </p>
              )}
              {initial.dropped?.length > 0 && (
                <p className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>Not available in the indicator library and skipped: {initial.dropped.join(', ')}.</span>
                </p>
              )}
            </div>
          )}

          <Section title="Basics">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="strategy-name">Name</Label>
              <Input id="strategy-name" value={state.name} onChange={(e) => patch({ name: e.target.value })} placeholder="e.g. Trend follower" aria-invalid={attempted && top('name').length > 0} autoFocus maxLength={100} />
              <FieldErrors errors={top('name')} attempted={attempted} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="strategy-description">Notes</Label>
              <Textarea id="strategy-description" rows={2} value={state.description} onChange={(e) => patch({ description: e.target.value })} placeholder="Optional: rationale, market it suits" maxLength={500} />
            </div>
          </Section>

          <Section title="Timeframe" hint="sb_timeframe" description="Bar size and history used for the backtest and the chart.">
            <div className="flex flex-wrap items-end gap-4">
              <TimeframeSelect label="Interval" hint="interval" value={state.interval} options={ints} onChange={(interval) => changeTimeframe({ interval }, 'interval')} />
              <TimeframeSelect label="Range" hint="sb_period" value={state.period} options={pers} onChange={(period) => changeTimeframe({ period }, 'period')} />
            </div>
            {chips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Limited by the indicators:</span>
                {chips.map((c) => (
                  <Badge key={c.key} variant="warn">
                    {c.text}
                  </Badge>
                ))}
              </div>
            )}
            <FieldErrors errors={top('timeframe')} attempted />
          </Section>

          <Section
            title="Indicators"
            hint="sb_indicators"
            description="Each indicator gets an alias that the rules refer to. Indicators that do not work on the chosen timeframe are disabled."
            actions={<IndicatorPicker timeframe={timeframe} onAdd={addIndicator} />}
          >
            {state.indicators.length === 0 ? (
              <p className="text-[12px] text-muted-foreground">No indicators. Rules can still use price and volume.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {state.indicators.map((inst, k) => (
                  <IndicatorRow
                    key={inst.alias}
                    inst={inst}
                    errors={errorsFor(errors, 'indicator', k)}
                    onParam={(key, v) => setParam(inst.alias, key, v)}
                    onRename={(to) => rename(inst.alias, to)}
                    onRemove={() => removeIndicator(inst.alias)}
                  />
                ))}
              </div>
            )}
          </Section>

          <RuleSection which="entry" state={state} setState={setState} errors={errors.filter((e) => e.scope === 'entry')} attempted={attempted} />
          <RuleSection which="exit" state={state} setState={setState} errors={errors.filter((e) => e.scope === 'exit')} attempted={attempted} />

          <Section
            title="Protective stop"
            hint="sb_stop"
            description="Optional. Sells at the stop price when a bar trades through it (a gap fills at the open)."
            actions={<Switch checked={state.stopEnabled} onCheckedChange={(on) => patch({ stopEnabled: on })} aria-label="Enable protective stop" />}
          >
            {state.stopEnabled && (
              <div className="flex flex-wrap items-end gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label className="text-[11px] tracking-wide text-muted-foreground uppercase">Type</Label>
                  <Select value={state.stop.type} onValueChange={setStopType}>
                    <SelectTrigger aria-label="Stop type" className="h-8 w-44 text-[13px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pct">Percent below entry</SelectItem>
                      <SelectItem value="atr">ATR multiple below entry</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <NumberField
                  id="stop-value"
                  label={state.stop.type === 'atr' ? 'ATR multiple' : 'Percent'}
                  hint="sb_stop"
                  value={state.stop.value}
                  step="any"
                  suffix={state.stop.type === 'atr' ? '× ATR' : '%'}
                  onChange={(value) => patch({ stop: { ...state.stop, value } })}
                  error={top('stop').length > 0}
                />
              </div>
            )}
            <FieldErrors errors={top('stop')} attempted />
          </Section>

          <Section title="Backtest settings" hint="sb_defaults" description="Defaults used when the strategy is backtested. Fills happen at the next bar's open.">
            <div className="flex flex-wrap gap-4">
              <NumberField id="bt-capital" label="Capital" hint="sb_capital" value={state.defaults.initialCapital} suffix="$" min={1} onChange={(v) => patch({ defaults: { ...state.defaults, initialCapital: v } })} />
              <NumberField id="bt-position" label="Position size" hint="sb_position" value={state.defaults.positionPct} suffix="%" min={1} max={100} onChange={(v) => patch({ defaults: { ...state.defaults, positionPct: v } })} />
              <NumberField id="bt-fee" label="Fee" hint="sb_fee" value={state.defaults.feePct} suffix="%" step="0.01" onChange={(v) => patch({ defaults: { ...state.defaults, feePct: v } })} />
              <NumberField id="bt-slip" label="Slippage" hint="sb_slippage" value={state.defaults.slippagePct} suffix="%" step="0.01" onChange={(v) => patch({ defaults: { ...state.defaults, slippagePct: v } })} />
            </div>
            <FieldErrors errors={top('defaults')} attempted />
          </Section>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t p-4">
          <p className={cn('min-w-0 flex-1 truncate text-[12px]', validation.ok ? 'text-muted-foreground' : attempted ? 'text-loss' : 'text-muted-foreground')} title={validation.messages.join('\n')}>
            {validation.ok ? (validation.indicatorOnly ? 'Saves as an indicator preset: no entry or exit rules, so no signals.' : 'Ready to save.') : `${errors.length} thing${errors.length > 1 ? 's' : ''} to fix: ${validation.messages[0]}`}
          </p>
          <Hint id="sb_test" asChild>
            <Button type="button" variant="outline" size="sm" onClick={handleTest} disabled={saving}>
              <FlaskConical /> Test on AAPL
            </Button>
          </Hint>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save strategy'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
