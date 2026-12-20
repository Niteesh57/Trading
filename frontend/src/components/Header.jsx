import { memo, useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, PanelLeft, Search } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/misc';
import { Hint } from '@/components/shared/Hint';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { CommandPalette } from '@/components/shared/CommandPalette';
import { cn } from '@/lib/utils';
import UserProfileMenu from './auth/UserProfileMenu';
import ReleaseNotesButton from './ReleaseNotes/ReleaseNotesButton';
import { NAV_GROUPS, NAV_VIEWS as VIEWS, TOP_LEVEL_VIEWS as TOP_LEVEL } from './navItems';



/** `compact` hides the name when a breadcrumb needs the room (until very wide screens). */
function Brand({ onClick, compact = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Advanced Formula home"
      className="flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex size-7 items-center justify-center rounded-lg bg-foreground text-background">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 5H6.5l6 7-6 7H18" />
        </svg>
      </span>
      <span className={cn('hidden text-[15px] font-semibold tracking-tight whitespace-nowrap', compact ? '2xl:inline' : 'sm:inline')}>Advanced Formula</span>
    </button>
  );
}

const NAV_SHOW_MS = 8000; // after a page change the page menu stays open this long, then folds to an arrow

function NavButton({ value, label, icon: Icon, hint, active, onChangeView, showLabel = false }) {
  return (
    <Hint id={hint} asChild side="bottom">
      <button
        type="button"
        onClick={() => onChangeView?.(value)}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
          active && 'bg-card text-foreground shadow-sm'
        )}
      >
        <Icon className="size-3.5" />
        <span className={showLabel ? undefined : 'hidden xl:inline'}>{label}</span>
      </button>
    </Hint>
  );
}

/**
 * Page menu that opens sideways. It shows for a few seconds whenever the page changes, then folds to the current
 * page and an arrow. The arrow opens it again; it stays open while the pointer or keyboard focus is inside it.
 */
function MainNav({ currentView, onChangeView }) {
  const [expanded, setExpanded] = useState(true);
  const [holding, setHolding] = useState(false);
  const [shownFor, setShownFor] = useState(currentView);
  if (shownFor !== currentView) {
    setShownFor(currentView);
    setExpanded(true);
  }
  useEffect(() => {
    if (!expanded || holding) return undefined;
    const timer = setTimeout(() => setExpanded(false), NAV_SHOW_MS);
    return () => clearTimeout(timer);
  }, [expanded, holding, shownFor]);

  const current = VIEWS.find((v) => v.value === currentView);
  return (
    <nav
      aria-label="Main"
      className="hidden items-center rounded-lg bg-muted p-[3px] lg:flex"
      onPointerEnter={() => setHolding(true)}
      onPointerLeave={() => setHolding(false)}
      onFocus={() => setHolding(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHolding(false); }}
    >
      {!expanded && current && <NavButton {...current} active onChangeView={onChangeView} showLabel />}
      <div
        id="main-nav-pages"
        inert={!expanded}
        className={cn(
          'flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity] duration-300 ease-(--ease-mac)',
          expanded ? 'max-w-[56rem] opacity-100' : 'max-w-0 opacity-0'
        )}
      >
        {NAV_GROUPS.map((group, g) => (
          <div key={group.label} className="flex items-center gap-0.5" role="group" aria-label={group.label}>
            {g > 0 && <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />}
            {group.views.map((v) => (
              <NavButton key={v.value} {...v} active={currentView === v.value} onChangeView={onChangeView} />
            ))}
          </div>
        ))}
      </div>
      <Hint label={expanded ? 'Fold the page menu' : 'Show all pages'} asChild side="bottom">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls="main-nav-pages"
          aria-label={expanded ? 'Fold the page menu' : 'Show all pages'}
          className="ml-0.5 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-card hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {expanded ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
        </button>
      </Hint>
    </nav>
  );
}

function Header({
  activeSymbol,
  onSelectSymbol,
  isSidebarOpen,
  onToggleSidebar,
  currentView = 'indices',
  onChangeView,
  selectedInvestorId = null,
  onGoBack,
  backTarget = null,
  canGoBack = false,
  onOpenUserModal,
  onNavigateAccount,
}) {
  const { isAuthenticated } = useAuth();
  const [paletteOpen, setPaletteOpen] = useState(false);

  if (!isAuthenticated) {
    return (
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-background px-4">
        <Brand />
        <ThemeToggle />
      </header>
    );
  }

  const isInvestorDetail = currentView === 'investors' && selectedInvestorId;
  const crumb =
    currentView === 'ticker'
      ? activeSymbol
      : isInvestorDetail
        ? selectedInvestorId.replace(/-/g, ' ')
        : null;
  const showBack = crumb || (canGoBack && backTarget && !TOP_LEVEL.includes(currentView));

  return (
    <header className="relative z-40 flex h-14 min-w-0 shrink-0 items-center gap-2 border-b bg-background px-2 sm:gap-3 sm:px-3 md:px-4">
      <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
        {currentView !== 'assistant' && (
        <Hint id="sidebar_toggle" asChild>
          <Button variant="ghost" size="icon-sm" onClick={onToggleSidebar} aria-label={isSidebarOpen ? 'Hide sidebar' : 'Show sidebar'} aria-pressed={isSidebarOpen}>
            <PanelLeft />
          </Button>
        </Hint>
        )}
        <div className={showBack ? 'max-sm:hidden' : undefined}>
          <Brand compact={Boolean(showBack)} onClick={() => onChangeView?.('indices')} />
        </div>
        {showBack && (
          <Hint label="Go back" asChild>
            <Button variant="ghost" size="icon-sm" onClick={onGoBack} aria-label="Go back" className="xl:hidden">
              <ArrowLeft />
            </Button>
          </Hint>
        )}

        {showBack && (
          <nav aria-label="Breadcrumb" className="ml-2 hidden min-w-0 items-center gap-1 text-[13px] xl:flex">
            <Hint label={backTarget?.label ? `Back to ${backTarget.label}` : 'Go back'} asChild>
              <Button variant="ghost" size="xs" onClick={onGoBack} className="text-muted-foreground">
                <ArrowLeft />
                <span className="max-w-32 truncate">{backTarget?.label || 'Back'}</span>
              </Button>
            </Hint>
            {crumb && (
              <>
                <ChevronRight className="size-3.5 text-muted-foreground/60" />
                <span className={cn('max-w-36 truncate rounded-md bg-muted px-2 py-0.5 font-medium', currentView === 'ticker' ? 'font-mono text-xs' : 'capitalize')}>
                  {crumb}
                </span>
              </>
            )}
          </nav>
        )}
      </div>

      {/* The search box adapts to the room it gets: full label and Ctrl K when wide, just "Search" when tight. */}
      <div className="@container flex min-w-0 flex-1 justify-center sm:px-2">
        <Hint id="search" asChild>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search tickers or companies"
            className="flex h-9 w-full min-w-9 max-w-md cursor-pointer items-center gap-2 rounded-lg border bg-muted/50 px-3 text-[13px] text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:h-8"
          >
            <Search className="size-4 shrink-0" />
            <span className="flex-1 truncate text-left @max-[5rem]:hidden">
              <span className="@[15rem]:hidden">Search</span>
              <span className="hidden @[15rem]:inline">Search tickers or companies</span>
            </span>
            <Kbd className="hidden @[19rem]:inline-flex pointer-coarse:hidden">Ctrl K</Kbd>
          </button>
        </Hint>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        <MainNav currentView={currentView} onChangeView={onChangeView} />
        <ReleaseNotesButton />
        <ThemeToggle className="max-sm:hidden" />
        <UserProfileMenu onOpenUserModal={onOpenUserModal} onNavigateAccount={onNavigateAccount} onNavigateView={onChangeView} />
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onSelectSymbol={onSelectSymbol} onChangeView={onChangeView} />
    </header>
  );
}

export default memo(Header);
