import { useSyncExternalStore } from 'react';
import { liveSocket } from './liveSocket';

/**
 * Per-symbol live tick store. Components that show a live price subscribe here
 * directly, so a tick re-renders only those components instead of the whole app.
 */
const ticks = new Map(); // symbol -> latest tick message
const subscribers = new Map(); // symbol -> Set<() => void>
const socketUnsubs = new Map(); // symbol -> unsubscribe fn

// React batches renders, so a component can miss ticks that arrive within one frame. Every tick gets an
// increasing `seq` and the last few per symbol are kept so a chart can replay the ones it did not see
// (needed for correct high/low and volume deltas of live candles).
const RECENT_TICKS = 100;
const recent = new Map(); // symbol -> tick[] (oldest first)
let seqCounter = 0;

/** Ticks of `symbol` with seq > afterSeq, oldest first. */
export function ticksSince(symbol, afterSeq) {
  const list = recent.get(String(symbol || '').trim().toUpperCase());
  return list ? list.filter((t) => t.seq > afterSeq) : [];
}

function ensureSocket(symbol) {
  if (socketUnsubs.has(symbol)) return;
  const unsub = liveSocket.subscribe(symbol, (msg) => {
    if (msg.type !== 'tick') return;
    msg.seq = ++seqCounter;
    let list = recent.get(symbol);
    if (!list) recent.set(symbol, (list = []));
    list.push(msg);
    if (list.length > RECENT_TICKS) list.splice(0, list.length - RECENT_TICKS);
    ticks.set(symbol, msg);
    subscribers.get(symbol)?.forEach((fn) => fn());
  });
  socketUnsubs.set(symbol, unsub);
}

function releaseSocket(symbol) {
  const set = subscribers.get(symbol);
  if (set && set.size > 0) return;
  socketUnsubs.get(symbol)?.();
  socketUnsubs.delete(symbol);
  subscribers.delete(symbol);
  ticks.delete(symbol);
  recent.delete(symbol);
}

function subscribe(symbol, fn) {
  if (!subscribers.has(symbol)) subscribers.set(symbol, new Set());
  subscribers.get(symbol).add(fn);
  ensureSocket(symbol);
  return () => {
    subscribers.get(symbol)?.delete(fn);
    // Defer so a quick unmount/remount (e.g. tab switch) keeps the socket subscription.
    setTimeout(() => releaseSocket(symbol), 0);
  };
}

const noop = () => () => {};

/** Latest live tick for `symbol`, or null. Pass enabled=false to skip subscribing. */
export function useLiveQuote(symbol, enabled = true) {
  const sym = symbol ? symbol.trim().toUpperCase() : null;
  return useSyncExternalStore(
    sym && enabled ? (fn) => subscribe(sym, fn) : noop,
    () => (sym && enabled ? ticks.get(sym) ?? null : null),
    () => null
  );
}

/** Merge a live tick into a quote/overview object without mutating it. */
export function mergeQuote(overview, tick) {
  if (!overview || !tick) return overview;
  return {
    ...overview,
    currentPrice: tick.price ?? overview.currentPrice,
    priceChange: tick.change ?? overview.priceChange,
    priceChangePct: tick.change_percent ?? overview.priceChangePct,
    volume: tick.volume ?? overview.volume,
    dayHigh: tick.high ? Math.max(overview.dayHigh || 0, tick.high) : overview.dayHigh,
    dayLow: tick.low ? Math.min(overview.dayLow || Infinity, tick.low) : overview.dayLow,
    isLive: true,
    lastTickTime: tick.timestamp,
  };
}

/** Connection state hook ('connected' | 'connecting' | 'disconnected'). */
export function useSocketStatus() {
  return useSyncExternalStore(
    (fn) => liveSocket.addStatusListener(fn),
    () => liveSocket.connectionState,
    () => 'disconnected'
  );
}
