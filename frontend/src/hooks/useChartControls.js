import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/components/ui/sonner';
import { getIndicatorDef } from '@/lib/indicators';
import { strategySupports } from '@/lib/strategies';
import { describeCombo, planAddition, resolveStrategy, restrictionItems } from '@/lib/chartState';
import { isComboAllowed, nearestValidCombo, disabledReason } from '@/lib/timeframes';
import { liveSocket } from '@/services/liveSocket';

/**
 * True while the live feed is connected AND the market is open: the only time seconds candles can be built.
 * `isMarketOpen` (optional) overrides the socket's own market status.
 */
export function useLiveStreamStatus(isMarketOpen) {
  const isLive = (state) => {
    const open = isMarketOpen !== undefined ? Boolean(isMarketOpen) : liveSocket.isMarketOpen();
    return state === 'connected' && open;
  };
  const [live, setLive] = useState(() => isLive(liveSocket.connectionState));
  useEffect(() => {
    const check = (state) => {
      const open = isMarketOpen !== undefined ? Boolean(isMarketOpen) : liveSocket.isMarketOpen();
      setLive(state === 'connected' && open);
    };
    return liveSocket.addStatusListener(check);
  }, [isMarketOpen]);
  return live;
}
/**
 * When something applied (persisted state, a shared link, a strategy) conflicts with the selected range/interval,
 * move to the nearest valid combination and say so. If restrictions conflict with each other, tell the user once.
 */
export function useTimeframeGuard({ restrictions, period, interval, onChange, enabled = true }) {
  const warnedRef = useRef('');
  useEffect(() => {
    if (!enabled || !restrictions || !onChange) {
      warnedRef.current = '';
      return;
    }
    if (isComboAllowed(restrictions, period, interval)) {
      warnedRef.current = '';
      return;
    }
    const next = nearestValidCombo(restrictions, { period, interval });
    if (next) {
      onChange(next.period, next.interval);
      toast.info(`Switched to ${describeCombo(next)}`, { description: disabledReason(restrictions) });
    } else if (warnedRef.current !== disabledReason(restrictions)) {
      warnedRef.current = disabledReason(restrictions);
      toast.warning('Applied indicators cannot share a timeframe', { description: disabledReason(restrictions) });
    }
  }, [restrictions, period, interval, onChange, enabled]);
}

/**
 * Commands that add indicators / strategies while honouring timeframe restrictions.
 *  - addIndicator: refuses with a toast when the restrictions conflict; otherwise switches timeframe if needed.
 *  - applyStrategy: switches to the nearest valid range/interval and toasts what changed; refuses if impossible.
 */
export function useChartCommands({ chart, period, interval, onChangeTimeframe }) {
  const { instances, strategy, actions } = chart;

  const addIndicator = useCallback(
    (id, params) => {
      const def = getIndicatorDef(id);
      if (def?.supports) {
        const plan = planAddition(
          restrictionItems(instances, strategy),
          [{ id: `new:${id}`, name: def.shortName || def.name, supports: def.supports }],
          { period, interval }
        );
        if (!plan.ok) {
          toast.error(`Can't add ${def.name}`, { description: plan.reason });
          return null;
        }
        if (plan.changed) {
          onChangeTimeframe?.(plan.combo.period, plan.combo.interval);
          toast.info(`Switched to ${describeCombo(plan.combo)}`, { description: def.supports.note });
        }
      }
      return actions.addIndicator(id, params);
    },
    [instances, strategy, actions, period, interval, onChangeTimeframe]
  );

  const applyStrategy = useCallback(
    (ref) => {
      const def = resolveStrategy(ref);
      if (!def) {
        toast.error('Strategy not found');
        return false;
      }
      // The new strategy replaces the old one, so only manually added indicators keep restricting.
      const manual = instances.filter((i) => !i.fromStrategy);
      const plan = planAddition(
        restrictionItems(manual, null),
        [{ id: def.id, name: def.name, supports: strategySupports(def) }],
        { period, interval }
      );
      if (!plan.ok) {
        toast.error(`Can't apply ${def.name}`, { description: plan.reason });
        return false;
      }
      if (plan.changed) {
        onChangeTimeframe?.(plan.combo.period, plan.combo.interval);
        toast.info(`Switched to ${describeCombo(plan.combo)}`, { description: `${def.name} needs it: ${disabledReason(plan.combined)}` });
      }
      actions.applyStrategy(ref);
      return true;
    },
    [instances, actions, period, interval, onChangeTimeframe]
  );

  const removeStrategy = useCallback(() => {
    actions.removeStrategy();
    toast.success('Strategy removed', { description: 'Its signals and the indicators it added are gone.' });
  }, [actions]);

  const resetAll = useCallback(() => {
    actions.resetAll();
    toast.success('Chart reset', { description: 'All indicators and the strategy were removed.' });
  }, [actions]);

  return { addIndicator, applyStrategy, removeStrategy, resetAll };
}
