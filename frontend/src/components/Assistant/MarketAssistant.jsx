import { useEffect, useRef, useState } from 'react';
import { ArrowUp, AudioLines, Crown, Headphones, Mic, Settings2, Square, Volume2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getPremiumAccess } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Textarea, Spinner } from '@/components/ui/misc';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Hint } from '@/components/shared/Hint';
import { useConversation } from './useConversation';
import { useVoice } from './useVoice';
import VoiceOrb from './VoiceOrb';
import VoiceSettings from './VoiceSettings';
import { WorkspaceGuide } from './WorkspaceGuide';
import { OPEN_ASSISTANT_EVENT } from './openAssistant';
import { useWorkspaceGuide } from './useWorkspaceGuide';

function Reply({ turn, onPlay, canPlay, busy }) {
  const [expanded, setExpanded] = useState(false);
  // Sources are hidden from users, so evidence is not listed.
  const evidence = [];
  const results = (turn.results || []).map((r, i) => ({ ...r, action: turn.actions?.[i] })).filter(r =>
    r.text?.trim() && !(r.ok && r.action?.kind === 'navigate') && r.text.trim() !== turn.reply?.trim());
  const count = evidence.length + results.length;
  const stamp = turn.created_at?.replace(' ', 'T');
  const time = stamp && new Date(/(Z|[+-]\d\d:\d\d)$/i.test(stamp) ? stamp : stamp + 'Z');
  return (
    <li className="flex flex-col items-start gap-3">
      <p className="ml-8 self-end whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-muted px-3 py-2 text-sm">{turn.message}</p>
      {time && Number.isFinite(time.getTime()) && <time dateTime={time.toISOString()} className="text-[11px] text-muted-foreground">{time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</time>}
      {turn.reply && <p className="whitespace-pre-line break-words text-[13px] leading-relaxed">{turn.reply}</p>}
      {!turn.draft && turn.results === null && <p className="text-xs text-muted-foreground">{busy ? 'Waiting for the workspace…' : 'The browser outcome was not confirmed.'}</p>}
      {count > 0 && (
        <details className="w-full rounded-lg border px-3 py-2 text-xs" onToggle={e => setExpanded(e.currentTarget.open)}>
          <summary className="cursor-pointer font-medium">{evidence.length ? 'Sources' : 'Workspace details'} ({count})</summary>
          {expanded && <ul className="mt-3 space-y-3">
            {evidence.map((item, i) => <li key={'source-' + i}>
              <span className="block leading-relaxed">{item.text}</span>
              {item.url && /^https?:\/\//i.test(item.url) ?
                <a className="mt-1 block text-muted-foreground underline" href={item.url} target="_blank" rel="noreferrer">{item.source}</a> :
                <span className="text-muted-foreground">{item.source}</span>}
            </li>)}
            {results.map((r, i) => <li key={'result-' + i} className="whitespace-pre-line leading-relaxed">
              {r.action?.kind === 'read_workspace' && <strong className="block">Page reading</strong>}{r.text}
            </li>)}
          </ul>}
        </details>
      )}
      {canPlay && turn.reply && <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => onPlay(turn)}><Volume2 /> Read reply</Button>}
    </li>
  );
}

export default function MarketAssistant({ app }) {
  const { token } = useAuth();
  const [premium, setPremium] = useState(null);
  const [checkingVoice, setCheckingVoice] = useState(false);
  const [accessError, setAccessError] = useState('');
  const accessIdentity = useRef(token);
  accessIdentity.current = token;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [readAloud, setReadAloud] = useState(false);
  const [voiceDock, setVoiceDock] = useState(false);
  const [settings, setSettings] = useState(false);
  const [desktop, setDesktop] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const end = useRef(null);
  const input = useRef(null);
  const transcriptVisible = useRef(false);
  const chat = useConversation(app);
  const guide = useWorkspaceGuide(app, uncoverTarget);
  const loadHistory = chat.load;
  const voice = useVoice({
    backend: chat.backendVoice, submit: chat.submit, guide,
    onDictation: words => { setDraft(old => (old + ' ' + words).trim().slice(0, 3000)); input.current?.focus(); },
  });
  const busy = Boolean(chat.status);
  const enabled = chat.configured && !busy && !chat.savingResult;
  const canSend = enabled && !voice.phase && draft.trim();

  useEffect(() => {
    let current = true;
    setPremium(null);
    setAccessError('');
    if (open && token) getPremiumAccess().then(data => {
      if (current) setPremium(Boolean(data.premium));
    }).catch(() => {
      if (current) setAccessError('Could not check premium access. Reopen the assistant to retry.');
    });
    return () => { current = false; };
  }, [open, token]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = event => setDesktop(event.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const shortcut = e => {
      if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.code !== 'Space' || e.repeat) return;
      e.preventDefault();
      transcriptVisible.current = !settings;
      setOpen(true);
      if (!voiceDock) loadHistory();
    };
    // Super Tools > Super Assistant (sidebar) opens the panel over the current page
    const openFromApp = () => {
      transcriptVisible.current = true;
      setSettings(false);
      setOpen(true);
      if (!voiceDock) loadHistory();
    };
    window.addEventListener('keydown', shortcut);
    window.addEventListener(OPEN_ASSISTANT_EVENT, openFromApp);
    return () => {
      window.removeEventListener('keydown', shortcut);
      window.removeEventListener(OPEN_ASSISTANT_EVENT, openFromApp);
    };
  }, [loadHistory, voiceDock, settings]);

  function changeOpen(value) {
    transcriptVisible.current = value && !settings;
    setOpen(value);
    if (value && !voiceDock) chat.load();
    if (!value && !voiceDock) voice.stop();
    if (!value) setSettings(false);
  }
  function openSettings() {
    voice.stop();
    setVoiceDock(false);
    transcriptVisible.current = false;
    setOpen(true);
    setSettings(true);
  }
  async function startTalk() {
    if (checkingVoice || !token || !enabled) return;
    const identity = token;
    setCheckingVoice(true);
    setAccessError('');
    try {
      const access = await getPremiumAccess();
      if (accessIdentity.current !== identity) return;
      setPremium(Boolean(access.premium));
      if (!access.premium) { endTalk(); changeOpen(true); return; }
      transcriptVisible.current = false;
      setVoiceDock(true);
      setOpen(false);
      voice.start('talk');
    } catch {
      setAccessError('Could not check premium access. Try again.');
    } finally {
      setCheckingVoice(false);
    }
  }
  function endTalk() {
    voice.stop();
    setVoiceDock(false);
  }
  function revealMobilePage(turn) {
    if (!desktop && turn.results?.some(r => r.ok && r.page && r.guide?.length)) {
      transcriptVisible.current = false;
      setOpen(false);
    }
  }
  function uncoverTarget(node) {
    if (!transcriptVisible.current) return;
    const drawer = document.querySelector('[data-assistant-transcript][data-state="open"]');
    if (!drawer) return;
    const bounds = node.getBoundingClientRect();
    const visibleWidth = Math.min(bounds.right, drawer.getBoundingClientRect().left) - Math.max(0, bounds.left);
    if (visibleWidth < Math.min(100, bounds.width * .5)) {
      transcriptVisible.current = false;
      setOpen(false);
    }
  }
  const latestTurn = chat.turns.at(-1);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: 'nearest' });
  }, [open, latestTurn]);

  async function send() {
    if (!canSend) return;
    const words = draft.trim();
    guide.clear();
    setDraft('');
    try {
      const turn = await chat.submit(words);
      if (transcriptVisible.current && turn.reply) {
        revealMobilePage(turn);
        if (readAloud) voice.start('play', turn, undefined, true);
        else guide.present(turn);
      }
    } catch { /* The conversation controller keeps the message and retry action. */ }
  }

  const prompts = app.view === 'calendar' ? ['What should I track in today’s market news?', 'Open NVIDIA stock'] :
    ['ticker', 'chart'].includes(app.view) ? ['Which strategy should I apply?', 'Review the case for ' + app.symbol] : ['What is on this page?', 'Open NVIDIA stock'];
  return (
    <Sheet open={open} onOpenChange={changeOpen} modal={!desktop}>
      <WorkspaceGuide target={guide.target} />
      {voiceDock && <VoiceOrb hidden={open} voice={voice} busy={busy} error={voice.error || chat.error} status={chat.status}
        onRestart={startTalk} onTranscript={() => changeOpen(true)} onSettings={openSettings} onEnd={endTalk} />}
      <SheetContent data-assistant-transcript className="h-dvh w-full gap-0 data-[state=closed]:pointer-events-none sm:w-[28rem]" onInteractOutside={e => { if (desktop) e.preventDefault(); }}>
        <SheetHeader className="shrink-0 border-b pb-4 pr-12">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle>Market assistant</SheetTitle>
            {!settings && <Hint label="Voice settings" asChild><Button type="button" size="icon-sm" variant="ghost" aria-label="Voice settings"
              disabled={chat.configured === null || chat.status === 'Loading conversation'} onClick={openSettings}><Settings2 /></Button></Hint>}
          </div>
          <SheetDescription>{['ticker', 'chart'].includes(app.view) ? app.symbol + ' · ' + app.period + ' / ' + app.interval : 'Workspace · ' + app.view}</SheetDescription>
        </SheetHeader>
        {settings ? <VoiceSettings backend={chat.backendVoice} voice={voice} onSave={chat.saveVoice}
          onBack={() => { voice.stop(); transcriptVisible.current = true; setSettings(false); }} /> : <>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {!chat.turns.length && chat.configured && (
            <div className="space-y-3">
              <p className="text-sm font-medium">What would you like to explore?</p>
              <div className="flex flex-wrap gap-2">{prompts.map(p =>
                <Button key={p} size="xs" variant="outline" onClick={() => { setDraft(p); input.current?.focus(); }}>{p}</Button>)}</div>
            </div>
          )}
          {chat.configured === false && (
            <div className="space-y-2 rounded-xl border p-4 text-sm">
              <p className="font-semibold">Connect your model</p>
              <p className="text-muted-foreground">Set <code>ASSISTANT_BASE_URL</code> and <code>ASSISTANT_MODEL</code> in the backend environment. Add <code>ASSISTANT_API_KEY</code> if your provider requires one, then restart the backend.</p>
              <Button size="xs" variant="outline" disabled={busy} onClick={() => chat.load()}>Check connection</Button>
            </div>
          )}
          {chat.older && <Button size="xs" variant="ghost" disabled={busy} onClick={() => chat.load(chat.older)}>Earlier messages</Button>}
          <ol aria-label="Conversation" className="space-y-6">{chat.turns.map(t =>
            <Reply key={t.request_id} turn={t} onPlay={turn => { revealMobilePage(turn); voice.start('play', turn); }}
              canPlay={voice.support.output} busy={busy || Boolean(voice.phase)} />)}</ol>
          <div ref={end} />
        </div>
        <div className="shrink-0 space-y-2 border-t bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {chat.error && <div role="alert" className="text-xs text-destructive">{chat.error}{' '}
            <button className="underline" disabled={busy} onClick={() => (chat.retry ? chat.retry().catch(() => {}) : chat.load())}>Retry</button>
          </div>}
          {voice.error && !chat.error && <p role="alert" className="text-xs text-destructive">{voice.error}</p>}
          {(chat.status || voice.phase) && <div role="status" className="flex flex-wrap items-center gap-2 text-xs">
            {busy && <Spinner />}{chat.status || voice.phase}
            {voice.phase === 'Listening' && <Button size="xs" variant="outline" onClick={voice.finish}>Finish speaking</Button>}
            {voice.phase && <Button size="xs" variant="ghost" onClick={endTalk}><Square /> Stop voice</Button>}
          </div>}
          {voice.partial && <p className="text-xs text-muted-foreground">{voice.partial}</p>}
          <form onSubmit={e => { e.preventDefault(); send(); }} className="flex items-end gap-2">
            <Textarea ref={input} aria-label="Message the market assistant" rows={2} maxLength={3000}
              className="min-h-12 resize-none" placeholder="Ask about a stock or strategy…" value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
            <Hint label="Send message" asChild><Button type="submit" size="icon" aria-label="Send message" disabled={!canSend}><ArrowUp /></Button></Hint>
          </form>
          <div className="flex flex-wrap items-center gap-1">
            <Button size="xs" variant="ghost" disabled={!enabled || !voice.support.input || Boolean(voice.phase)} onClick={() => voice.start('dictate')}><Mic /> Dictate</Button>
            {voiceDock && voice.phase ?
              <Button size="xs" variant="ghost" onClick={() => changeOpen(false)}><Headphones /> Return to voice</Button> :
              <Hint label={premium === false ? 'Premium required · Have a voice conversation with your assistant.' : 'Have a voice conversation with your assistant.'} asChild>
                <Button size="xs" aria-label="Voice chat · Premium" aria-disabled={premium !== true || checkingVoice || !enabled || !voice.support.input || !voice.support.output || Boolean(voice.phase)}
                  className="group relative overflow-hidden rounded-full gap-1.5 aria-disabled:cursor-default"
                  onClick={() => { if (premium === true && !checkingVoice && enabled && voice.support.input && voice.support.output && !voice.phase) startTalk(); }}>
                  <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-primary-foreground/15 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none" />
                  {checkingVoice ? <Spinner /> : <AudioLines className="size-3.5 motion-safe:group-hover:animate-pulse" />}
                  Voice chat
                  <span className="ml-0.5 inline-flex items-center gap-1 rounded-full border border-primary-foreground/25 px-1.5 py-0.5 text-[9px] font-semibold"><Crown className="size-2.5" /> Premium</span>
                </Button>
              </Hint>}
            <Button size="xs" variant={readAloud ? 'secondary' : 'ghost'} aria-pressed={readAloud} disabled={!voice.support.output} onClick={() => setReadAloud(v => !v)}><Volume2 /> Read aloud</Button>
          </div>
          {accessError && <p role="status" className="text-xs text-muted-foreground">{accessError}</p>}
          {chat.configured && !voice.support.input && <p className="text-xs text-muted-foreground">Voice input needs browser speech recognition or backend transcription and microphone access.</p>}
        </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
