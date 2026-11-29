import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { automaticVoice, browserChoice, deviceVoices, voiceKey } from './voices';

const preview = 'Here is your market briefing. I’ll start with what matters and explain what the numbers mean.';

export default function VoiceSettings({ backend, voice, onSave, onBack }) {
  const id = useId();
  const [devices, setDevices] = useState(deviceVoices);
  const [choice, setChoice] = useState(backend.preference || automaticVoice);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const request = useRef(null);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const update = () => setDevices(deviceVoices());
    synth?.addEventListener?.('voiceschanged', update);
    update();
    return () => {
      synth?.removeEventListener?.('voiceschanged', update);
      request.current?.abort();
    };
  }, []);

  const preferredLanguage = (navigator.language || '').split('-')[0];
  const options = new Map([[voiceKey(automaticVoice), automaticVoice]]);
  const local = [...devices].sort((a, b) =>
    Number(b.lang?.startsWith(preferredLanguage)) - Number(a.lang?.startsWith(preferredLanguage)) ||
    (a.lang || '').localeCompare(b.lang || '') || a.name.localeCompare(b.name));
  const option = (v, label) => {
    const key = voiceKey(v);
    if (options.has(key)) return null;
    options.set(key, v);
    return <option key={key} value={key}>{label}</option>;
  };
  const nativeOptions = local.map(v => option(browserChoice(v), v.name + (v.lang ? ' (' + v.lang + ')' : '')));
  const providerOptions = (backend.voices || []).map(id => option({ engine: 'provider', id }, id));
  const selected = voiceKey(choice);
  const available = options.has(selected);
  const playing = voice.phase === 'Speaking';
  const unchanged = selected === voiceKey(backend.preference || automaticVoice);

  function change(key) {
    if (playing) voice.stop();
    setChoice(options.get(key));
    setError('');
    setNotice('');
  }
  async function save() {
    if (request.current || !available) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError('');
    try {
      await onSave(choice, controller.signal);
      if (!controller.signal.aborted) setNotice('Voice saved to your account.');
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) setSaving(false);
      request.current = null;
    }
  }

  return (
    <section aria-label="Voice settings" className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      <Button size="xs" variant="ghost" onClick={onBack}><ArrowLeft /> Back to conversation</Button>
      <div className="space-y-2">
        <label htmlFor={id} className="block text-sm font-semibold">Reply voice</label>
        <select id={id} value={selected} onChange={e => change(e.target.value)} disabled={saving}
          className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <option value={voiceKey(automaticVoice)}>Automatic ({backend.speech ? 'provider default' : 'device default'})</option>
          {nativeOptions.length > 0 && <optgroup label="Device voices">{nativeOptions}</optgroup>}
          {providerOptions.length > 0 && <optgroup label="Speech provider">{providerOptions}</optgroup>}
          {!available && <option value={selected} disabled>{choice.id} (unavailable here)</option>}
        </select>
        {!available ? <p className="text-xs text-muted-foreground">Your saved voice is unavailable here. Playback uses the available default.</p> :
          !local.length && !providerOptions.length && <p className="text-xs text-muted-foreground">{voice.support.output
            ? 'This browser currently offers its default voice.' : 'Speech playback is unavailable on this device.'}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!voice.support.output || !available} onClick={() => playing ? voice.stop() : voice.start('play', preview, choice)}>
          {playing ? <Square /> : <Play />}{playing ? 'Stop preview' : 'Preview voice'}
        </Button>
        <Button size="sm" disabled={unchanged || !available || saving} onClick={save}>{saving ? 'Saving…' : 'Save voice'}</Button>
      </div>
      {(error || voice.error) && <p role="alert" className="text-xs text-destructive">{error || voice.error}</p>}
      {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
    </section>
  );
}
