import { memo, useState } from 'react';
import { AudioLines, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { openSuperAssistant } from './Assistant/openAssistant';
import { NAV_VIEWS } from './navItems';

/* Phones fit five tabs comfortably; the rest of the pages live under "More". */
const PRIMARY = ['indices', 'scanner', 'assistant', 'portfolio'];
const SHORT_LABEL = { assistant: 'Formula' };
const byValue = Object.fromEntries(NAV_VIEWS.map((v) => [v.value, v]));
const TABS = PRIMARY.map((v) => byValue[v]);
const MORE = NAV_VIEWS.filter((v) => !PRIMARY.includes(v.value));

function TabButton({ active, icon: Icon, label, onClick, ...rest }) {
  return (
    <button
      {...rest}
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active && 'text-foreground'
      )}
    >
      <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200', active && 'bg-accent')}>
        <Icon className="size-[18px]" strokeWidth={active ? 2.4 : 2} />
      </span>
      <span className="max-w-full truncate leading-none">{label}</span>
    </button>
  );
}

function MoreRow({ icon: Icon, label, description, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
        active && 'bg-accent'
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{label}</span>
        {description && <span className="truncate text-xs text-muted-foreground">{description}</span>}
      </span>
      <ChevronRight className="size-4 text-muted-foreground/60" />
    </button>
  );
}

const MORE_TEXT = {
  calendar: 'Earnings, macro and headlines',
  universe: 'Every stock by index, size and sector',
  investors: 'What famous investors hold',
};

/** Bottom tab bar for phones and tablets (< 1024px). Desktop uses the header nav instead. */
function MobileNav({ currentView, onChangeView }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE.some((v) => v.value === currentView);
  const go = (view) => {
    setMoreOpen(false);
    onChangeView?.(view);
  };

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-xl items-stretch justify-around px-1">
        {TABS.map(({ value, label, icon }) => (
          <li key={value} className="flex min-w-0 flex-1">
            <TabButton active={currentView === value} icon={icon} label={SHORT_LABEL[value] ?? label} onClick={() => onChangeView?.(value)} />
          </li>
        ))}
        <li className="flex min-w-0 flex-1">
          <TabButton active={moreActive} icon={MoreHorizontal} label="More" aria-haspopup="dialog" onClick={() => setMoreOpen(true)} />
        </li>
      </ul>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="gap-2 rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">Other pages and tools</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 px-3">
            {MORE.map(({ value, label, icon }) => (
              <MoreRow key={value} icon={icon} label={label} description={MORE_TEXT[value]} active={currentView === value} onClick={() => go(value)} />
            ))}
            <div className="my-1 border-t" />
            <MoreRow
              icon={AudioLines}
              label="Super Assistant"
              description="Ask about the page you are on, by voice"
              onClick={() => {
                setMoreOpen(false);
                openSuperAssistant();
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
    </nav>
  );
}

export default memo(MobileNav);
