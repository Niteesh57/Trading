export const SPEECH_PAUSE_MS = 2000;

const errors = {
  'not-allowed': 'Microphone permission was denied. Allow microphone access in your browser to use voice.',
  'audio-capture': 'No microphone is available.',
  'no-speech': 'No speech was detected. Try again.',
  network: 'The browser speech service is unavailable. You can type or configure backend transcription.',
};

export function recognize(Recognition, language, signal, onPartial, finish, activity) {
  return new Promise((resolve, reject) => {
    let mic, quietTimer, drainTimer, restartTimer;
    let committed = '', current = '', closing = false, ended = false;
    const text = () => [committed, current].filter(Boolean).join(' ').trim();
    function detach() {
      if (!mic) return;
      mic.onend = mic.onerror = mic.onresult = mic.onspeechstart = mic.onspeechend = mic.onsoundstart = mic.onsoundend = null;
    }
    function settle(error) {
      if (ended) return;
      ended = true;
      clearTimeout(quietTimer);
      clearTimeout(drainTimer);
      clearTimeout(restartTimer);
      signal.removeEventListener('abort', cancel);
      finish.current = null;
      detach();
      mic?.abort();
      activity(false);
      if (error) reject(error);
      else resolve(text());
    }
    function cancel() { settle(signal.reason); }
    function close() {
      if (closing || ended) return;
      closing = true;
      clearTimeout(restartTimer);
      if (!mic) { settle(); return; }
      // stop() lets the recognizer deliver its final revision before onend.
      drainTimer = setTimeout(() => settle(), 1000);
      try { mic.stop(); } catch { settle(); }
    }
    function resumed() {
      if (closing) return;
      clearTimeout(quietTimer);
      quietTimer = undefined;
      activity(true);
    }
    function quiet() {
      activity(false);
      if (!closing && quietTimer === undefined) quietTimer = setTimeout(close, SPEECH_PAUSE_MS);
    }
    function startSession() {
      if (closing || ended) return;
      mic = new Recognition();
      mic.lang = language;
      mic.continuous = true;
      mic.interimResults = true;
      let endReported = false;
      mic.onspeechstart = () => { endReported = false; resumed(); };
      mic.onspeechend = () => { endReported = true; quiet(); };
      mic.onsoundstart = mic.onspeechstart;
      mic.onsoundend = () => { if (text()) quiet(); };
      mic.onresult = event => {
        const results = Array.from(event.results);
        const next = results.map(r => r[0].transcript.trim()).filter(Boolean).join(' ');
        const changed = current !== next;
        current = next;
        onPartial(text());
        if (closing) return;
        if (results.some(r => !r.isFinal)) resumed();
        else if (changed) {
          // A final-only engine can deliver another phrase without speechstart.
          // Preserve a timer already started by the matching speechend event.
          if (!endReported) resumed();
          quiet();
          endReported = false;
        }
      };
      mic.onerror = event => {
        if (event.error === 'no-speech' && committed) { quiet(); return; }
        if (closing && ['aborted', 'no-speech'].includes(event.error)) { settle(); return; }
        settle(new Error(errors[event.error] || 'Speech recognition stopped.'));
      };
      mic.onend = () => {
        committed = text();
        current = '';
        detach();
        mic = null;
        if (closing || !committed) { settle(); return; }
        quiet();
        // Some browsers end recognition after each phrase even in continuous mode.
        restartTimer = setTimeout(startSession, 0);
      };
      try { mic.start(); } catch (error) { settle(error); }
    }
    finish.current = quiet;
    signal.addEventListener('abort', cancel, { once: true });
    if (signal.aborted) cancel();
    else startSession();
  });
}
