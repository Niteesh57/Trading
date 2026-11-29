import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getAssistantHistory, sendAssistantTurn, finishAssistantTurn, saveAssistantVoice } from '@/services/api';
import { executeAction, loadCatalog, snapshot } from './workspace';
import { currentSurface, useAssistantSurfaces } from './surfaces';
import { inspectWorkspace } from './inspection';
import { pageLocation } from './page';

function locationKey(ws, includeFilters = true) {
  const filters = includeFilters ? ws.controls.filter(c => c.id.startsWith(ws.view + '.') && !c.id.includes('.controls'))
    .map(c => [c.id, c.value]).sort(([a], [b]) => a.localeCompare(b)) : [];
  return JSON.stringify([ws.view, ws.tab, ws.symbol, ws.chart_symbol, ws.period, ws.interval, ws.active_strategy, filters]);
}

async function waitFor(test, signal, timeout = 5000) {
  const until = Date.now() + timeout;
  do {
    await new Promise(resolve => setTimeout(resolve, 50));
    signal.throwIfAborted();
    if (test()) return true;
  } while (Date.now() < until);
  return false;
}

function requestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // getRandomValues also works on a LAN HTTP origin where randomUUID is unavailable.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export function useConversation(app) {
  const registry = useAssistantSurfaces();
  const latest = useRef(app);
  useLayoutEffect(() => { latest.current = app; }, [app]);
  const [turns, setTurns] = useState([]);
  const [older, setOlder] = useState(null);
  const [configured, setConfigured] = useState(null);
  const [backendVoice, setBackendVoice] = useState({});
  const voiceRevision = useRef(0);
  const structuredReadings = useRef(false);
  const guidedReadings = useRef(false);
  const chartKnowledge = useRef(false);
  const stockReports = useRef(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [retryStage, setRetryStage] = useState('');
  const active = useRef(null);
  const retry = useRef(null);

  useEffect(() => () => active.current?.abort(), []);

  const load = useCallback(async (before = null) => {
    if (active.current || retry.current) return;
    const controller = new AbortController();
    active.current = controller;
    const revision = voiceRevision.current;
    setStatus('Loading conversation');
    setError('');
    try {
      const data = await getAssistantHistory(controller.signal, before);
      controller.signal.throwIfAborted();
      setConfigured(data.configured);
      structuredReadings.current = data.structured_readings === true;
      guidedReadings.current = data.guided_readings === true;
      chartKnowledge.current = data.chart_knowledge === true;
      stockReports.current = data.stock_reports === true;
      if (!before && revision === voiceRevision.current) setBackendVoice(data.voice || {});
      setTurns(current => before ? [...data.turns, ...current] : data.turns);
      setOlder(data.older);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) { active.current = null; setStatus(''); }
    }
  }, []);

  const saveVoice = useCallback(async (choice, signal) => {
    const preference = await saveAssistantVoice(choice, signal);
    signal.throwIfAborted();
    voiceRevision.current += 1;
    setBackendVoice(old => ({ ...old, preference }));
    return preference;
  }, []);

  const show = useCallback(turn => {
    setTurns(old => [...old.filter(t => t.request_id !== turn.request_id), turn]);
  }, []);

  const perform = useCallback(async job => {
    if (active.current) throw new Error('A request is already running.');
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    retry.current = null;
    setRetryStage('');
    setError('');
    try {
      if (!job.results) {
        setStatus('Checking the workspace');
        if (!job.context) {
          job.catalog = await loadCatalog(signal);
          if (latest.current.loading) await waitFor(() => !latest.current.loading, signal, 1200);
          job.context = snapshot(latest.current, registry, job.catalog);
        }
        setStatus('Reviewing your request');
        const context = { ...job.context, page: { ...job.context.page } };
        if (guidedReadings.current) {
          context.guided = true;
          context.stock_list = Boolean(currentSurface(registry, context.view).stocks);
        }
        if (!structuredReadings.current) delete context.page.quote;
        if (chartKnowledge.current) context.chart_knowledge = true;
        if (stockReports.current) context.stock_reports = true;
        const response = await sendAssistantTurn({ request_id: job.id, message: job.message, workspace: context }, signal);
        signal.throwIfAborted();
        show(response.turn);
        if (!response.dispatch) return response.turn;
        const results = [];
        let expected = locationKey(job.context);
        let includeFilters = true;
        let previousChangeFailed = false;
        const workspace = () => snapshot(latest.current, registry, job.catalog);
        for (const action of response.turn.actions) {
          signal.throwIfAborted();
          if (previousChangeFailed) {
            results.push({ ok: false, text: 'Skipped this step because the preceding workspace change did not complete.' });
            continue;
          }
          const changesPage = ['chart', 'navigate', 'set_control', 'show_section'].includes(action.kind) || action.topic === 'events' || ['apply', 'remove'].includes(action.mode);
          setStatus(action.kind === 'chart_knowledge' ? 'Reading the chart rules' : action.kind === 'strategy' ? 'Checking the strategy' : action.kind === 'read_workspace' ? 'Reading the page' : 'Updating the workspace');
          try {
            const context = workspace();
            if (expected !== locationKey(context, includeFilters)) throw new Error('The workspace changed while I was working. Please repeat the request in the current view.');
            if (action.kind === 'read_workspace') {
              const ready = await waitFor(() => !latest.current.loading && (['ticker', 'account', 'change-password'].includes(context.view) ||
                currentSurface(registry, context.view).readings.length > 0), signal);
              if (!ready) throw new Error('The ' + context.view + ' page is still loading its data.');
              if (latest.current.view !== context.view || latest.current.symbol !== context.chart_symbol) throw new Error('The page changed before I could read it.');
            }
            const outcome = ['inspect', 'chart_knowledge'].includes(action.kind)
              ? await inspectWorkspace(action, () => latest.current, registry, signal, waitFor)
              : await executeAction(action, latest.current, context, job.catalog, registry, signal);
            if (action.kind === 'navigate') {
              const arrived = await waitFor(() => latest.current.view === action.view &&
                (!action.symbol || latest.current.symbol === action.symbol) &&
                (!action.tab || !['ticker', 'indices'].includes(action.view) || latest.current.tab === action.tab), signal);
              if (!arrived) throw new Error('The dashboard did not reach the requested page.');
            }
            const result = typeof outcome === 'string' ? { text: outcome } : outcome;
            if (guidedReadings.current && ['navigate', 'show_section'].includes(action.kind)) result.page = pageLocation(latest.current);
            if (!structuredReadings.current) delete result.page;
            if (changesPage) {
              await new Promise(resolve => setTimeout(resolve, 0));
              // Lazy components can publish their default filters after navigation has committed.
              includeFilters = false;
              expected = locationKey(workspace(), false);
            }
            results.push({ ...result, ok: true, text: result.text.slice(0, action.kind === 'read_workspace' ? 6000 : 1800) });
          } catch (err) {
            signal.throwIfAborted();
            previousChangeFailed = changesPage;
            results.push({ ok: false, text: String(err.message || 'The workspace action failed.').slice(0, 1800) });
          }
        }
        job.results = results;
      }
      setStatus('Saving results');
      const turn = await finishAssistantTurn(job.id, job.results, signal);
      signal.throwIfAborted();
      show(turn);
      return turn;
    } catch (err) {
      if (!signal.aborted) {
        retry.current = job;
        setRetryStage(job.results ? 'results' : 'request');
        setError(job.results ? 'The workspace responded, but saving the result failed. Retry to save it.' : err.message);
      }
      throw err;
    } finally {
      if (!signal.aborted) { active.current = null; setStatus(''); }
    }
  }, [registry, show]);

  const submit = useCallback(message => {
    if (!message.trim() || active.current) return Promise.reject(new Error('Enter a message when the assistant is ready.'));
    if (retry.current?.results) return Promise.reject(new Error('Retry saving the previous result first.'));
    if (retry.current?.message === message.trim()) return perform(retry.current);
    const job = { id: requestId(), message: message.trim() };
    show({ request_id: job.id, message: job.message, draft: true });
    return perform(job);
  }, [perform, show]);

  return { turns, configured, backendVoice, saveVoice, status, error, load, submit, older,
    retry: retryStage ? () => perform(retry.current) : null, savingResult: retryStage === 'results' };
}
