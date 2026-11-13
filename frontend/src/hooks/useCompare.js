import { useCallback, useEffect, useMemo, useState } from 'react';
import { getRelativeStrength } from '@/services/api';
import { defaultBenchmarkFor } from '@/components/chart/benchmarks';

const EMPTY_PEERS = Object.freeze([]);

/**
 * Loads normalised % returns for the chart symbol, benchmark and peers.
 * Idle (no request) unless `enabled` and there is something to compare. Stale results from a previous
 * symbol / range / peer set are never returned: `data` only belongs to the current request key.
 */
export function useCompare({ symbol, peers, benchmark, active: wanted, period, interval, adjusted, enabled = true }) {
  const peersKey = peers.join(',');
  const active = enabled && Boolean(symbol) && wanted;
  const key = active ? `${symbol}|${benchmark}|${peersKey}|${period}|${interval}|${adjusted}` : null;
  const [state, setState] = useState({ key: null, data: null, loading: false, error: null });

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    getRelativeStrength(symbol, { benchmark, peers: peersKey ? peersKey.split(',') : [], period, interval, adjusted }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({ key, data, loading: false, error: data?.error || null });
      })
      .catch((e) => {
        if (controller.signal.aborted || e?.name === 'AbortError') return;
        setState({ key, data: null, loading: false, error: e?.message || 'Could not load comparison' });
      });
    return () => controller.abort();
  }, [key, symbol, benchmark, peersKey, period, interval, adjusted]);

  if (!key) return { data: null, loading: false, error: null };
  if (state.key !== key) return { data: null, loading: true, error: null };
  return { data: state.data, loading: state.loading, error: state.error };
}

/**
 * Compare-mode state + data for one chart (inline card or full-screen page). Per symbol: switching symbol starts clean.
 * Returns `compare` for <ChartCanvas compare=...> and `controlProps` for <CompareControl {...controlProps} />.
 */
export function useChartCompare({ symbol, period, interval, adjusted = true, enabled = true }) {
  const fresh = useMemo(
    () => ({ symbol, peers: EMPTY_PEERS, benchmark: defaultBenchmarkFor(symbol), showBenchmark: false, showRelativeStrength: false }),
    [symbol]
  );
  const [stored, setStored] = useState(null);
  const cmp = stored && stored.symbol === symbol ? stored : fresh;
  const update = useCallback((patch) => setStored((prev) => ({ ...(prev && prev.symbol === symbol ? prev : fresh), ...patch })), [symbol, fresh]);

  const request = useCompare({
    symbol,
    peers: cmp.peers,
    benchmark: cmp.benchmark,
    active: cmp.peers.length > 0 || cmp.showBenchmark || cmp.showRelativeStrength,
    period,
    interval,
    adjusted,
    enabled,
  });

  const compare = useMemo(
    () =>
      request.data && enabled
        ? {
            data: request.data,
            symbol: request.data.symbol || symbol,
            benchmark: cmp.benchmark,
            peers: cmp.peers,
            showBenchmark: cmp.showBenchmark,
            showRelativeStrength: cmp.showRelativeStrength,
          }
        : null,
    [request.data, enabled, symbol, cmp.benchmark, cmp.peers, cmp.showBenchmark, cmp.showRelativeStrength]
  );

  const controlProps = {
    symbol,
    peers: cmp.peers,
    benchmark: cmp.benchmark,
    showBenchmark: cmp.showBenchmark,
    showRelativeStrength: cmp.showRelativeStrength,
    loading: request.loading,
    error: request.error,
    onAddPeer: (p) => update({ peers: [...cmp.peers, p] }),
    onRemovePeer: (p) => update({ peers: cmp.peers.filter((x) => x !== p) }),
    onBenchmarkChange: (b) => update({ benchmark: b, showBenchmark: true }),
    onToggleBenchmark: (on) => update({ showBenchmark: on }),
    onToggleRelativeStrength: (on) => update({ showRelativeStrength: on }),
    onClear: () => update({ peers: EMPTY_PEERS, showBenchmark: false, showRelativeStrength: false }),
  };

  return { compare, controlProps, enabled };
}
