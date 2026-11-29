import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { defaultParams } from '@/lib/indicators';
import { getStrategy } from '@/lib/strategies';
import { parseChartUrl } from '@/lib/chartUrl';
import {
  CHART_STORAGE_KEY,
  chartReducer,
  createInstance,
  instancesToActiveMap,
  loadChartState,
  makeUid,
  presetToInstances,
  resolveLibraryId,
  serializeChartState,
  strategyIndicatorSpecs,
  resolveStrategy,
} from '@/lib/chartState';

/** Number of distinct indicators in an `{ id: true }` map (sidebar badge, saved presets). */
export function getActiveCount(activeIndicators = {}) {
  if (!activeIndicators || typeof activeIndicators !== 'object') return 0;
  return Object.values(activeIndicators).filter(Boolean).length;
}

function readStorage() {
  let state;
  try {
    state = loadChartState(localStorage);
  } catch {
    state = loadChartState({ getItem: () => null, setItem: () => {}, removeItem: () => {} });
  }
  return applyChartUrl(state);
}

/** A shared /chart/SYMBOL?adj=0&strat=...&ind=ema:9,rsi:14 link overrides the saved settings it mentions. */
function applyChartUrl(state) {
  let route = null;
  try {
    route = parseChartUrl(window.location.pathname, window.location.search);
  } catch {
    return state;
  }
  if (!route) return state;
  let next = state;
  if (route.adjusted !== null) next = { ...next, adjusted: route.adjusted };
  if (route.indicators) {
    next = chartReducer(next, { type: 'replaceInstances', instances: route.indicators.map((i) => createInstance(i.id, i.params)) });
  }
  if (route.strategyId) {
    const def = getStrategy(route.strategyId);
    if (def) {
      const indicators = strategyIndicatorSpecs(def).map((spec) => ({ ...spec, uid: makeUid() }));
      next = chartReducer(next, { type: 'setStrategy', strategy: { strategyId: def.id }, indicators });
    }
  }
  return next;
}

/**
 * Chart settings shared by the inline chart, the full-screen chart and the indicator modal:
 * indicator instances ({uid,id,params,visible,fromStrategy?}), the applied strategy, adjusted/raw prices,
 * volume and candle style. Persisted in localStorage `quantpulse_chart_v2`.
 *
 * The old API (activeIndicators map, toggleIndicator, resetIndicators, applyPreset) is kept for the
 * account modal, the Strategies page and the sidebar.
 */
export function useIndicatorSettings() {
  const [state, dispatch] = useReducer(chartReducer, null, readStorage);
  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CHART_STORAGE_KEY, JSON.stringify(serializeChartState(state)));
    } catch {
      // storage unavailable or full
    }
  }, [state]);

  const actions = useMemo(
    () => ({
      addIndicator(id, params, opts = {}) {
        const uid = makeUid();
        dispatch({ type: 'add', id, params: params || (resolveLibraryId(id) === id ? defaultParams(id) : {}), uid, fromStrategy: opts.fromStrategy });
        return uid;
      },
      removeIndicator: (uid) => dispatch({ type: 'remove', uid }),
      updateIndicatorParams: (uid, params) => dispatch({ type: 'updateParams', uid, params }),
      toggleIndicatorVisible: (uid) => dispatch({ type: 'toggleVisible', uid }),
      /** `strategy` = { strategyId } | { strategyDef }. Replaces the previous strategy and its indicators. */
      applyStrategy(strategy) {
        const def = resolveStrategy(strategy);
        const indicators = strategyIndicatorSpecs(def).map((spec) => ({ ...spec, uid: makeUid() }));
        dispatch({ type: 'setStrategy', strategy, indicators });
      },
      removeStrategy: () => dispatch({ type: 'removeStrategy' }),
      resetAll: () => dispatch({ type: 'resetAll' }),
      setAdjusted: (adjusted) => dispatch({ type: 'set', adjusted: Boolean(adjusted) }),
      setShowVolume: (showVolume) => dispatch({ type: 'set', showVolume: Boolean(showVolume) }),
      setCandleStyle: (candleStyle) => dispatch({ type: 'set', candleStyle }),
      replaceInstances: (instances) => dispatch({ type: 'replaceInstances', instances }),
    }),
    []
  );

  const chart = useMemo(
    () => ({
      instances: state.instances,
      strategy: state.strategy,
      adjusted: state.adjusted,
      showVolume: state.showVolume,
      candleStyle: state.candleStyle,
      actions,
    }),
    [state, actions]
  );

  /* ── compatibility with the old { Indicator_Id: true } API ───────── */
  const activeIndicators = useMemo(() => instancesToActiveMap(state.instances), [state.instances]);

  const toggleIndicator = useCallback(
    (key) => {
      const libId = resolveLibraryId(key) || key;
      if (key === 'Volume' || key === 'volume') {
        dispatch({ type: 'set', showVolume: !state.showVolume });
        return;
      }
      if (state.instances.some((i) => i.id === libId)) dispatch({ type: 'removeById', id: libId });
      else actions.addIndicator(libId);
    },
    [state.instances, state.showVolume, actions]
  );

  const applyPreset = useCallback((preset) => {
    const { instances, showVolume } = presetToInstances(preset);
    dispatch({ type: 'replaceInstances', instances });
    if (showVolume) dispatch({ type: 'set', showVolume: true });
  }, []);

  return {
    chart,
    activeIndicators,
    isIndicatorModalOpen,
    setIsIndicatorModalOpen,
    toggleIndicator,
    resetIndicators: actions.resetAll,
    applyPreset,
  };
}
