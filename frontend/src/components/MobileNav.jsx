import { memo } from 'react';
import { cn } from '@/lib/utils';
import { NAV_VIEWS } from './navItems';

/** Bottom tab bar for phones and tablets (< 1024px). Desktop uses the header nav instead. */
function MobileNav({ currentView, onChangeView }) {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-xl items-stretch justify-around px-1">
        {NAV_VIEWS.map(({ value, label, icon: Icon }) => {
          const active = currentView === value;
          return (
            <li key={value} className="flex min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onChangeView?.(value)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  active && 'text-foreground'
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200',
                    active && 'bg-accent'
                  )}
                >
                  <Icon className="size-[18px]" strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className="max-w-full truncate leading-none">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default memo(MobileNav);
