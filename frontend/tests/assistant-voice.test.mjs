import test from 'node:test';
import assert from 'node:assert/strict';
import { automaticVoice, browserChoice, playbackVoice, speechChunks, voiceKey } from '../src/components/Assistant/voices.js';
import { dividendYieldRatio, fmtRatioPct } from '../src/components/Tabs/parts/format.js';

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
