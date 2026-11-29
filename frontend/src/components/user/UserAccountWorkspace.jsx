import { useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { ArrowLeft, KeyRound, LogOut, SlidersHorizontal, Star } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WatchlistsSection } from './parts/WatchlistsSection';
import { PresetsSection } from './parts/PresetsSection';
import { PasswordSection } from './parts/PasswordSection';

const TABS = ['watchlists', 'presets', 'password'];
const normalizeTab = (tab) => (TABS.includes(tab) ? tab : 'watchlists');

export default function UserAccountWorkspace({
  initialTab = 'watchlists', // 'watchlists' | 'presets' | 'password'
  onBack,
  onSelectStock,
  onApplyPreset,
  activeIndicators,
}) {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState(normalizeTab(initialTab));
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  useAssistantSurface('account', {
    context: { tab: activeTab },
    controls: { tab: field(activeTab, TABS, setActiveTab) },
  });

  // Follow initialTab when the parent changes it (e.g. menu → "My watchlists").
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    if (initialTab) setActiveTab(normalizeTab(initialTab));
  }

  const displayName = user?.username || user?.email || 'Account';
  const initial = (user?.username || user?.email || 'A')[0].toUpperCase();

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && (
            <Button variant="outline" size="sm" onClick={onBack}>
              <ArrowLeft />
              Back
            </Button>
          )}
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full border bg-muted text-sm font-semibold">
            {initial}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight">{displayName}</h1>
            {user?.email && <p className="truncate text-[13px] text-muted-foreground">{user.email}</p>}
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={logout} className="text-loss hover:bg-loss-soft hover:text-loss">
          <LogOut />
          Sign out
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-5">
        <TabsList variant="line">
          <TabsTrigger value="watchlists">
            <Star />
            Watchlists
          </TabsTrigger>
          <TabsTrigger value="presets">
            <SlidersHorizontal />
            Presets
          </TabsTrigger>
          <TabsTrigger value="password">
            <KeyRound />
            Password
          </TabsTrigger>
        </TabsList>

        <TabsContent value="watchlists">
          <WatchlistsSection onSelectStock={onSelectStock} />
        </TabsContent>
        <TabsContent value="presets">
          <PresetsSection onApplyPreset={onApplyPreset} activeIndicators={activeIndicators} />
        </TabsContent>
        <TabsContent value="password">
          <PasswordSection email={user?.email} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
