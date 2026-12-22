/** A question another page asks the chat to run when it opens (for example "Ask AI about my levels" on the chart). */
const KEY = 'af_chat_pending_prompt';

export function queueChatPrompt(text) {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // storage blocked: the chat simply opens
  }
}

export function takeChatPrompt() {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
