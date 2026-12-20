import { useCallback, useEffect, useRef, useState } from 'react';
import { authService } from '@/services/authService';
import { chatSessionService } from '@/services/chatSessionService';
import { applyEvent, createSSEParser, historyFor, newAssistantMessage, newUserMessage, stopMessage } from './chatEvents';

const LEGACY_KEY = (userId) => `af-chat:v1:${userId}`;
const ACTIVE_KEY = (userId) => `af-chat:active:${userId}`;
const API = `${import.meta.env.VITE_API_BASE_URL || '/api'}/assistant/chat`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const MAX_SAVED = 200;

const settle = (list) => list.map(m => (m.status === 'streaming' ? stopMessage(m) : m));

/** Sidebar title: the first question, on one line. */
export function titleFor(messages) {
  const first = messages.find(m => m.role === 'user')?.parts?.[0]?.text || '';
  const line = first.replace(/\s+/g, ' ').trim();
  return line.length > 80 ? `${line.slice(0, 77)}…` : (line || 'New chat');
}

function storage(fn) { try { return fn(); } catch { return null; } }

/**
 * Streaming chat with saved sessions. Each conversation is saved to the database when a question is sent and
 * again when the answer finishes, so it shows up in the sidebar and can be reopened from any browser.
 */
export function useChatStream(userId) {
  const [sessionId, setSessionId] = useState(uid);
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(null);

  const abort = useRef(null);
  const gen = useRef(0); // bumps when the chat on screen changes, so a stale stream cannot write into the new one
  const sid = useRef(sessionId);
  const live = useRef(messages);
  const writes = useRef(Promise.resolve()); // saves and deletes run in order, so a late save cannot undo a delete

  const commit = useCallback((next) => {
    live.current = typeof next === 'function' ? next(live.current) : next;
    setMessages(live.current);
  }, []);

  const queue = useCallback((op) => {
    const run = writes.current.then(op, op);
    writes.current = run.catch(() => {});
    return run;
  }, []);

  const persist = useCallback((id, list) => {
    if (!list.length) return Promise.resolve();
    const saved = settle(list).slice(-MAX_SAVED);
    const title = titleFor(saved);
    const now = new Date().toISOString();
    setSessions(all => [{ ...(all.find(s => s.id === id) || { created_at: now }), id, title, updated_at: now }, ...all.filter(s => s.id !== id)]);
    return queue(() => chatSessionService.save(id, title, saved))
      .then(() => setError(null))
      .catch(err => setError(`Could not save this chat: ${err.message}`));
  }, [queue]);

  const show = useCallback((id, list) => {
    gen.current += 1;
    sid.current = id;
    setSessionId(id);
    commit(list);
    storage(() => (id && list.length ? localStorage.setItem(ACTIVE_KEY(userId), id) : localStorage.removeItem(ACTIVE_KEY(userId))));
  }, [commit, userId]);

  /** Stops a running answer. keep=true saves what was written so far. */
  const halt = useCallback((keep) => {
    if (!abort.current) return;
    const controller = abort.current;
    abort.current = null;
    gen.current += 1;
    controller.abort();
    setBusy(false);
    const stopped = settle(live.current);
    commit(stopped);
    if (keep) persist(sid.current, stopped);
  }, [commit, persist]);

  const refresh = useCallback(async () => {
    setListLoading(true);
    try { const list = await chatSessionService.list(); setSessions(list); setError(null); return list; } catch (err) {
      setError(`Could not load your chats: ${err.message}`);
      return [];
    } finally { setListLoading(false); }
  }, []);

  const openSession = useCallback(async (id) => {
    if (id === sid.current && live.current.length) return;
    halt(true);
    show(id, []);
    const mine = gen.current;
    setOpening(true);
    try {
      const row = await chatSessionService.get(id);
      if (gen.current === mine) { commit(settle(row.messages || [])); setError(null); }
    } catch (err) {
      if (gen.current === mine) {
        setError(err.message);
        if (err.status === 404) { setSessions(all => all.filter(s => s.id !== id)); show(uid(), []); }
      }
    } finally {
      if (gen.current === mine) setOpening(false);
    }
  }, [commit, halt, show]);

  const newChat = useCallback(() => { halt(true); setOpening(false); show(uid(), []); }, [halt, show]);

  const deleteSession = useCallback(async (id) => {
    if (id === sid.current) { halt(false); setOpening(false); show(uid(), []); }
    setSessions(all => all.filter(s => s.id !== id));
    try { await queue(() => chatSessionService.remove(id)); setError(null); } catch (err) {
      if (err.status !== 404) { setError(`Could not delete that chat: ${err.message}`); refresh(); }
    }
  }, [halt, queue, refresh, show]);

  const clearAll = useCallback(async () => {
    halt(false);
    setOpening(false);
    show(uid(), []);
    setSessions([]);
    storage(() => localStorage.removeItem(LEGACY_KEY(userId)));
    try { await queue(() => chatSessionService.clearAll()); setError(null); } catch (err) {
      setError(`Could not clear your chats: ${err.message}`);
      refresh();
    }
  }, [halt, queue, refresh, show, userId]);

  // First load: move a chat kept in this browser (before chats were saved on the server) into the database,
  // then list the saved chats and reopen the one that was open last time.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const legacy = storage(() => JSON.parse(localStorage.getItem(LEGACY_KEY(userId)) || '[]')) || [];
      let reopen = storage(() => localStorage.getItem(ACTIVE_KEY(userId)));
      if (legacy.length) {
        storage(() => localStorage.removeItem(LEGACY_KEY(userId)));
        const id = uid();
        try { await chatSessionService.save(id, titleFor(legacy), settle(legacy).slice(-MAX_SAVED)); reopen = id; } catch {
          storage(() => localStorage.setItem(LEGACY_KEY(userId), JSON.stringify(legacy)));
        }
      }
      const list = await refresh();
      if (!cancelled && reopen && list.some(s => s.id === reopen)) openSession(reopen);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const patchLast = useCallback((mine, fn) => {
    if (gen.current !== mine) return;
    commit(list => list.map((m, i) => (i === list.length - 1 ? fn(m) : m)));
  }, [commit]);

  const send = useCallback(async (text, { replace = false } = {}) => {
    const message = text.trim();
    if (!message || abort.current) return;
    // replace: redo the last question, dropping the earlier attempt
    const kept = replace ? live.current.slice(0, live.current.map(m => m.role).lastIndexOf('user')) : live.current;
    const history = historyFor(kept);
    const id = sid.current;
    const started = [...kept, newUserMessage(uid(), message), newAssistantMessage(uid())];
    commit(started);
    storage(() => localStorage.setItem(ACTIVE_KEY(userId), id));
    persist(id, started);
    const controller = new AbortController();
    abort.current = controller;
    const mine = gen.current;
    setBusy(true);
    try {
      const token = authService.getToken();
      const response = await fetch(API, {
        method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message, history }),
      });
      if (response.status === 401) {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
        throw new Error('Please sign in again.');
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.detail === 'string' ? data.detail : `The assistant is unavailable (HTTP ${response.status}).`);
      }
      const parser = createSSEParser(event => patchLast(mine, m => applyEvent(m, event)));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.push(decoder.decode(value, { stream: true }));
      }
      patchLast(mine, m => (m.status === 'streaming' ? applyEvent(m, { type: 'error', message: 'The connection ended before the answer finished.' }) : m));
    } catch (err) {
      if (err.name === 'AbortError') patchLast(mine, m => stopMessage(m));
      else patchLast(mine, m => applyEvent(m, { type: 'error', message: err.message || 'Something went wrong.' }));
    } finally {
      if (gen.current === mine) {
        abort.current = null;
        setBusy(false);
        persist(id, live.current);
      }
    }
  }, [commit, patchLast, persist, userId]);

  const stop = useCallback(() => abort.current?.abort(), []);
  const retry = useCallback(() => {
    const lastUser = [...live.current].reverse().find(m => m.role === 'user');
    if (lastUser) send(lastUser.parts[0]?.text || '', { replace: true });
  }, [send]);

  // Leaving the page keeps the partial answer.
  useEffect(() => () => halt(true), [halt]);

  return {
    messages, busy, send, stop, retry, reset: newChat,
    sessionId, sessions, listLoading, opening, error, dismissError: () => setError(null),
    newChat, openSession, deleteSession, clearAll,
  };
}
