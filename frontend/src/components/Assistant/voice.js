import { authService } from '@/services/authService';
import { playbackVoice, speechChunks } from './voices';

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

function recognize(signal, onPartial, finish, activity) {
  return new Promise((resolve, reject) => {
    const Recognition = recognitionClass();
    const recognition = new Recognition();
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    let transcript = '';
    const abort = () => { recognition.abort(); settle(reject, signal.reason); };
    function settle(callback, value) {
      recognition.onend = recognition.onerror = recognition.onresult = null;
      recognition.onspeechstart = recognition.onspeechend = null;
      signal.removeEventListener('abort', abort);
      finish.current = null;
      callback(value);
    }
    recognition.onspeechstart = () => activity(true);
    recognition.onspeechend = () => activity(false);
    recognition.onresult = event => {
      const results = Array.from(event.results);
      transcript = results.filter(r => r.isFinal).map(r => r[0].transcript).join(' ').trim();
      onPartial(results.map(r => r[0].transcript).join(' '));
      activity(results.some(r => !r.isFinal));
    };
    recognition.onerror = event => {
      const reasons = {
        'not-allowed': 'Microphone permission was denied. Allow microphone access in your browser to use voice.',
        'audio-capture': 'No microphone is available.', 'no-speech': 'No speech was detected. Try again.',
        network: 'The browser speech service is unavailable. You can type or configure backend transcription.',
      };
      settle(reject, new Error(reasons[event.error] || 'Speech recognition stopped.'));
    };
    recognition.onend = () => settle(resolve, transcript);
    finish.current = () => recognition.stop();
    signal.addEventListener('abort', abort, { once: true });
    try { signal.throwIfAborted(); recognition.start(); } catch (err) { settle(reject, err); }
  });
}

async function record(signal, finish, activity) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let audioContext, timer, timeout, recorder;
  try {
    signal.throwIfAborted();
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('This browser has no supported recording format.');
    recorder = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    const blob = await new Promise((resolve, reject) => {
      const stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
      finish.current = stop;
      const abort = () => { stop(); reject(signal.reason); };
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onstop = () => {
        signal.removeEventListener('abort', abort);
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => { signal.removeEventListener('abort', abort); reject(new Error('Microphone recording failed.')); };
      recorder.start();
      signal.addEventListener('abort', abort, { once: true });
      timeout = setTimeout(stop, 45000);
      // End the utterance after speech followed by silence. The finish button also works
      // when Web Audio is suspended or unavailable.
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio) {
        audioContext = new Audio();
        const meter = audioContext.createAnalyser();
        audioContext.createMediaStreamSource(stream).connect(meter);
        const samples = new Uint8Array(meter.fftSize);
        const started = Date.now();
        let lastVoice = 0;
        timer = setInterval(() => {
          meter.getByteTimeDomainData(samples);
          let energy = 0;
          for (const v of samples) energy += ((v - 128) / 128) ** 2;
          const talking = Math.sqrt(energy / samples.length) > 0.018;
          activity(talking);
          if (talking) lastVoice = Date.now();
          else if (lastVoice && Date.now() - lastVoice > 1200) stop();
          else if (!lastVoice && audioContext.state === 'running' && Date.now() - started > 10000) {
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
    clearTimeout(timeout);
    if (recorder?.state === 'recording') recorder.stop();
    stream.getTracks().forEach(track => track.stop());
    audioContext?.close().catch(() => {});
    finish.current = null;
  }
}

export async function listen(backend, signal, partial, finish, transcribing, activity) {
  signal.throwIfAborted();
  if (!backend.transcription) return recognize(signal, partial, finish, activity);
  const audio = await record(signal, finish, activity);
  transcribing();
  const res = await audioRequest('transcribe', audio, audio.type, signal);
  return (await res.json()).text;
}

function playNative(text, signal, voice) {
  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || navigator.language || 'en-US';
    function done(callback, value) {
      utterance.onend = utterance.onerror = null;
      signal.removeEventListener('abort', abort);
      callback(value);
    }
    const abort = () => { done(reject, signal.reason); window.speechSynthesis.cancel(); };
    utterance.onend = () => done(resolve);
    utterance.onerror = () => done(reject, new Error('Speech playback stopped. The written reply is available.'));
    signal.addEventListener('abort', abort, { once: true });
    window.speechSynthesis.speak(utterance);
  });
}

export async function speak(text, backend, signal, preference) {
  signal.throwIfAborted();
  const { engine, voice } = await playbackVoice(backend, preference, signal);
  signal.throwIfAborted();
  if (engine === 'browser') {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) throw new Error('This device has no speech playback available.');
    for (const part of speechChunks(text, 180)) {
      signal.throwIfAborted();
      await playNative(part, signal, voice);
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
