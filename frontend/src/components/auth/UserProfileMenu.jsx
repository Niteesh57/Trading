import { Crown, KeyRound, LogIn, LogOut, Palette, ShieldCheck, SlidersHorizontal, Star, ChevronDown, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { THEME_OPTIONS } from '@/components/shared/ThemeToggle';

function ThemeSubmenu() {
  const { theme, setTheme } = useTheme();
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Palette />
        Theme
        <span className="ml-auto text-xs text-muted-foreground capitalize">{theme}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-40">
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} onSelect={(e) => e.preventDefault()}>
              <Icon />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

export default function UserProfileMenu({ onOpenUserModal, onNavigateAccount, onNavigateView }) {
  const { user, isAuthenticated, logout, openAuthModal, openChangePassword } = useAuth();
  // Visibility only; the backend enforces admin access. Email fallback kept from the previous menu.
  const isAdmin = user?.role === 'admin' || user?.email === 'admin517@gmail.com';

  if (!isAuthenticated || !user) {
    return (
      <Button size="sm" variant="outline" onClick={() => openAuthModal('login')}>
        <LogIn />
        Sign in
      </Button>
    );
  }

  const displayName = user.full_name || user.username || user.email;
  const initial = (user.username || user.email || 'U')[0].toUpperCase();

  const goAccount = (tab) => {
    if (onNavigateAccount) onNavigateAccount(tab);
    else onOpenUserModal?.(tab);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Account and settings"
          className="flex h-8 cursor-pointer items-center gap-2 rounded-full border bg-card pr-2.5 pl-1 text-[13px] font-medium transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-accent"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">{initial}</span>
          <span className="hidden max-w-28 truncate md:inline">{user.username || displayName}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5 py-2 font-normal">
          <span className="truncate text-[13px] font-semibold text-foreground">{displayName}</span>
          <span className="truncate text-xs text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => goAccount('watchlists')}>
            <Star />
            My watchlists
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onNavigateView?.('strategies')}>
            <SlidersHorizontal />
            Strategy presets
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onNavigateView?.('premium')}>
            <Crown />
            Premium strategies
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Settings</DropdownMenuLabel>
        <ThemeSubmenu />
        <DropdownMenuItem onSelect={() => (onNavigateView ? onNavigateView('change-password') : openChangePassword())}>
          <KeyRound />
          Change password
        </DropdownMenuItem>
        {isAdmin && (
          <>
            <DropdownMenuItem onSelect={() => onNavigateView?.('users')}>
              <Users />
              Users
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onNavigateView?.('admin')}>
              <ShieldCheck />
              Admin console
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={logout}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
