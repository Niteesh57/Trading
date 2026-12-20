import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { drawingService } from '@/services/drawingService';

const SAVE_DELAY = 500;
const UNDO_LIMIT = 50;

/**
 * The signed-in user's drawings for one symbol: painted from the local copy at once, then loaded from the database;
 * every change is saved (debounced) so drawings survive navigation, reloads and other devices.
 * Returns { drawings, setDrawings(next | fn), undo, canUndo, status: 'loading' | 'saved' | 'saving' | 'error' }.
 */
export function useChartDrawings(symbol) {
  const [drawings, setState] = useState(() => (symbol ? drawingService.cached(symbol) : []));
  const [status, setStatus] = useState('loading');
  const [undoDepth, setUndoDepth] = useState(0);
  const instance = useId();
  const origin = useRef(`chart-${instance}`);
  const latest = useRef(drawings);
  const pending = useRef(null); // { symbol, timer }
  const undoStack = useRef([]);

  const flush = useCallback(() => {
    const job = pending.current;
    if (!job) return;
    clearTimeout(job.timer);
    pending.current = null;
    setStatus('saving');
    drawingService.save(job.symbol, job.drawings, origin.current)
      .then(() => setStatus((s) => (pending.current ? s : 'saved')))
      .catch(() => setStatus('error'));
  }, []);

  // Load on symbol change; save anything pending for the previous symbol first.
  useEffect(() => {
    if (!symbol) return undefined;
    let cancelled = false;
    const cached = drawingService.cached(symbol);
    latest.current = cached;
    setState(cached);
    undoStack.current = [];
    setUndoDepth(0);
    setStatus('loading');
    drawingService.load(symbol)
      .then((list) => {
        if (cancelled || pending.current) return;
        latest.current = list;
        setState(list);
        setStatus('saved');
      })
      .catch(() => !cancelled && setStatus('error'));
    return () => {
      cancelled = true;
      flush();
    };
  }, [symbol, flush]);

  // Drawings added elsewhere (the chat's "Add to my chart") show up without a reload.
  useEffect(() => {
    const onChanged = (e) => {
      const { symbol: changed, origin: from } = e.detail || {};
      if (!symbol || changed !== symbol || from === origin.current || pending.current) return;
      drawingService.load(symbol).then((list) => {
        if (pending.current) return;
        latest.current = list;
        setState(list);
      }).catch(() => {});
    };
    window.addEventListener('drawings:changed', onChanged);
    return () => window.removeEventListener('drawings:changed', onChanged);
  }, [symbol]);

  useEffect(() => () => flush(), [flush]);
  useEffect(() => {
    const onLeave = () => flush();
    window.addEventListener('pagehide', onLeave);
    return () => window.removeEventListener('pagehide', onLeave);
  }, [flush]);

  const commit = useCallback((next, { recordUndo = true } = {}) => {
    if (!symbol) return;
    const prev = latest.current;
    const value = typeof next === 'function' ? next(prev) : next;
    if (value === prev) return;
    if (recordUndo) {
      undoStack.current = [...undoStack.current, prev].slice(-UNDO_LIMIT);
      setUndoDepth(undoStack.current.length);
    }
    latest.current = value;
    setState(value);
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { symbol, drawings: value, timer: setTimeout(flush, SAVE_DELAY) };
    setStatus('saving');
  }, [symbol, flush]);

  const undo = useCallback(() => {
    const prev = undoStack.current.at(-1);
    if (!prev) return;
    undoStack.current = undoStack.current.slice(0, -1);
    setUndoDepth(undoStack.current.length);
    commit(prev, { recordUndo: false });
  }, [commit]);

  return { drawings, setDrawings: commit, undo, canUndo: undoDepth > 0, status };
}
