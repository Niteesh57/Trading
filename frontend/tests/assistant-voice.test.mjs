import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticVoice, browserChoice, playbackVoice, speechChunks, voiceKey } from '../src/components/Assistant/voices.js';
import { dividendYieldRatio, fmtRatioPct } from '../src/components/Tabs/parts/format.js';
import { recognize, SPEECH_PAUSE_MS } from '../src/components/Assistant/recognition.js';

function speechDevice(t, voices) {
  const synth = new EventTarget();
  synth.getVoices = () => voices;
  const original = globalThis.window;
  globalThis.window = { speechSynthesis: synth, SpeechSynthesisUtterance: class {} };
  t.after(() => { if (original) globalThis.window = original; else delete globalThis.window; });
  return synth;
}

test('the saved voice can arrive asynchronously after a reload', async t => {
  const voices = [];
  const synth = speechDevice(t, voices);
  const wanted = { voiceURI: 'fixture:GB', name: 'Example', lang: 'en-GB' };
  const choice = browserChoice(wanted);
  const pending = playbackVoice({ preference: choice, speech: true }, undefined, new AbortController().signal);
  voices.push({ ...wanted, lang: 'en-AU' }, wanted);
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal((await pending).voice, wanted);
  assert.notEqual(voiceKey(choice), voiceKey(browserChoice(voices[0])));
});

test('a cancelled preview never waits for or plays a late voice', async t => {
  speechDevice(t, []);
  const controller = new AbortController();
  const pending = playbackVoice({}, { engine: 'browser', id: 'missing', lang: 'en-GB' }, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('a missing voice falls back and a preview can override the account choice', async t => {
  speechDevice(t, [{ name: 'Device default', voiceURI: 'fixture:default', lang: 'en-US' }]);
  const backend = { speech: true, voices: ['provider-a', 'provider-b'], preference: { engine: 'provider', id: 'provider-b' } };
  const signal = new AbortController().signal;
  assert.deepEqual(await playbackVoice(backend, undefined, signal), { engine: 'provider', voice: 'provider-b' });
  assert.deepEqual(await playbackVoice(backend, automaticVoice, signal), { engine: 'provider', voice: 'provider-a' });
  assert.deepEqual(await playbackVoice(backend, { engine: 'provider', id: 'gone' }, signal), { engine: 'provider', voice: 'provider-a' });
  assert.deepEqual(await playbackVoice(backend, { engine: 'browser', id: 'gone' }, signal), { engine: 'browser', voice: undefined });
  assert.deepEqual(await playbackVoice({ speech: false }, automaticVoice, signal), { engine: 'browser' });
});

test('speech chunks keep the complete sentences and their decimal values', () => {
  const text = 'The page quotes NVIDIA at $150.49. The share price is nearly flat. The market closes at 4 p.m. Eastern.';
  const chunks = speechChunks(text, 46);
  assert.equal(chunks.join(' '), text);
  assert.ok(chunks.every(c => c.length <= 46));
  assert.equal(chunks[0], 'The page quotes NVIDIA at $150.49.');
});

test('the displayed annual dividend and quote give a yield of 0.66 percent', () => {
  assert.equal(fmtRatioPct(dividendYieldRatio({ currentPrice: 150.49, dividendRate: 1, dividendYield: .66 })), '0.66%');
  assert.equal(fmtRatioPct(dividendYieldRatio({ currentPrice: 140, dividendRate: 0 })), '0.00%');
  assert.equal(dividendYieldRatio({ dividendYield: .003 }), .003);
  assert.equal(dividendYieldRatio({}), null);
});
test('Christopher Online Natural is the default ahead of provider and generic Christopher voices', async t => {
  const local = { name: 'Microsoft Christopher', voiceURI: 'other', lang: 'en-US' };
  const preferred = { name: 'Microsoft Christopher Online (Natural) - English (United States)', voiceURI: 'christopher', lang: 'en-US' };
  speechDevice(t, [local, preferred]);
  const config = { speech: true, voices: ['alloy', 'en-US-ChristopherNeural'] };
  const signal = new AbortController().signal;
  assert.equal((await playbackVoice(config, automaticVoice, signal)).voice, preferred);
  assert.equal((await playbackVoice(config, browserChoice(local), signal)).voice, local);
  window.speechSynthesis.getVoices = () => [local];
  assert.equal((await playbackVoice(config, automaticVoice, signal)).voice, 'en-US-ChristopherNeural');
});

test('two seconds of silence combine revisions and resumed speech across recognition sessions', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let mic, stopped = 0, partial = '';
  class Mic {
    start() { mic = this; }
    stop() { stopped++; this.onend(); }
    abort() {}
  }
  const controller = new AbortController();
  const answer = recognize(Mic, 'en-US', controller.signal, text => { partial = text; }, {}, () => {});
  const result = (text, final) => Object.assign([{ transcript: text }], { isFinal: final });
  mic.onspeechstart();
  mic.onresult({ results: [result('Open go', false)] });
  mic.onresult({ results: [result('Open Google', true)] });
  mic.onend();
  t.mock.timers.tick(1300);
  mic.onspeechstart();
  t.mock.timers.tick(1200);
  assert.equal(stopped, 0);
  mic.onresult({ results: [result('and show', false)] });
  mic.onspeechend();
  mic.onresult({ results: [result('and show analysts', true)] });
  assert.equal(partial, 'Open Google and show analysts');
  t.mock.timers.tick(SPEECH_PAUSE_MS - 1);
  assert.equal(stopped, 0);
  t.mock.timers.tick(1);
  assert.equal(await answer, partial);
  assert.equal(stopped, 1);
});

test('cancelling during the grace period drops the pending turn', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let mic;
  class Mic { start() { mic = this; } stop() { assert.fail('cancelled speech was submitted'); } abort() {} }
  const controller = new AbortController();
  const answer = recognize(Mic, 'en-US', controller.signal, () => {}, {}, () => {});
  mic.onresult({ results: [Object.assign([{ transcript: 'open' }], { isFinal: true })] });
  controller.abort();
  t.mock.timers.tick(3000);
  await assert.rejects(answer, { name: 'AbortError' });
});

test('finishing waits for silence and accepts another phrase in the same continuous result list', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let mic, stopped = 0;
  class Mic { start() { mic = this; } stop() { stopped++; this.onend(); } abort() {} }
  const finish = {};
  const answer = recognize(Mic, 'en-US', new AbortController().signal, () => {}, finish, () => {});
  const result = (text, final) => Object.assign([{ transcript: text }], { isFinal: final });
  const first = result('Show the trend', true);
  mic.onresult({ results: [first] });
  finish.current();
  t.mock.timers.tick(1950);
  mic.onsoundstart();
  mic.onresult({ results: [first, result('for G', false)] });
  t.mock.timers.tick(300);
  assert.equal(stopped, 0);
  mic.onspeechend();
  mic.onresult({ results: [first, result('for Google', true)] });
  t.mock.timers.tick(SPEECH_PAUSE_MS - 1);
  assert.equal(stopped, 0);
  t.mock.timers.tick(1);
  assert.equal(await answer, 'Show the trend for Google');
  assert.equal(stopped, 1);
});
