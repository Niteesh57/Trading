import { useCallback, useState } from 'react';
import { SlidersHorizontal, Star } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WatchlistsSection } from './parts/WatchlistsSection';
import { PresetsSection } from './parts/PresetsSection';

export default function UserPlatformModal({
  isOpen,
  onClose,
  initialTab = 'watchlists', // 'watchlists' | 'presets'
  onSelectStock,
  onApplyPreset,
  activeIndicators,
}) {
  const [activeTab, setActiveTab] = useState(initialTab === 'presets' ? 'presets' : 'watchlists');
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);

  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    setActiveTab(initialTab === 'presets' ? 'presets' : 'watchlists');
  }

  const handleSelectStock = useCallback(
    (sym) => {
      onSelectStock?.(sym);
      onClose();
    },
    [onSelectStock, onClose]
  );

  return (
    <Dialog open={isOpen} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl gap-4">
        <DialogHeader>
          <DialogTitle>Your workspace</DialogTitle>
          <DialogDescription className="text-[13px]">Watchlists and saved indicator presets.</DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0 gap-4">
          <TabsList variant="line">
            <TabsTrigger value="watchlists">
              <Star />
              Watchlists
            </TabsTrigger>
            <TabsTrigger value="presets">
              <SlidersHorizontal />
              Presets
            </TabsTrigger>
          </TabsList>
          <TabsContent value="watchlists">
            <WatchlistsSection compact onSelectStock={handleSelectStock} />
          </TabsContent>
          <TabsContent value="presets">
            <PresetsSection onApplyPreset={onApplyPreset} onApplied={onClose} activeIndicators={activeIndicators} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
