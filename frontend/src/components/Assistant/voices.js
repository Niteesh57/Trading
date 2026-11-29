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

export function christopherVoice(voices) {
  return voices.find(v => {
    const name = (v.name + ' ' + v.voiceURI).toLowerCase();
    return /^en(?:-|$)/i.test(v.lang || '') && name.includes('christopher') &&
      ((name.includes('microsoft') && name.includes('online') && name.includes('natural')) || name.includes('en-us-christopherneural'));
  });
}

export function christopherProvider(voices = []) {
  return voices.find(id => /^(?:microsoft[ /-])?en-us-christopherneural$/i.test(id));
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
  if (choice.engine !== 'provider' && window.speechSynthesis && window.SpeechSynthesisUtterance) {
    const synth = window.speechSynthesis;
    if (!deviceVoices().length && synth.getVoices && synth.addEventListener) await waitForDeviceVoices(synth, signal);
    signal.throwIfAborted();
    const devices = deviceVoices();
    const voice = choice.engine === 'browser' && devices.find(v => (v.voiceURI || v.name) === choice.id && (!choice.lang || choice.lang === v.lang));
    const preferred = voice || christopherVoice(devices);
    if (preferred || choice.engine === 'browser') return { engine: 'browser', voice: preferred };
  }
  if (backend.speech) {
    const voices = backend.voices || [];
    const voice = choice.engine === 'provider' && voices.includes(choice.id) ? choice.id : christopherProvider(voices) || voices[0];
    return { engine: 'provider', voice };
  }
  return { engine: 'browser' };
}

// Keep the original evidence in the transcript and give speech engines a natural reading.
export function speechText(text) {
  // Filing dates are calendar dates. Keep the feed's date even when the listener is in another time zone.
  return text.replace(/\b(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d| UTC)?)?\b/g,
    (raw, year, month, day, hour, minute, second, zone) => {
      const date = new Date(Date.UTC(+year, +month - 1, +day));
      if (date.getUTCMonth() !== +month - 1 || date.getUTCDate() !== +day) return raw;
      const label = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      if (!hour || (+hour === 0 && +minute === 0 && !Number(second))) return label;
      const clock = (Number(hour) % 12 || 12) + (+minute ? ':' + minute : '') + (Number(hour) < 12 ? ' AM' : ' PM');
      return label + ' at ' + clock + (zone ? ' ' + (zone.trim() === 'Z' ? 'UTC' : zone.trim()) : '');
    }).replace(/\b(\d{1,3}(?:,\d{3}){2,})\s+shares\b/g, (_, n) =>
      new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 2 })
        .format(Number(n.replaceAll(',', ''))) + ' shares')
    .replace(/(\d(?:[\d,.]*\d)?)\s+([TBMK])\b/g, (_, n, unit) => n + ' ' + ({T:'trillion', B:'billion', M:'million', K:'thousand'})[unit])
    .replace(/(\d+)\.(\d*?)0+\b(?!\.\d)/g, (_, whole, fraction) => fraction ? whole + '.' + fraction : whole);
}

// Preserve sentence boundaries when an engine needs several utterances for a long answer.
export function speechChunks(text, limit) {
  text = speechText(text);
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
