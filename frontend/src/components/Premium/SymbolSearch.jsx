import { useEffect, useId, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { searchStocks } from '@/services/api';

const SYMBOL_RE = /^[A-Z0-9.^=-]{1,15}$/;

/**
 * Ticker search that loads as soon as you choose a result: type, then click a row or press Enter.
 * Arrow keys move through the results. A ticker that is not in the stock list (an index such as ^GSPC) can still be
 * loaded by pressing Enter on what you typed.
 *   value     the symbol currently loaded
 *   onSelect  called with the chosen symbol; the caller loads it
 */
export default function SymbolSearch({ value, onSelect, className }) {
  const listId = useId();
  const boxRef = useRef(null);
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [resultsFor, setResultsFor] = useState(''); // the query the current results belong to
  const pendingEnter = useRef(false); // Enter pressed before the results for the typed text arrived
  const chooseRef = useRef(null);

  // Keep the box in step with the loaded symbol (it can change from outside).
  useEffect(() => setText(value), [value]);

  // Search 200 ms after the last keystroke. Opening the box without typing shows nothing to search.
  useEffect(() => {
    const q = text.trim();
    if (!open || !q || q.toUpperCase() === value) {
      setResults([]);
      setLoading(false);
      return undefined;
    }
    const ctl = new AbortController();
    setLoading(true);
    setFailed(false);
    const timer = setTimeout(async () => {
      try {
        const found = (await searchStocks(q, 8, ctl.signal)) || [];
        if (ctl.signal.aborted) return;
        setResults(found);
        setResultsFor(q);
        setActive(0);
        if (pendingEnter.current) {
          pendingEnter.current = false;
          if (found[0]) chooseRef.current(found[0].symbol);
          else if (SYMBOL_RE.test(q.toUpperCase())) chooseRef.current(q.toUpperCase());
        }
      } catch (err) {
        if (!ctl.signal.aborted && err.name !== 'AbortError') {
          setResults([]);
          setResultsFor(q);
          setFailed(true);
          if (pendingEnter.current) {
            pendingEnter.current = false;
            if (SYMBOL_RE.test(q.toUpperCase())) chooseRef.current(q.toUpperCase());
          }
        }
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [text, open, value]);

  // Click outside: close and put the loaded symbol back in the box.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!boxRef.current?.contains(e.target)) {
        setOpen(false);
        setText(value);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, value]);

  const choose = (symbol) => {
    setOpen(false);
    setText(symbol);
    if (symbol !== value) onSelect(symbol);
  };

  chooseRef.current = choose;

  const typed = text.trim().toUpperCase();
  const canLoadTyped = SYMBOL_RE.test(typed);
  const resultsAreCurrent = resultsFor === text.trim();

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!typed || typed === value) return;
      if (resultsAreCurrent && results[active]) choose(results[active].symbol);
      else if (resultsAreCurrent && canLoadTyped) choose(typed);
      else pendingEnter.current = true; // load as soon as the results for what was typed arrive
    } else if (e.key === 'Escape') {
      pendingEnter.current = false;
      setOpen(false);
      setText(value);
    }
  };

  const showList = open && typed && typed !== value;

  return (
    <div ref={boxRef} className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && resultsAreCurrent && results[active] ? `${listId}-${active}` : undefined}
        aria-label="Search symbol"
        autoComplete="off"
        spellCheck={false}
        maxLength={15}
        placeholder="Search ticker or company"
        value={text}
        onChange={(e) => {
          pendingEnter.current = false; // a new keystroke cancels an Enter that was waiting
          setText(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="h-9 w-full min-w-0 rounded-md border bg-transparent pr-8 pl-8 font-mono text-base outline-none placeholder:font-sans placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:w-60 sm:text-[13px]"
      />
      {loading && <Spinner className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />}

      {showList && (
        <div id={listId} role="listbox" aria-label="Matching symbols" className="absolute top-full left-0 z-50 mt-1 max-h-72 w-full max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-lg border bg-popover text-popover-foreground shadow-float sm:w-[22rem]">
          {loading && <div role="status" className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground"><Spinner className="size-3.5" /> Searching symbols…</div>}
          {resultsAreCurrent && results.map((r, i) => (
            <button
              key={r.symbol}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(r.symbol)}
              className={cn('flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-[13px] outline-none', i === active && 'bg-accent')}
            >
              <span className="w-14 shrink-0 font-mono text-xs font-semibold">{r.symbol}</span>
              <span className="min-w-0 flex-1 truncate">{r.name}</span>
              {r.sector && <span className="hidden max-w-24 truncate text-[11px] text-muted-foreground sm:inline">{r.sector}</span>}
            </button>
          ))}
          {!loading && resultsAreCurrent && results.length === 0 && (
            <div className="px-3 py-2.5 text-xs text-muted-foreground">
              {failed ? 'Search is unavailable right now.' : `No stock matches “${text.trim()}”.`}
              {canLoadTyped && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-foreground underline underline-offset-2" onClick={() => choose(typed)}>
                  Load {typed} anyway
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
