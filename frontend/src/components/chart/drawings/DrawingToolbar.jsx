import { Eraser, Eye, EyeOff, Lock, LockOpen, Magnet, Minus, MousePointer2, MoveUpRight, RectangleHorizontal, Rows3, Slash, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { DRAWING_COLORS, drawingName } from '@/lib/drawings';

const TOOLS = [
  { id: 'cursor', icon: MousePointer2, label: 'Select and move', body: 'Click a drawing to select it, drag it or its end points to move. Esc' },
  { id: 'hline', icon: Minus, label: 'Horizontal level', body: 'Click once to place a support or resistance level. Alt+H' },
  { id: 'trend', icon: Slash, label: 'Trend line', body: 'Click two points, or press and drag. Alt+T' },
  { id: 'ray', icon: MoveUpRight, label: 'Ray', body: 'A line that continues to the right edge. Alt+R' },
  { id: 'fib', icon: Rows3, label: 'Fibonacci retracement', body: 'Click the start of a move, then its end. Alt+F' },
  { id: 'rect', icon: RectangleHorizontal, label: 'Zone', body: 'Draw a price zone (a box). Alt+Z' },
];

const STATUS = { saving: 'Saving…', saved: 'Saved', error: 'Not saved', loading: 'Loading…' };

function ToolButton({ active, onClick, label, body, children, disabled, pressed }) {
  return (
    <Hint label={label} body={body} side="right" asChild>
      <Button type="button" variant={active ? 'secondary' : 'ghost'} size="icon-sm" onClick={onClick} disabled={disabled}
        aria-label={label} aria-pressed={pressed ?? active} className={cn(active && 'text-primary')}>
        {children}
      </Button>
    </Hint>
  );
}

/** Left-hand drawing tools of the full-screen chart. */
export function DrawingToolbar({ tool, onTool, magnet, onMagnet, allHidden, onToggleHidden, canUndo, onUndo, count, onClear, onAskAi, status }) {
  return (
    <nav aria-label="Drawing tools" className="hidden w-11 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r bg-card py-2 sm:flex">
      {TOOLS.map(({ id, icon: Icon, label, body }) => (
        <ToolButton key={id} active={tool === id} onClick={() => onTool(id)} label={label} body={body}>
          <Icon />
        </ToolButton>
      ))}
      <div className="my-1 h-px w-6 bg-border" />
      <ToolButton active={magnet} onClick={() => onMagnet(!magnet)} label="Magnet" body="Snap points to the open, high, low or close of the nearest candle.">
        <Magnet />
      </ToolButton>
      <ToolButton active={false} pressed={allHidden} onClick={onToggleHidden} label={allHidden ? 'Show drawings' : 'Hide drawings'} disabled={!count}>
        {allHidden ? <EyeOff /> : <Eye />}
      </ToolButton>
      <ToolButton active={false} onClick={onUndo} label="Undo" body="Ctrl+Z" disabled={!canUndo}>
        <Undo2 />
      </ToolButton>
      <ToolButton active={false} onClick={onClear} label="Remove all drawings" body="You can undo this." disabled={!count}>
        <Eraser />
      </ToolButton>
      <div className="my-1 h-px w-6 bg-border" />
      <ToolButton active={false} onClick={onAskAi} label="Ask AI about my levels" body="Tests each line and level you drew on past prices and finds support, resistance and patterns.">
        <Sparkles />
      </ToolButton>
      <span role="status" className={cn('mt-auto px-0.5 text-center text-[10px] leading-tight text-muted-foreground', status === 'error' && 'text-destructive')}>
        {count ? `${count}\n` : ''}{STATUS[status] || ''}
      </span>
    </nav>
  );
}

/** Small bar over the chart for the selected drawing: name, colour, lock, delete. */
export function SelectedDrawingBar({ drawing, onChange, onDelete, onClose }) {
  if (!drawing) return null;
  return (
    <div className="pointer-events-auto absolute bottom-9 left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1.5 rounded-lg border bg-popover px-2 py-1 shadow-float"
      role="toolbar" aria-label="Selected drawing">
      <input
        aria-label="Drawing label"
        className="h-7 w-36 rounded-md border bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        placeholder={drawingName({ ...drawing, label: null })}
        defaultValue={drawing.label || ''}
        key={drawing.id}
        maxLength={80}
        onBlur={(e) => e.target.value.trim() !== (drawing.label || '') && onChange({ label: e.target.value.trim() || undefined })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') onClose();
        }}
      />
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Colour">
        {DRAWING_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={drawing.color === c} aria-label={`Colour ${c}`}
            onClick={() => onChange({ color: c })}
            className={cn('size-4 cursor-pointer rounded-full border border-black/10 bg-(--swatch) outline-none focus-visible:ring-2 focus-visible:ring-ring/50', drawing.color === c && 'ring-2 ring-foreground/60 ring-offset-1 ring-offset-popover')}
            style={{ '--swatch': c }} />
        ))}
      </div>
      <Button type="button" variant="ghost" size="icon-xs" aria-label={drawing.locked ? 'Unlock' : 'Lock'} aria-pressed={Boolean(drawing.locked)}
        onClick={() => onChange({ locked: !drawing.locked || undefined })}>
        {drawing.locked ? <Lock /> : <LockOpen />}
      </Button>
      <Button type="button" variant="ghost" size="icon-xs" aria-label="Delete drawing" onClick={onDelete} disabled={drawing.locked}>
        <Trash2 />
      </Button>
    </div>
  );
}
