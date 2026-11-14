import { cn } from '@/lib/utils';

/** Simplified marks for the connector cards. Decorative, so they are hidden from assistive tech. */

function Claude() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className="text-warn" aria-hidden="true">
      <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
    </svg>
  );
}

function ChatGPT() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="text-gain" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="19" rx="3" />
      <rect x="9" y="2.5" width="6" height="19" rx="3" transform="rotate(60 12 12)" />
      <rect x="9" y="2.5" width="6" height="19" rx="3" transform="rotate(120 12 12)" />
    </svg>
  );
}

function WhatsApp() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="text-gain" aria-hidden="true">
      <path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8c-1-.4-1.9-1.3-2.3-2.3l.8-1-1-2z" fill="currentColor" />
    </svg>
  );
}

const ICONS = { claude: Claude, chatgpt: ChatGPT, whatsapp: WhatsApp };

export function ConnectorIcon({ name, className }) {
  const Icon = ICONS[name];
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl border bg-card p-2', className)}>
      {Icon ? <Icon /> : null}
    </span>
  );
}
