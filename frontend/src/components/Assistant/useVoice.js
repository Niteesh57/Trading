import { useCallback, useEffect, useRef, useState } from 'react';
import { listen, speak, speechSupport } from './voice';
import { deviceVoices } from './voices';

export function useVoice({ backend, submit, onDictation, guide }) {
  const [phase, setPhase] = useState('');
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);
  const active = useRef(null);
  const finish = useRef(null);
  const playback = useRef(null);
  const clearGuide = guide.clear;

  const stop = useCallback(() => {
    clearGuide();
    active.current?.abort();
    active.current = null;
    finish.current = null;
    playback.current?.abort();
    playback.current = null;
    setHearing(false);
    setPhase('');
    setPartial('');
  }, [clearGuide]);
  useEffect(() => {
    deviceVoices();
    window.addEventListener('pagehide', stop);
    return () => { window.removeEventListener('pagehide', stop); active.current?.abort(); };
  }, [stop]);

  async function start(mode, text, preference, live = false) {
    stop();
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    const finishUtterance = { current: null };
    finish.current = () => finishUtterance.current?.();
    setError('');
    try {
      if (mode === 'play') {
        setPhase('Speaking');
        await guide.narrate(text, (passage, started) => speak(passage, backend, signal, preference, started), signal, live);
        return;
      }
      do {
        setPhase('Listening');
        setPartial('');
        setHearing(false);
        const words = (await listen(backend, signal, setPartial, finishUtterance, () => setPhase('Transcribing'), setHearing))?.trim();
        signal.throwIfAborted();
        if (!words) throw new Error('No speech was detected. Try again.');
        if (mode === 'dictate') { onDictation(words); return; }
        setPartial('');
        setPhase('Working');
        const cue = new AbortController();
        const cancelCue = () => cue.abort();
        signal.addEventListener('abort', cancelCue, { once: true });
        const timer = setTimeout(() => {
          if (!signal.aborted) speak('Let me check.', backend, cue.signal).catch(() => {});
        }, 1200);
        let turn, failure;
        try {
          turn = await submit(words);
        } catch (err) {
          failure = err;
        } finally {
          clearTimeout(timer);
          cancelCue();
          signal.removeEventListener('abort', cancelCue);
        }
        signal.throwIfAborted();
        setPhase('Speaking');
        const reply = new AbortController();
        playback.current = reply;
        const cancelReply = () => reply.abort();
        signal.addEventListener('abort', cancelReply, { once: true });
        try {
          await guide.narrate(failure?.message || (turn?.reply && turn) || 'I could not confirm the workspace action.',
            (passage, started) => speak(passage, backend, reply.signal, undefined, started), reply.signal);
        } catch (err) {
          if (!reply.signal.aborted) throw err;
        } finally {
          signal.removeEventListener('abort', cancelReply);
          if (playback.current === reply) playback.current = null;
        }
        if (failure) throw failure;
      } while (!signal.aborted);
    } catch (err) {
      if (!signal.aborted) setError(err.name === 'NotAllowedError' ? 'Allow microphone or audio access in your browser to use voice.' : err.message);
    } finally {
      if (active.current === controller) stop();
    }
  }
  return { phase, hearing, partial, error, support: speechSupport(backend), start, stop: () => { stop(); setError(''); },
    interrupt: () => playback.current?.abort(), finish: () => finish.current?.() };
}
