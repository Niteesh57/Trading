import { useCallback, useEffect, useRef, useState } from 'react';
import { authService } from '@/services/authService';
import { applyEvent, createSSEParser, historyFor, newAssistantMessage, newUserMessage, stopMessage } from './chatEvents';

const KEY = (userId) => `af-chat:v1:${userId}`;
const API = `${import.meta.env.VITE_API_BASE_URL || '/api'}/assistant/chat`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function load(userId) {
  try { return JSON.parse(localStorage.getItem(KEY(userId)) || '[]').map(m => (m.status === 'streaming' ? stopMessage(m) : m)); } catch { return []; }
}

/** Streaming chat state: messages, send, stop, reset. Messages are kept in this browser until server-side history ships. */
export function useChatStream(userId) {
  const [messages, setMessages] = useState(() => load(userId));
  const [busy, setBusy] = useState(false);
  const abort = useRef(null);
  const live = useRef(messages);
  useEffect(() => { live.current = messages; }, [messages]);
  useEffect(() => {
    if (!busy) { try { localStorage.setItem(KEY(userId), JSON.stringify(messages.slice(-60))); } catch { /* storage full */ } }
  }, [messages, busy, userId]);

  const patchLast = useCallback((fn) => setMessages(list => list.map((m, i) => (i === list.length - 1 ? fn(m) : m))), []);

  const send = useCallback(async (text, { replace = false } = {}) => {
    const message = text.trim();
    if (!message || abort.current) return;
    // replace: redo the last question, dropping the earlier attempt
    const kept = replace ? live.current.slice(0, live.current.map(m => m.role).lastIndexOf('user')) : live.current;
    const history = historyFor(kept);
    setMessages([...kept, newUserMessage(uid(), message), newAssistantMessage(uid())]);
    const controller = new AbortController();
    abort.current = controller;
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
      const parser = createSSEParser(event => patchLast(m => applyEvent(m, event)));
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.push(decoder.decode(value, { stream: true }));
      }
      patchLast(m => (m.status === 'streaming' ? applyEvent(m, { type: 'error', message: 'The connection ended before the answer finished.' }) : m));
    } catch (err) {
      if (err.name === 'AbortError') patchLast(m => stopMessage(m));
      else patchLast(m => applyEvent(m, { type: 'error', message: err.message || 'Something went wrong.' }));
    } finally {
      abort.current = null;
      setBusy(false);
    }
  }, [patchLast]);

  const stop = useCallback(() => abort.current?.abort(), []);
  const retry = useCallback(() => {
    const lastUser = [...live.current].reverse().find(m => m.role === 'user');
    if (lastUser) send(lastUser.parts[0]?.text || '', { replace: true });
  }, [send]);
  const reset = useCallback(() => { abort.current?.abort(); setMessages([]); try { localStorage.removeItem(KEY(userId)); } catch { /* ignore */ } }, [userId]);
  return { messages, busy, send, stop, reset, retry };
}
