import { authService } from '@/services/authService';
import { playbackVoice, speechChunks } from './voices';
import { recognize, SPEECH_PAUSE_MS } from './recognition';

const API = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '') + '/assistant';
const recognitionClass = () => window.SpeechRecognition || window.webkitSpeechRecognition;

export function speechSupport(backend = {}) {
  return {
    input: backend.transcription ? Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder) : Boolean(recognitionClass()),
    output: backend.speech || Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance),
  };
}

async function audioRequest(path, body, type, signal) {
  const token = authService.getToken();
  const res = await fetch(API + '/' + path, {
    method: 'POST', signal, body,
    headers: { 'Content-Type': type, ...(token && { Authorization: 'Bearer ' + token }) },
  });
  if (res.status === 401) window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(typeof error.detail === 'string' ? error.detail : 'The voice service is unavailable.');
  }
  return res;
}

async function record(signal, finish, activity) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let audioContext, timer, finishTimer, recorder;
  try {
    signal.throwIfAborted();
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('This browser has no supported recording format.');
    recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    const blob = await new Promise((resolve, reject) => {
      const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
      finish.current = () => { clearTimeout(finishTimer); finishTimer = setTimeout(stop, SPEECH_PAUSE_MS); };
      const abort = () => { stop(); reject(signal.reason); };
      let bytes = 0;
      recorder.ondataavailable = e => {
        bytes += e.data.size;
        if (bytes > 8_000_000) { stop(); reject(new Error('The recording reached the 8 MB limit. Try a shorter question.')); }
        else if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () => {
        signal.removeEventListener('abort', abort);
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => { signal.removeEventListener('abort', abort); reject(new Error('Microphone recording failed.')); };
      recorder.start(1000);
      signal.addEventListener('abort', abort, { once: true });
      // End the utterance after speech followed by silence. The finish button also works
      // when Web Audio is suspended or unavailable.
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) {
        audioContext = new Audio();
        if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
        const meter = audioContext.createAnalyser();
        audioContext.createMediaStreamSource(stream).connect(meter);
        const samples = new Uint8Array(meter.fftSize);
        const started = Date.now();
        let heard = false, quietSince = 0;
        timer = setInterval(() => {
          meter.getByteTimeDomainData(samples);
          let energy = 0;
          for (const v of samples) energy += ((v - 128) / 128) ** 2;
          const talking = Math.sqrt(energy / samples.length) > 0.018;
          activity(talking);
          if (talking) { clearTimeout(finishTimer); heard = true; quietSince = 0; }
          else if (heard) {
            quietSince ||= Date.now();
            if (Date.now() - quietSince >= SPEECH_PAUSE_MS) stop();
          } else if (audioContext.state === 'running' && Date.now() - started > 10000) {
            stop();
            reject(new Error('No speech was detected. Try again.'));
          }
        }, 120);
      }
    });
    signal.throwIfAborted();
    return blob;
  } finally {
    clearInterval(timer);
    clearTimeout(finishTimer);
    if (recorder?.state === 'recording') recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    audioContext?.close().catch(() => {});
    finish.current = null;
  }
}

export async function listen(backend, signal, partial, finish, transcribing, activity) {
  signal.throwIfAborted();
  if (!backend.transcription) return recognize(recognitionClass(), navigator.language || 'en-US', signal, partial, finish, activity);
  const audio = await record(signal, finish, activity);
  transcribing();
  const res = await audioRequest('transcribe', audio, audio.type, signal);
  return (await res.json()).text;
}

function playNative(text, signal, voice, onStart) {
  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || navigator.language || 'en-US';
    function done(callback, value) {
      utterance.onstart = utterance.onend = utterance.onerror = null;
      signal.removeEventListener('abort', abort);
      callback(value);
    }
    const abort = () => { done(reject, signal.reason); window.speechSynthesis.cancel(); };
    utterance.onstart = onStart;
    utterance.onend = () => done(resolve);
    utterance.onerror = () => done(reject, new Error('Speech playback stopped. The written reply is available.'));
    signal.addEventListener('abort', abort, { once: true });
    window.speechSynthesis.speak(utterance);
  });
}

export async function speak(text, backend, signal, preference, onStart) {
  let started = false;
  const playing = () => { if (!started && !signal.aborted) { started = true; onStart?.(); } };
  signal.throwIfAborted();
  const { engine, voice } = await playbackVoice(backend, preference, signal);
  signal.throwIfAborted();
  if (engine === 'browser') {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) throw new Error('This device has no speech playback available.');
    for (const part of speechChunks(text, 180)) {
      signal.throwIfAborted();
      await playNative(part, signal, voice, playing);
    }
    return;
  }
  // Each provider request stays within the configured speech endpoint's input limit.
  for (const part of speechChunks(text, 3900)) {
    const res = await audioRequest('speech', JSON.stringify({ text: part, voice }), 'application/json', signal);
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    try {
      signal.throwIfAborted();
      await new Promise((resolve, reject) => {
        const abort = () => { audio.pause(); reject(signal.reason); };
        const cleanup = () => signal.removeEventListener('abort', abort);
        audio.onplaying = playing;
        audio.onended = () => { cleanup(); resolve(); };
        audio.onerror = () => { cleanup(); reject(new Error('Audio playback is unavailable.')); };
        signal.addEventListener('abort', abort, { once: true });
        audio.play().catch(err => { cleanup(); reject(err); });
      });
    } finally {
      audio.pause();
      URL.revokeObjectURL(url);
    }
  }
}
