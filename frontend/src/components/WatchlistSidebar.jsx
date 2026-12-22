import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioLines,
  BarChart2,
  Building2,
  CalendarDays,
  ChevronRight,
  Compass,
  Crown,
  Flame,
  Search,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { GICS_SECTORS, computeSectorCounts } from '@/utils/sectorUtils';
import { getInvestors } from '@/services/api';
import { formatCurrency, formatLargeNumber } from '@/utils/formatters';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Skeleton } from '@/components/ui/misc';
import { Hint } from '@/components/shared/Hint';
import IndexVectorLogo from './Indices/IndexVectorLogo';
import InvestorAvatar from './Investors/InvestorAvatar';
import { openSuperAssistant } from './Assistant/openAssistant';

const INDICES = [
  { id: 'SP500', name: 'S&P 500', symbol: 'SPX', desc: '500 US large caps' },
  { id: 'NASDAQ100', name: 'Nasdaq', symbol: 'NDX', desc: 'Top non-financial Nasdaq names' },
  { id: 'DJIA', name: 'Dow Jones', symbol: 'DJI', desc: '30 US blue chips' },
  { id: 'SP400', name: 'MidCap 400', symbol: 'MID', desc: 'US mid caps' },
  { id: 'SP600', name: 'SmallCap 600', symbol: 'SML', desc: 'US small caps' },
];

const TIERS = [
  { code: 'MEGA', label: 'Mega cap', range: '> $200B', icon: Crown },
  { code: 'LARGE', label: 'Large cap', range: '$10B – $200B', icon: Building2 },
  { code: 'MID', label: 'Mid cap', range: '$2B – $10B', icon: BarChart2 },
  { code: 'SMALL', label: 'Small cap', range: '$300M – $2B', icon: TrendingUp },
  { code: 'MICRO', label: 'Micro cap', range: '< $300M', icon: Activity },
];

const INVESTOR_CATEGORIES = [
  { id: 'All', label: 'All' },
  { id: 'Superinvestor', label: 'Superinvestors' },
  { id: 'Institutional Investor', label: 'Institutions' },
  { id: 'Tech Titan', label: 'Tech titans' },
  { id: 'S&P 500 Executive', label: 'Executives' },
  { id: 'Corporate Insider', label: 'Insiders' },
  { id: 'Politician', label: 'Politicians' },
  { id: 'Federal Reserve', label: 'Fed' },
  { id: 'White House', label: 'White House' },
  { id: 'Trump Administration', label: 'Trump admin' },
  { id: 'Trump Family', label: 'Trump family' },
  { id: 'Trump-Linked Company', label: 'Trump-linked cos' },
];



function SectionLabel({ children, action }) {
  return (
    <div className="flex h-8 items-center justify-between px-2 pt-2">
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{children}</span>
      {action}
    </div>
  );
}

const DOUBLE_CLICK_MS = 250;

function NavRow({ active, onClick, icon, title, subtitle, trailing, className, ...rest }) {
  return (
    <button
      {...rest}
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active && 'bg-accent',
        className
      )}
    >
      {icon}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn('truncate text-[13px] font-medium', !active && 'text-foreground/90')}>{title}</span>
        {subtitle && <span className="truncate text-[11px] text-muted-foreground">{subtitle}</span>}
      </span>
      {trailing ?? <ChevronRight className="size-3.5 text-muted-foreground/50 opacity-0 transition-opacity group-hover:opacity-100" />}
    </button>
  );
}

function IconTile({ icon: Icon, active }) {
  return (
    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md border bg-card text-muted-foreground', active && 'border-foreground/20 text-foreground')}>
      <Icon className="size-3.5" />
    </span>
  );
}

function WatchlistSidebar({
  isOpen = true,
  selectedIndex = 'SP500',
  onSelectIndex,
  selectedTier = 'MEGA',
  onSelectTier,
  selectedSector = 'All',
  onSelectSector,
  navSection = 'indices',
  onOpenUniverseView,
  selectedInvestorId = null,
  onSelectInvestor,
  onOpenInvestorsView,
  stockSignals = {},
  onOpenIndicatorModal,
  activeIndicatorsCount = 0,
  universeStocks = [],
  currentView = 'indices',
  onOpenCalendarView,
  onOpenScannerView,
  onChangeView,}) {
  // One click opens the Super Formula chat page; a quick double-click opens the side panel instead.
  const superClick = useRef(null);
  useEffect(() => () => clearTimeout(superClick.current), []);
  const handleSuperAssistant = useCallback(() => {
    if (superClick.current) {
      clearTimeout(superClick.current);
      superClick.current = null;
      openSuperAssistant();
      return;
    }
    superClick.current = setTimeout(() => {
      superClick.current = null;
      onChangeView?.('assistant');
    }, DOUBLE_CLICK_MS);
  }, [onChangeView]);

  const [investors, setInvestors] = useState([]);
  const [investorsTotal, setInvestorsTotal] = useState(0);
  const [loadingInvestors, setLoadingInvestors] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [investorQuery, setInvestorQuery] = useState('');
  const [investorCategory, setInvestorCategory] = useState('All');

  const sectorCounts = useMemo(() => computeSectorCounts(universeStocks || []), [universeStocks]);

  useEffect(() => {
    if (navSection !== 'investors') return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingInvestors(true);
      try {
        const res = await getInvestors(
          { category: investorCategory === 'All' ? null : investorCategory, query: investorQuery, limit: 30, offset: 0 },
          controller.signal
        );
        setInvestors(res.investors || []);
        setInvestorsTotal(res.total ?? (res.investors?.length || 0));
      } catch (err) {
        if (err.name !== 'AbortError') console.error('Error fetching sidebar investors:', err);
      } finally {
        setLoadingInvestors(false);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [navSection, investorQuery, investorCategory]);

  const loadMore = async () => {
    if (loadingMore || loadingInvestors || investors.length >= investorsTotal) return;
    setLoadingMore(true);
    try {
      const res = await getInvestors({
        category: investorCategory === 'All' ? null : investorCategory,
        query: investorQuery,
        limit: 30,
        offset: investors.length,
      });
      if (res.investors?.length) {
        setInvestors((prev) => {
          const seen = new Set(prev.map((p) => p.investor_id));
          return [...prev, ...res.investors.filter((p) => !seen.has(p.investor_id))];
        });
        if (res.total !== undefined) setInvestorsTotal(res.total);
      }
    } catch (err) {
      console.error('Error loading more sidebar investors:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  const onScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 80) loadMore();
  };

  const selectSector = (name) => {
    onSelectSector?.(name);
    onOpenUniverseView?.(name);
  };

  return (
    <aside
      aria-label="Sidebar"
      data-open={isOpen}
      className={cn(
        'fixed top-14 bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 z-30 flex w-72 max-w-[85vw] shrink-0 flex-col border-r bg-sidebar/85 text-sidebar-foreground shadow-float backdrop-blur-xl backdrop-saturate-150 transition-[translate,margin] duration-300 ease-(--ease-mac)',
        'lg:static lg:bottom-auto lg:z-auto lg:w-64 lg:max-w-none lg:shadow-none',
        isOpen ? 'translate-x-0' : '-translate-x-full lg:-ml-64 lg:translate-x-0'
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" onScroll={navSection === 'investors' ? onScroll : undefined}>
        {navSection === 'indices' && (
          <>
            <SectionLabel>Benchmark indices</SectionLabel>
            <div className="flex flex-col gap-0.5">
              {INDICES.map((idx) => (
                <NavRow
                  key={idx.id}
                  active={selectedIndex === idx.id && currentView === 'universe'}
                  onClick={() => onSelectIndex?.(idx.id)}
                  icon={<IndexVectorLogo indexId={idx.id} size="sm" />}
                  title={idx.name}
                  subtitle={idx.desc}
                />
              ))}
            </div>

            <SectionLabel>Tools</SectionLabel>
            <div className="flex flex-col gap-0.5">
              <NavRow
                active={currentView === 'calendar'}
                onClick={onOpenCalendarView}
                icon={<IconTile icon={CalendarDays} active={currentView === 'calendar'} />}
                title="Events & news"
                subtitle="Earnings, macro and headlines"
              />
              <NavRow
                active={currentView === 'scanner'}
                onClick={onOpenScannerView}
                icon={<IconTile icon={Flame} active={currentView === 'scanner'} />}
                title="Morning scanner"
                subtitle="Relative volume, VWAP, breakouts"
              />
            </div>
          </>
        )}

        {navSection === 'tiers' && (
          <>
            <SectionLabel>
              <Hint id="cap_tier">Market cap</Hint>
            </SectionLabel>
            <div className="flex flex-col gap-0.5">
              {TIERS.map((t) => (
                <NavRow
                  key={t.code}
                  active={selectedTier === t.code}
                  onClick={() => {
                    onSelectTier?.(t.code);
                    onOpenUniverseView?.();
                  }}
                  icon={<IconTile icon={t.icon} active={selectedTier === t.code} />}
                  title={t.label}
                  subtitle={t.range}
                />
              ))}
            </div>

            <SectionLabel
              action={
                selectedSector !== 'All' && (
                  <button type="button" onClick={() => selectSector('All')} className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground">
                    Reset
                  </button>
                )
              }
            >
              <Hint id="sector">Sectors</Hint>
            </SectionLabel>
            <div className="flex flex-col gap-0.5">
              <NavRow
                active={selectedSector === 'All'}
                onClick={() => selectSector('All')}
                icon={<IconTile icon={Compass} active={selectedSector === 'All'} />}
                title="All sectors"
                trailing={<span className="font-mono text-[11px] text-muted-foreground">{universeStocks?.length || 0}</span>}
              />
              {GICS_SECTORS.map((sec) => (
                <NavRow
                  key={sec.id}
                  active={selectedSector === sec.name}
                  onClick={() => selectSector(sec.name)}
                  icon={<IconTile icon={sec.icon} active={selectedSector === sec.name} />}
                  title={sec.name}
                  trailing={sectorCounts[sec.name] ? <span className="font-mono text-[11px] text-muted-foreground">{sectorCounts[sec.name]}</span> : <span />}
                />
              ))}
            </div>
          </>
        )}

        {navSection === 'investors' && (
          <>
            <SectionLabel
              action={
                <button type="button" onClick={onOpenInvestorsView} className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground">
                  View all
                </button>
              }
            >
              Profiles {investorsTotal ? `· ${investorsTotal.toLocaleString()}` : ''}
            </SectionLabel>
            <div className="relative mb-2 px-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={investorQuery} onChange={(e) => setInvestorQuery(e.target.value)} placeholder="Name, organization or ticker" className="h-8 pl-8 text-[13px]" />
            </div>
            <div className="mb-2 flex flex-wrap gap-1 px-1">
              {INVESTOR_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setInvestorCategory(c.id)}
                  className={cn(
                    'h-6 cursor-pointer rounded-md border px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground',
                    investorCategory === c.id && 'border-foreground bg-foreground text-background hover:text-background'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-0.5">
              {loadingInvestors ? (
                Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)
              ) : investors.length === 0 ? (
                <p className="px-2 py-6 text-center text-[13px] text-muted-foreground">No profiles found</p>
              ) : (
                investors.map((inv) => (
                  <NavRow
                    key={inv.investor_id}
                    active={selectedInvestorId === inv.investor_id}
                    onClick={() => onSelectInvestor?.(inv.investor_id)}
                    icon={<InvestorAvatar photoUrl={inv.photo_url} name={inv.name} companySymbol={inv.company_symbol} size="sm" />}
                    title={inv.name}
                    subtitle={inv.role || inv.organization || inv.category}
                    trailing={
                      <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground">
                        {inv.total_portfolio_value ? formatLargeNumber(inv.total_portfolio_value) : inv.company_symbol || ''}
                      </span>
                    }
                  />
                ))
              )}
              {loadingMore && <p className="py-2 text-center text-[11px] text-muted-foreground">Loading more…</p>}
            </div>
          </>
        )}
      </div>

      <div className="shrink-0 border-t px-2 pb-2">
        <SectionLabel>Super tools</SectionLabel>
        <Hint
          side="right"
          label="Super Assistant"
          body="Click to open the full chat page. Double-click to open it as a side panel next to the page you're on. Shortcut: Ctrl+Shift+Space."
        >
          <NavRow
            onClick={handleSuperAssistant}
            icon={<IconTile icon={AudioLines} />}
            title="Super Assistant"
            subtitle="Double-click for side panel"
          />
        </Hint>
      </div>

      {currentView === 'ticker' && (
        <div className="border-t p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Signals</span>
            <Hint id="indicators" asChild>
              <Button variant="outline" size="xs" onClick={onOpenIndicatorModal}>
                <SlidersHorizontal />
                Indicators{activeIndicatorsCount ? ` · ${activeIndicatorsCount}` : ''}
              </Button>
            </Hint>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <Signal label="RSI 14" hint="rsi" value={stockSignals.rsi_value != null ? stockSignals.rsi_value.toFixed(1) : null} />
            <Signal
              label="MACD"
              hint="macd"
              value={stockSignals.macd != null ? stockSignals.macd.toFixed(2) : null}
              tone={stockSignals.macd != null ? (stockSignals.macd >= 0 ? 'text-gain' : 'text-loss') : undefined}
            />
            <Signal label="ATR 14" hint="atr" value={stockSignals.atr ? formatCurrency(stockSignals.atr) : null} />
            <Signal label="ADR 14" body="Average daily range: typical high-to-low move per day over 14 days." value={stockSignals.adr ? formatCurrency(stockSignals.adr) : null} />
          </div>
        </div>
      )}
    </aside>
  );
}

function Signal({ label, hint, body, value, tone }) {
  return (
    <div className="flex items-center justify-between rounded-md bg-muted/60 px-2 py-1.5">
      <span className="text-[11px] text-muted-foreground">
        <Hint id={hint} body={body} label={body ? label : undefined}>
          {label}
        </Hint>
      </span>
      <span className={cn('font-mono text-xs font-medium', tone)}>{value ?? '—'}</span>
    </div>
  );
}

export default memo(WatchlistSidebar);
