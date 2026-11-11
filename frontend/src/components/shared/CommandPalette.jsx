import { useEffect, useState } from 'react';
import { Activity, CalendarDays, Flame, LayoutGrid, Moon, Sun, Users } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandSeparator,
} from '@/components/ui/command';
import { searchStocks } from '@/services/api';
import { formatCurrency } from '@/utils/formatters';
import { useTheme } from '@/theme/ThemeProvider';

const VIEWS = [
  { value: 'indices', label: 'Indices', icon: Activity },
  { value: 'scanner', label: 'Morning scanner', icon: Flame },
  { value: 'calendar', label: 'Events & news', icon: CalendarDays },
  { value: 'universe', label: 'Universe', icon: LayoutGrid },
  { value: 'investors', label: 'Investor profiles', icon: Users },
];

/** ⌘K / Ctrl+K palette: ticker search plus quick navigation. */
export function CommandPalette({ open, onOpenChange, onSelectSymbol, onChangeView }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchStocks(q, 12);
        if (!cancelled) setResults(res || []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const run = (fn) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false} title="Search" description="Search tickers or jump to a page">
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search ticker or company…" />
      <CommandList>
        {loading && query && <CommandLoading>Searching…</CommandLoading>}
        {!loading && query && results.length === 0 && <CommandEmpty>No matches for “{query}”.</CommandEmpty>}

        {results.length > 0 && (
          <CommandGroup heading="Stocks">
            {results.map((r) => (
              <CommandItem key={r.symbol} value={r.symbol} onSelect={() => run(() => onSelectSymbol(r.symbol))}>
                <span className="w-14 shrink-0 font-mono text-xs font-semibold">{r.symbol}</span>
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="hidden truncate text-xs text-muted-foreground sm:inline">{r.sector}</span>
                {r.current_price != null && <span className="font-mono text-xs text-muted-foreground">{formatCurrency(r.current_price)}</span>}
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {!query && (
          <>
            <CommandGroup heading="Go to">
              {VIEWS.map(({ value, label, icon: Icon }) => (
                <CommandItem key={value} value={value} onSelect={() => run(() => onChangeView(value))}>
                  <Icon />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Preferences">
              <CommandItem value="theme" onSelect={() => run(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))}>
                {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
                Switch to {resolvedTheme === 'dark' ? 'light' : 'dark'} theme
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
