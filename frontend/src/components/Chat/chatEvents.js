// Pure helpers for the streaming chat: parse the server-sent events and fold each event into the assistant message.

/** Returns { push(text) } that calls onEvent(object) for every complete `data:` event in the stream. */
export function createSSEParser(onEvent) {
  let buffer = '';
  return {
    push(chunk) {
      buffer += chunk.replace(/\r\n/g, '\n');
      let end;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
        if (!data) continue;
        try { onEvent(JSON.parse(data)); } catch { /* ignore a malformed event */ }
      }
    },
  };
}

export const newAssistantMessage = (id) => ({ id, role: 'assistant', parts: [], status: 'streaming', error: null });
export const newUserMessage = (id, text) => ({ id, role: 'user', parts: [{ type: 'text', text }], status: 'done', error: null });

const seconds = (from, now) => Math.max(1, Math.round((now - from) / 1000));

function closeReasoning(parts, now) {
  const last = parts[parts.length - 1];
  if (last && last.type === 'reasoning' && !last.done) {
    return [...parts.slice(0, -1), { ...last, done: true, seconds: seconds(last.startedAt, now) }];
  }
  return parts;
}

const updateTool = (parts, id, change) => parts.map(p => (p.type === 'tool' && p.id === id ? { ...p, ...change } : p));

/** Folds one server event into the assistant message and returns the new message. */
export function applyEvent(message, event, now = Date.now()) {
  let parts = message.parts;
  switch (event.type) {
    case 'reasoning-delta': {
      const last = parts[parts.length - 1];
      if (last && last.type === 'reasoning' && !last.done) {
        parts = [...parts.slice(0, -1), { ...last, text: last.text + event.text }];
      } else {
        parts = [...parts, { type: 'reasoning', text: event.text, startedAt: now, done: false }];
      }
      return { ...message, parts };
    }
    case 'text-delta': {
      parts = closeReasoning(parts, now);
      const last = parts[parts.length - 1];
      parts = last && last.type === 'text'
        ? [...parts.slice(0, -1), { ...last, text: last.text + event.text }]
        : [...parts, { type: 'text', text: event.text }];
      return { ...message, parts };
    }
    case 'tool-call':
      return { ...message, parts: [...closeReasoning(parts, now), { type: 'tool', id: event.id, name: event.name, input: event.input, state: 'running', startedAt: now }] };
    case 'tool-result': {
      const tool = parts.find(p => p.type === 'tool' && p.id === event.id);
      return { ...message, parts: updateTool(parts, event.id, { state: 'done', output: event.output, progress: undefined, seconds: tool ? seconds(tool.startedAt, now) : 1 }) };
    }
    case 'tool-progress':
      return { ...message, parts: updateTool(parts, event.id, { progress: { done: event.done, total: event.total, message: event.message || '' } }) };
    case 'tool-error':
      return { ...message, parts: updateTool(parts, event.id, { state: 'error', error: event.error, progress: undefined }) };
    case 'done':
      return { ...message, parts: closeReasoning(parts, now), status: 'done' };
    case 'error':
      return { ...message, parts: settle(closeReasoning(parts, now)), status: 'error', error: event.message };
    default:
      return message; // "step", "heartbeat" and unknown events change nothing
  }
}

function settle(parts) {
  return parts.map(p => (p.type === 'tool' && p.state === 'running' ? { ...p, state: 'error', error: 'Stopped before finishing.' } : p));
}

/** The user pressed Stop, or the connection ended without a done event. */
export function stopMessage(message, now = Date.now()) {
  if (message.status !== 'streaming') return message;
  return { ...message, parts: settle(closeReasoning(message.parts, now)), status: 'stopped' };
}

/** Plain text of a message, used when sending the earlier conversation back to the server. */
export const messageText = (message) => message.parts.filter(p => p.type === 'text').map(p => p.text).join('');

/** The last `limit` finished turns as {role, content}, skipping empty ones. */
export function historyFor(messages, limit = 20) {
  return messages.filter(m => m.status !== 'streaming')
    .map(m => ({ role: m.role, content: messageText(m).slice(0, 6000) }))
    .filter(m => m.content.trim()).slice(-limit);
}
