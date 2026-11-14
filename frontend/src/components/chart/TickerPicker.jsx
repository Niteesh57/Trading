import { useEffect, useId, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { searchStocks } from '@/services/api';

const SYMBOL_RE = /^[A-Z0-9^][A-Z0-9.\-^=]{0,14}$/;

/**
 * Search-as-you-type ticker picker (ticker or company name). The result list is inline so it works inside a popover.
 * Arrow keys move, Enter or a click picks. Enter on text that looks like a ticker but has no match picks it as typed
 * (ETFs and indices such as ^GSPC are not always in the stock list).
 *   onPick(symbol)  called once per choice; the field clears afterwards
 *   exclude         symbols that cannot be picked (already added, the chart symbol)
 */
export default function TickerPicker({ onPick, exclude = [], placeholder = 'Search ticker or company', disabled = false, ariaLabel = 'Search ticker', className }) {
  const listId = useId();
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [resultsFor, setResultsFor] = useState('');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [notice, setNotice] = useState(null);

  const q = text.trim();
  const typed = q.toUpperCase();
  const current = resultsFor === q;
  const blocked = useRef(new Set());
  blocked.current = new Set(exclude.map((s) => String(s).toUpperCase()));

  useEffect(() => {
    if (!q) return undefined;
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setFailed(false);
      try {
        const found = (await searchStocks(q, 8, ctl.signal)) || [];
        if (ctl.signal.aborted) return;
        setResults(found);
        setResultsFor(q);
        setActive(0);
      } catch (err) {
        if (err?.name === 'AbortError' || ctl.signal.aborted) return;
        setResults([]);
        setResultsFor(q);
        setFailed(true);
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q]);

  const pick = (symbol) => {
    const sym = String(symbol).toUpperCase();
    if (blocked.current.has(sym)) {
      setNotice(`${sym} is already used`);
      return;
    }
    setNotice(null);
    setText('');
    setResults([]);
    onPick(sym);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!typed) return;
      if (current && results[active]) pick(results[active].symbol);
      else if (SYMBOL_RE.test(typed)) pick(typed);
    } else if (e.key === 'Escape' && text) {
      e.stopPropagation(); // clear the field first, a second Escape closes the popover
      setText('');
    }
  };

  const showList = Boolean(q);

  return (
    <div className={className}>
      <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck={false}
        maxLength={30}
        disabled={disabled}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setNotice(null);
        }}
        onKeyDown={onKeyDown}
        className="h-8 w-full rounded-md border bg-background pr-8 pl-8 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
      />
      {loading && <Spinner className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />}
      </div>

      {showList && (
        <div id={listId} role="listbox" className="mt-1 max-h-56 overflow-y-auto rounded-lg border bg-card">
          {current &&
            results.map((r, i) => {
              const used = blocked.current.has(String(r.symbol).toUpperCase());
              return (
                <button
                  key={r.symbol}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  disabled={used}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(r.symbol)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2 px-2.5 py-1.5 text-left text-[13px] outline-none disabled:cursor-not-allowed disabled:opacity-40',
                    i === active && 'bg-accent'
                  )}
                >
                  <span className="w-14 shrink-0 font-mono text-xs font-semibold">{r.symbol}</span>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                </button>
              );
            })}
          {!loading && current && results.length === 0 && (
            <div className="px-2.5 py-2 text-xs text-muted-foreground">
              {failed ? 'Search is unavailable right now.' : `No match for “${q}”.`}
              {SYMBOL_RE.test(typed) && (
                <button type="button" className="ml-1 cursor-pointer font-medium text-foreground underline underline-offset-2" onClick={() => pick(typed)}>
                  Use {typed}
                </button>
              )}
            </div>
          )}
          {!current && <div className="px-2.5 py-2 text-xs text-muted-foreground">Searching…</div>}
        </div>
      )}
      {notice && (
        <p role="alert" className="mt-1 text-xs text-loss">
          {notice}
        </p>
      )}
    </div>
  );
}
