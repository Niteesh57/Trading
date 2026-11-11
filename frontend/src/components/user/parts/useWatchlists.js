import { useCallback, useEffect, useMemo, useState } from 'react';
import { userPlatformService } from '@/services/userPlatformService';
import { toast } from '@/components/ui/sonner';

/** Watchlist state + actions shared by UserAccountWorkspace and UserPlatformModal. */
export function useWatchlists({ enabled = true } = {}) {
  const [watchlists, setWatchlists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await userPlatformService.getWatchlists();
      const list = data || [];
      setWatchlists(list);
      setActiveId((cur) => (cur && list.some((w) => w.id === cur) ? cur : list[0]?.id ?? null));
    } catch (e) {
      console.error('Failed to load watchlists:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const create = useCallback(async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createWatchlist(trimmed);
      setWatchlists((prev) => [...prev, created]);
      setActiveId(created.id);
      toast.success(`Created “${created.name || trimmed}”`);
      return true;
    } catch (err) {
      toast.error(err.message || 'Failed to create watchlist.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const addSymbol = useCallback(
    async (symbol) => {
      const sym = symbol.trim();
      if (!sym || !activeId) return false;
      try {
        setIsSubmitting(true);
        const updated = await userPlatformService.addSymbol(activeId, sym);
        setWatchlists((prev) => prev.map((w) => (w.id === activeId ? updated : w)));
        toast.success(`Added ${sym.toUpperCase()}`);
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to add ticker.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeId]
  );

  const removeSymbol = useCallback(
    async (symbol) => {
      if (!activeId) return;
      try {
        const updated = await userPlatformService.removeSymbol(activeId, symbol);
        setWatchlists((prev) => prev.map((w) => (w.id === activeId ? updated : w)));
        toast.success(`Removed ${symbol}`);
      } catch (err) {
        toast.error(err.message || 'Failed to remove ticker.');
      }
    },
    [activeId]
  );

  const remove = useCallback(async (id) => {
    try {
      await userPlatformService.deleteWatchlist(id);
      setWatchlists((prev) => {
        const next = prev.filter((w) => w.id !== id);
        setActiveId((cur) => (cur === id ? next[0]?.id ?? null : cur));
        return next;
      });
      toast.success('Watchlist deleted');
    } catch (err) {
      toast.error(err.message || 'Failed to delete watchlist.');
    }
  }, []);

  const active = useMemo(() => watchlists.find((w) => w.id === activeId) || watchlists[0] || null, [watchlists, activeId]);

  return { watchlists, loading, active, activeId, setActiveId, isSubmitting, create, addSymbol, removeSymbol, remove, reload: load };
}
