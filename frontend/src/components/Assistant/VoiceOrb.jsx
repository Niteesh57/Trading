import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, MessageSquare, Mic, MicOff, Settings2, Volume2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared/Hint';
import { cn } from '@/lib/utils';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function fit(left, top, width, height) {
  return { left: clamp(left, 8, window.innerWidth - width - 8), top: clamp(top, 8, window.innerHeight - height - 8) };
}

export default function VoiceOrb({ hidden, voice, busy, error, status, onRestart, onTranscript, onSettings, onEnd }) {
  const { phase, hearing } = voice;
  const dock = useRef(null);
  const gesture = useRef(null);
  const dragged = useRef(false);
  const [position, setPosition] = useState(null);
  const listening = phase === 'Listening';
  const speaking = phase === 'Speaking';
  const working = phase === 'Working' || phase === 'Transcribing' || (!phase && busy);
  const label = phase === 'Working' ? 'Thinking' : phase || (busy ? 'Working' : 'Voice paused');
  const action = listening ? 'Finish speaking' : speaking ? 'Interrupt reply and listen' : working ? label : 'Resume voice chat';

  useEffect(() => {
    const resize = () => {
      const box = dock.current?.getBoundingClientRect();
      if (box?.width) setPosition(old => old && fit(old.left, old.top, box.width, box.height));
    };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  function pointerDown(e) {
    if (!e.isPrimary || e.button !== 0) return;
    const box = dock.current.getBoundingClientRect();
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, box };
    dragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!dragged.current && Math.hypot(dx, dy) < 6) return;
    dragged.current = true;
    setPosition(fit(g.box.left + dx, g.box.top + dy, g.box.width, g.box.height));
  }
  function moveWithKeys(e) {
    const delta = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!delta) return;
    e.preventDefault();
    const box = dock.current.getBoundingClientRect();
    setPosition(fit(box.left + delta[0], box.top + delta[1], box.width, box.height));
  }
  function activate() {
    if (dragged.current) { dragged.current = false; return; }
    if (listening) voice.finish();
    else if (speaking) voice.interrupt();
    else if (!working) onRestart();
  }

  return (
    <section ref={dock} hidden={hidden} aria-label="Voice assistant" data-phase={phase || 'Paused'}
      className={cn('fixed z-50 flex items-center gap-2 rounded-full border bg-popover px-2 py-1.5 text-popover-foreground shadow-float',
        position ? 'top-(--voice-y) left-(--voice-x)' : 'right-4 bottom-20 lg:bottom-4', hidden && 'hidden')}
      style={position ? { '--voice-x': position.left + 'px', '--voice-y': position.top + 'px' } : undefined}>
      {error && !phase && <div role="alert" className={cn('absolute w-56 rounded-xl border bg-popover p-3 text-xs shadow-float',
        position && position.left < 120 ? 'left-0' : 'right-0', position && position.top < 110 ? 'top-full mt-2' : 'bottom-full mb-2')}>{error}</div>}
      <Hint label={action} asChild>
        <Button type="button" size="icon" aria-label={action} aria-disabled={working || undefined}
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={() => { gesture.current = null; }}
          onPointerCancel={() => { gesture.current = null; }} onKeyDown={moveWithKeys} onClick={activate}
          className="relative size-11 shrink-0 touch-none select-none rounded-full">
          {listening && <span aria-hidden="true" className={cn('pointer-events-none absolute inset-0 rounded-full border border-primary/40 motion-safe:animate-ping',
            hearing ? '[animation-duration:750ms]' : '[animation-duration:2s]')} />}
          {working ? <LoaderCircle className="size-5 motion-safe:animate-spin" /> :
            (listening && hearing) || speaking ? <span aria-hidden="true" className="flex h-5 items-center gap-0.5">
              <span className="h-2 w-0.5 rounded-full bg-current motion-safe:animate-pulse" />
              <span className="h-4 w-0.5 rounded-full bg-current motion-safe:animate-bounce [animation-delay:-200ms]" />
              <span className="h-3 w-0.5 rounded-full bg-current motion-safe:animate-bounce [animation-delay:-400ms]" />
              <span className="h-2 w-0.5 rounded-full bg-current motion-safe:animate-pulse" />
            </span> : listening ? <Mic className="size-5" /> : <MicOff className="size-5" />}
        </Button>
      </Hint>
      <div className="flex min-w-14 flex-col items-center">
        <span role="status" aria-live="polite" className="flex items-center gap-1 text-[11px] leading-4 font-medium">
          {speaking && <Volume2 aria-hidden="true" className="size-3" />}{label}
          {working && status && <span className="sr-only">{status}</span>}
        </span>
        <div className="flex">
          <Hint label="Voice settings" asChild><Button type="button" size="icon-xs" variant="ghost" className="rounded-full" aria-label="Voice settings" onClick={onSettings}><Settings2 /></Button></Hint>
          <Hint label="Open transcript" asChild><Button type="button" size="icon-xs" variant="ghost" className="rounded-full" aria-label="Open transcript" onClick={onTranscript}><MessageSquare /></Button></Hint>
          <Hint label="End voice chat" asChild><Button type="button" size="icon-xs" variant="ghost" className="rounded-full" aria-label="End voice chat" onClick={onEnd}><X /></Button></Hint>
        </div>
      </div>
    </section>
  );
}
