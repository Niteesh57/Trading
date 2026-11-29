import { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, AudioLines, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { automaticVoice, browserChoice, christopherProvider, christopherVoice, deviceVoices, voiceKey } from './voices';

const preview = 'Here is your market briefing. I’ll start with what matters and explain what the numbers mean.';

function deviceLabel(v) {
  let language = v.lang;
  try { language = new Intl.DisplayNames(['en'], { type: 'language' }).of(v.lang) || language; } catch { /* Use the supplied locale. */ }
  const natural = /\bonline\s*\(natural\)/i.test(v.name);
  const name = natural ? v.name.replace(/\s+online\s*\(natural\).*$/i, '') : v.name;
  return { name, detail: [natural && 'Online (Natural)', language].filter(Boolean).join(' · ') };
}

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
  const local = [...devices].sort((a, b) =>
    Number(b.lang?.startsWith(preferredLanguage)) - Number(a.lang?.startsWith(preferredLanguage)) ||
    (a.lang || '').localeCompare(b.lang || '') || a.name.localeCompare(b.name));
  const preferred = christopherVoice(local);
  const provider = christopherProvider(backend.voices);
  const defaultLabel = preferred ? deviceLabel(preferred) : provider ? { name: 'Microsoft Christopher', detail: 'Online (Natural) · English (United States)' }
    : { name: 'Automatic', detail: backend.speech ? 'Speech provider default' : 'Device default' };
  const options = new Map();
  function add(value, group, label) {
    const key = voiceKey(value);
    if (!options.has(key)) options.set(key, { key, value, group, ...label });
  }
  add(automaticVoice, 'Default', defaultLabel);
  const preferredKey = preferred ? voiceKey(browserChoice(preferred)) : provider ? voiceKey({ engine: 'provider', id: provider }) : '';
  for (const v of local) if (v !== preferred) add(browserChoice(v), 'Device voices', deviceLabel(v));
  for (const id of backend.voices || []) {
    if (!preferred && id === provider) continue;
    add({ engine: 'provider', id }, 'Speech provider', { name: id });
  }
  const displayKey = value => voiceKey(value) === preferredKey ? voiceKey(automaticVoice) : voiceKey(value);
  const selected = displayKey(choice);
  const item = options.get(selected);
  const available = Boolean(item);
  const playing = voice.phase === 'Speaking';
  const unchanged = selected === displayKey(backend.preference || automaticVoice);

  function change(key) {
    if (playing) voice.stop();
    setChoice(options.get(key).value);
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
        <Select value={selected} onValueChange={change} disabled={saving}>
          <SelectTrigger id={id} aria-label="Reply voice" className="w-full min-w-0 rounded-xl px-3 data-[size=default]:h-14">
            <span className="flex min-w-0 items-center gap-3 text-left">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><AudioLines /></span>
              <SelectValue><span className="block truncate font-medium">{item?.name || choice.id}</span>
                <span className="block truncate text-xs text-muted-foreground">{item?.detail || (available ? 'Speech provider' : 'Unavailable on this device')}</span>
              </SelectValue>
            </span>
          </SelectTrigger>
          <SelectContent align="start" collisionPadding={12} className="max-h-[min(22rem,var(--radix-select-content-available-height))] w-(--radix-select-trigger-width) bg-popover">
            {['Default', 'Device voices', 'Speech provider'].map(group => {
              const rows = [...options.values()].filter(o => o.group === group);
              return rows.length > 0 && <SelectGroup key={group}>
                <SelectLabel>{group}</SelectLabel>
                {rows.map(o => <SelectItem key={o.key} value={o.key} textValue={[o.name, o.detail].filter(Boolean).join(' ')}
                  className="py-2 focus:bg-accent focus:text-accent-foreground">
                  <span className="block break-words font-medium">{o.name}</span>
                  {o.detail && <span className="block text-xs text-muted-foreground">{o.detail}</span>}
                </SelectItem>)}
              </SelectGroup>;
            })}
          </SelectContent>
        </Select>
        {!available ? <p className="text-xs text-muted-foreground">Your saved voice is unavailable here. Playback uses the available default.</p> :
          !preferred && !provider && choice.engine === 'auto' && <p className="text-xs text-muted-foreground">{voice.support.output
            ? 'Christopher Online (Natural) is unavailable here. Using the available default.' : 'Speech playback is unavailable on this device.'}</p>}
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
