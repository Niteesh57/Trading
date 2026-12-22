/** Opens the Super Assistant panel over the current page (Super Tools in the sidebar, or anywhere else). */
export const OPEN_ASSISTANT_EVENT = 'assistant:open';

export function openSuperAssistant() {
  window.dispatchEvent(new CustomEvent(OPEN_ASSISTANT_EVENT));
}
