export const automaticVoice = { engine: 'auto' };

export function deviceVoices() {
  return window.speechSynthesis?.getVoices?.() || [];
}

export function voiceKey(choice = automaticVoice) {
  return JSON.stringify([choice.engine, choice.id || '', choice.lang || '']);
}

export function browserChoice(voice) {
  return { engine: 'browser', id: voice.voiceURI || voice.name, lang: voice.lang || '' };
}

// Some browsers publish installed voices asynchronously on the first playback after a reload.
function waitForDeviceVoices(synth, signal) {
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', changed);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const changed = () => { if (deviceVoices().length) finish(); };
    const timer = setTimeout(finish, 800);
    synth.addEventListener('voiceschanged', changed);
    signal.addEventListener('abort', finish, { once: true });
    if (signal.aborted) finish();
    else changed();
  });
}

export async function playbackVoice(backend, choice = backend.preference || automaticVoice, signal) {
  if (choice.engine === 'browser' && window.speechSynthesis && window.SpeechSynthesisUtterance) {
    const synth = window.speechSynthesis;
    if (!deviceVoices().length && synth.getVoices && synth.addEventListener) await waitForDeviceVoices(synth, signal);
    signal.throwIfAborted();
    const voice = deviceVoices().find(v => (v.voiceURI || v.name) === choice.id && (!choice.lang || choice.lang === v.lang));
    return { engine: 'browser', voice };
  }
  if (backend.speech) {
    const voices = backend.voices || [];
    const voice = choice.engine === 'provider' && voices.includes(choice.id) ? choice.id : voices[0];
    return { engine: 'provider', voice };
  }
  return { engine: 'browser' };
}

// Preserve sentence boundaries when an engine needs several utterances for a long answer.
export function speechChunks(text, limit) {
  const sentences = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text), s => s.segment.trim())
    : text.trim().split(/(?<=[.?!])\s+/);
  const chunks = [];
  for (const sentence of sentences) {
    if (!sentence) continue;
    if (chunks.length && chunks.at(-1).length + sentence.length + 1 <= limit) {
      chunks[chunks.length - 1] += ' ' + sentence;
      continue;
    }
    let rest = sentence;
    while (rest.length > limit) {
      const space = rest.lastIndexOf(' ', limit);
      const at = space > 0 ? space : limit;
      chunks.push(rest.slice(0, at));
      rest = rest.slice(at).trimStart();
    }
    if (rest) chunks.push(rest);
  }
  return chunks;
}
