import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowUp, Check, ChevronsUp, CircleAlert, Copy, FlaskConical, ListChecks, Mic, MicOff, PenLine, RotateCcw,
  History, Layers, LayoutGrid, Sparkles, Square, Star, TrendingUp, Volume2, VolumeX, Wallet, X,
} from 'lucide-react';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupText, InputGroupTextarea } from '@/components/ui/input-group';
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Message, MessageAvatar, MessageContent, MessageFooter } from '@/components/ui/message';
import {
  MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Trace } from '@/components/ui/trace';
import { useVoice } from '@/components/Assistant/useVoice';
import { cn } from '@/lib/utils';
import { messageText } from './chatEvents';
import { clock, followUps, STARTERS, symbolsIn } from './format';
import { ChatSidebar, ChatSidebarRail } from './ChatSidebar';
import { phaseOf, StatusWords } from './StatusWords';
import { ReasoningStep, ResultCard, RichText, Suggestions, ToolStep } from './ChatParts';
import { takeChatPrompt } from './pendingPrompt';
import { useElapsed } from './useElapsed';
import { useChatStream } from './useChatStream';

const STARTER_ICONS = {
  picks: Sparkles, returns: TrendingUp, gaps: ChevronsUp, rsi: Activity, backtest: FlaskConical, snapshot: ListChecks,
  sectors: LayoutGrid, scan: TrendingUp, watchlist: Star, pnl: Wallet, options: Layers, macd: Activity,
};

const COLLAPSED_KEY = 'af-chat:sidebar-collapsed';

/** One column shared by the conversation and the prompt box: wide on big screens, with modest side padding. */
const COLUMN = 'mx-auto w-full max-w-[110rem] px-3 sm:px-4 lg:px-6';

/** Groups consecutive reasoning/tool parts so they render as one Trace, with each tool's result card under its line. */
function groupParts(parts) {
  const groups = [];
  for (const part of parts) {
    const trace = part.type !== 'text';
    const last = groups[groups.length - 1];
    if (trace && last?.type === 'trace') last.parts.push(part);
    else groups.push(trace ? { type: 'trace', parts: [part] } : { type: 'text', part });
  }
  return groups;
}

function AssistantMessage({ message, isLast, busy, onOpenSymbol, onRetry, onPick, onSpeak, canSpeak }) {
  const [copied, setCopied] = useState(false);
  const streaming = message.status === 'streaming';
  const startedAt = message.parts.find(p => p.startedAt)?.startedAt;
  const symbols = useMemo(() => symbolsIn(message.parts), [message.parts]);
  const last = message.parts[message.parts.length - 1];
  const working = streaming && (!last || (last.type === 'tool' && last.state !== 'running') || (last.type === 'reasoning' && last.done));
  const text = messageText(message);
  const tools = message.parts.filter(p => p.type === 'tool').map(p => p.name);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <Message>
      <MessageAvatar className="mt-0.5 flex size-8 shrink-0 self-start group-has-data-[slot=message-footer]/message:translate-y-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Sparkles className="size-4" />
      </MessageAvatar>
      <MessageContent className="min-w-0 flex-1 gap-4">
        {groupParts(message.parts).map((g, i) => {
          if (g.type === 'text') {
            const lastPart = g.part === last;
            return <div key={i} className="max-w-[80ch]"><RichText text={g.part.text} symbols={symbols} onOpenSymbol={onOpenSymbol} streaming={streaming && lastPart} /></div>;
          }
          return (
            <Trace key={i} className="gap-2.5">
              {g.parts.map((part, j) => (part.type === 'reasoning'
                ? <ReasoningStep key={`r${j}`} part={part} />
                : (
                  <div key={part.id} className="flex min-w-0 flex-col gap-3">
                    <ToolStep part={part} />
                    {part.state === 'done' && part.output && <ResultCard result={part.output} onOpenSymbol={onOpenSymbol} />}
                  </div>
                )))}
            </Trace>
          );
        })}

        {streaming && (!message.parts.length || working) && <WorkingLine startedAt={startedAt} phase={phaseOf(message)} />}

        {(message.status === 'error' || message.status === 'stopped') && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm" role="alert">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <span className="flex-1">{message.status === 'stopped' ? 'Stopped. The partial answer above is kept.' : message.error}</span>
            {isLast && <Button type="button" variant="outline" size="xs" onClick={onRetry}><RotateCcw /> Retry</Button>}
          </div>
        )}

        {message.status === 'done' && text && (
          <MessageFooter className="-ml-2 gap-0.5 px-0">
            <Button type="button" variant="ghost" size="xs" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}</Button>
            {canSpeak && <Button type="button" variant="ghost" size="xs" onClick={() => onSpeak(text)}><Volume2 /> Read aloud</Button>}
          </MessageFooter>
        )}

        {isLast && message.status === 'done' && <Suggestions items={followUps(tools)} onPick={onPick} disabled={busy} />}
      </MessageContent>
    </Message>
  );
}

function WorkingLine({ startedAt, phase }) {
  const elapsed = useElapsed(startedAt || null, true);
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner />
      <StatusWords phase={phase} />
      {startedAt && <span className="tabular-nums text-muted-foreground/70">{clock(elapsed)}</span>}
    </div>
  );
}

function EmptyState({ onPick }) {
  return (
    <Empty className="mx-auto max-w-5xl border-0 pt-2 pb-8">
      <EmptyHeader>
        <EmptyMedia variant="icon" className="size-12 rounded-2xl bg-primary text-primary-foreground"><Sparkles /></EmptyMedia>
        <EmptyTitle className="text-2xl font-semibold tracking-tight">Talk to our analyst</EmptyTitle>
        <EmptyDescription className="max-w-lg text-[15px]">
          Ask about movers, gaps, RSI over any window, or run a backtest. I call live data tools, show each step as it runs, and put the numbers in cards you can sort, copy and click through.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="max-w-5xl">
        <div className="grid w-full gap-2 text-left sm:grid-cols-2 lg:grid-cols-3">
          {STARTERS.map(s => {
            const Icon = STARTER_ICONS[s.kind] || Sparkles;
            return (
              <Item key={s.kind} asChild variant="outline" size="sm" className="cursor-pointer items-start bg-card hover:bg-accent/60">
                <button type="button" onClick={() => onPick(s.prompt)}>
                  <ItemMedia variant="icon" className="size-8 rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></ItemMedia>
                  <ItemContent>
                    <ItemTitle>{s.title}</ItemTitle>
                    <ItemDescription className="line-clamp-2">{s.prompt}</ItemDescription>
                  </ItemContent>
                </button>
              </Item>
            );
          })}
        </div>
      </EmptyContent>
    </Empty>
  );
}

export default function ChatPage({ user, onOpenSymbol }) {
  const {
    messages, busy, send, stop, retry, sessionId, sessions, listLoading, opening, error, dismissError,
    newChat, openSession, deleteSession, clearAll,
  } = useChatStream(user.id);
  const [draft, setDraft] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; } });
  const toggleCollapsed = (value) => {
    setCollapsed(value);
    try { localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0'); } catch { /* storage blocked */ }
  };
  const [readAloud, setReadAloud] = useState(false);
  const box = useRef(null);
  const wasBusy = useRef(false);

  // Voice: dictation into the box and read-aloud through the existing voice helpers (browser speech unless the backend offers more).
  const guide = useMemo(() => ({ clear: () => null, narrate: async (text, say, signal) => { signal.throwIfAborted(); await say(String(text), () => {}); } }), []);
  const voice = useVoice({ backend: {}, submit: async () => null, guide, onDictation: (words) => { setDraft(d => (d.trim() ? `${d.trim()} ${words}` : words)); box.current?.focus(); } });
  const speakText = useCallback((text) => voice.start('play', text), [voice]);

  useEffect(() => {
    if (wasBusy.current && !busy && readAloud) {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage?.role === 'assistant' && lastMessage.status === 'done') speakText(messageText(lastMessage));
    }
    wasBusy.current = busy;
  }, [busy, messages, readAloud, speakText]);

  useEffect(() => { box.current?.focus(); }, []);

  // A question queued by another page (the chart's "Ask AI about my levels") runs in a new chat.
  useEffect(() => {
    const queued = takeChatPrompt();
    if (queued) { newChat(); send(queued); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on open

  const submit = (text = draft) => {
    if (!text.trim() || busy || opening) return;
    voice.stop();
    setDraft('');
    send(text);
  };

  const listening = voice.phase === 'Listening' || voice.phase === 'Transcribing';
  const activeTitle = sessions.find(s => s.id === sessionId)?.title;

  const sidebar = {
    sessions, activeId: sessionId, loading: listLoading,
    onNew: () => { voice.stop(); newChat(); setDraft(''); setHistoryOpen(false); box.current?.focus(); },
    onOpen: (id) => { voice.stop(); openSession(id); setHistoryOpen(false); },
    onDelete: (id) => { if (id === sessionId) voice.stop(); deleteSession(id); },
    onClearAll: () => { voice.stop(); clearAll(); setHistoryOpen(false); },
  };

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 w-full bg-background max-lg:h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))]">
      {collapsed
        ? <ChatSidebarRail onExpand={() => toggleCollapsed(false)} onNew={sidebar.onNew} className="w-14 shrink-0 border-r bg-muted/30 max-lg:hidden" />
        : <ChatSidebar {...sidebar} onCollapse={() => toggleCollapsed(true)} className="w-72 shrink-0 border-r bg-muted/30 max-lg:hidden" />}

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="gap-0 p-0 lg:hidden">
          <SheetHeader className="pb-1">
            <SheetTitle>Chats</SheetTitle>
            <SheetDescription className="sr-only">Open, delete or clear your saved Super Formula chats.</SheetDescription>
          </SheetHeader>
          <ChatSidebar {...sidebar} className="min-h-0 flex-1" />
        </SheetContent>
      </Sheet>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-4">
        <Button type="button" variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setHistoryOpen(true)} aria-label="Show saved chats" title="Chats">
          <History />
        </Button>
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground max-sm:hidden"><Sparkles className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">Super Formula</h1>
          {busy ? (
            <p className="flex min-w-0 items-center gap-1.5 text-xs"><StatusWords phase={phaseOf(messages[messages.length - 1])} /></p>
          ) : messages.length > 0 && activeTitle ? (
            <p className="truncate text-xs text-muted-foreground">{activeTitle}</p>
          ) : null}
        </div>
        <Button type="button" variant="outline" size="sm" className="lg:hidden" onClick={sidebar.onNew} disabled={!messages.length && !busy}>
          <PenLine /> New chat
        </Button>
      </header>

      {error && (
        <div className="flex shrink-0 items-center gap-2 border-b border-destructive/30 bg-destructive/5 px-4 py-2 text-sm" role="alert">
          <CircleAlert className="size-4 shrink-0 text-destructive" />
          <span className="flex-1">{error}</span>
          <Button type="button" variant="ghost" size="icon-xs" onClick={dismissError} aria-label="Dismiss"><X /></Button>
        </div>
      )}

      <MessageScrollerProvider defaultScrollPosition="end" autoScroll>
        <MessageScroller className="flex-1">
          <MessageScrollerViewport aria-label="Conversation">
            <MessageScrollerContent className={cn(COLUMN, 'gap-8 py-8')}>
              {opening && messages.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status"><Spinner /> Opening chat…</div>
              ) : messages.length === 0 ? <EmptyState onPick={submit} /> : messages.map((m, i) => (
                <MessageScrollerItem key={m.id} messageId={m.id} scrollAnchor={m.role === 'user'}>
                  {m.role === 'user' ? (
                    <Message align="end">
                      <Bubble variant="tinted" align="end" className="max-w-[min(80%,48rem)]">
                        <BubbleContent className="rounded-2xl px-4 py-2.5 text-[15px] whitespace-pre-wrap">{m.parts[0]?.text}</BubbleContent>
                      </Bubble>
                    </Message>
                  ) : (
                    <AssistantMessage message={m} isLast={i === messages.length - 1} busy={busy} onOpenSymbol={onOpenSymbol}
                      onRetry={retry} onPick={submit} onSpeak={speakText} canSpeak={voice.support.output} />
                  )}
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <div className={cn(COLUMN, 'shrink-0 pt-2 pb-3')}>
        {(voice.phase || voice.error) && (
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground" role="status">
            {voice.error ? <span className="text-destructive">{voice.error}</span> : <><Spinner className="size-3" /><span>{voice.phase}</span></>}
            {voice.partial && <span className="truncate italic">“{voice.partial}”</span>}
            {voice.phase === 'Listening' && <Button type="button" size="xs" variant="outline" onClick={voice.finish}>Done</Button>}
            {voice.phase && <Button type="button" size="xs" variant="ghost" onClick={voice.stop}><Square /> Stop</Button>}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <InputGroup className="rounded-2xl bg-card shadow-sm">
            <InputGroupTextarea ref={box} value={draft} rows={1} aria-label="Message"
              placeholder="Ask about a stock, an RSI scan, or say “backtest …”"
              className="max-h-48 min-h-12 px-4 pt-3.5 text-[15px]"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
            <InputGroupAddon align="block-end" className="gap-1">
              <InputGroupButton type="button" size="icon-sm" variant="ghost" aria-label={listening ? 'Stop dictation' : 'Dictate'} title="Dictate"
                disabled={!voice.support.input || busy} onClick={() => (listening ? voice.stop() : voice.start('dictate'))}>
                {listening ? <MicOff /> : <Mic />}
              </InputGroupButton>
              <InputGroupButton type="button" size="icon-sm" variant={readAloud ? 'secondary' : 'ghost'} aria-pressed={readAloud}
                aria-label="Read answers aloud" title="Read answers aloud" disabled={!voice.support.output}
                onClick={() => { if (readAloud) voice.stop(); setReadAloud(v => !v); }}>
                {readAloud ? <Volume2 /> : <VolumeX />}
              </InputGroupButton>
              <InputGroupText className="ml-auto hidden text-xs sm:flex">
                <KbdGroup><Kbd>Enter</Kbd> send</KbdGroup>
                <KbdGroup className="ml-2"><Kbd>Shift</Kbd><Kbd>Enter</Kbd> new line</KbdGroup>
              </InputGroupText>
              {busy ? (
                <InputGroupButton type="button" size="icon-sm" variant="default" className={cn('rounded-full max-sm:ml-auto')} onClick={stop} aria-label="Stop">
                  <Square className="fill-current" />
                </InputGroupButton>
              ) : (
                <InputGroupButton type="submit" size="icon-sm" variant="default" className="rounded-full max-sm:ml-auto" disabled={!draft.trim() || opening} aria-label="Send">
                  <ArrowUp />
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
        </form>
        <p className="mt-2 text-center text-xs text-muted-foreground">Research and education only, not investment advice.</p>
      </div>
      </div>
    </div>
  );
}
