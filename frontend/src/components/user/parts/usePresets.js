import { useCallback, useEffect, useState } from 'react';
import { userPlatformService } from '@/services/userPlatformService';
import { toast } from '@/components/ui/sonner';

const DEFAULT_INDICATORS = { sma20: true, sma50: true, rsi: true, volume_sma20: true };

/** Calls a userPlatformService method, failing with a readable message if the service doesn't provide it. */
function call(method, ...args) {
  const fn = userPlatformService[method];
  if (typeof fn !== 'function') throw new Error('Saved presets are not available yet.');
  return fn.apply(userPlatformService, args);
}

/** Indicator preset state + actions (same calls the old UserPlatformModal made). */
export function usePresets({ enabled = true, activeIndicators } = {}) {
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await call('getPresets');
      setPresets(data || []);
    } catch {
      // Initial load errors were ignored previously; keep it quiet.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const save = useCallback(
    async (name) => {
      const trimmed = name.trim();
      if (!trimmed) return false;
      try {
        setIsSubmitting(true);
        const created = await call('createPreset', {
          name: trimmed,
          indicators: activeIndicators || DEFAULT_INDICATORS,
          timeframe: '1d',
        });
        setPresets((prev) => [...prev, created]);
        toast.success(`Saved “${trimmed}”`);
        return true;
      } catch (err) {
        toast.error(err.message || 'Failed to save preset.');
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeIndicators]
  );

  const remove = useCallback(async (presetId) => {
    try {
      await call('deletePreset', presetId);
      setPresets((prev) => prev.filter((p) => p.preset_id !== presetId));
      toast.success('Preset deleted');
    } catch (err) {
      toast.error(err.message || 'Failed to delete preset.');
    }
  }, []);

  return { presets, loading, isSubmitting, save, remove, reload: load };
}
