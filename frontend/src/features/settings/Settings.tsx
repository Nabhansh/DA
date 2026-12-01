// Settings feature component

import { Settings2, Check, HardDrive } from 'lucide-react';
import { useSettings } from './useSettings';

export function Settings() {
  const { MODELS, settings, loading, saveSettings, updateSetting } = useSettings();

  return (
    <section className='form-panel settings-panel'>
      <div className='panel-heading'>
        <div className='panel-icon'>
          <Settings2 size={20} />
        </div>
        <div>
          <div className='eyebrow'>PREFERENCES</div>
          <h2>Application settings</h2>
          <p>Choose the defaults used for new local transcription jobs.</p>
        </div>
      </div>
      <label className='field-label' htmlFor='settings-model'>
        DEFAULT WHISPER MODEL
      </label>
      <select
        id='settings-model'
        className='text-input'
        value={settings.model}
        onChange={(event) => updateSetting('model', event.target.value)}
      >
        {MODELS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <label className='field-label' htmlFor='settings-device'>
        DEFAULT COMPUTE DEVICE
      </label>
      <select
        id='settings-device'
        className='text-input'
        value={settings.device}
        onChange={(event) => updateSetting('device', event.target.value)}
      >
        <option value='auto'>Auto detect</option>
        <option value='cpu'>CPU</option>
        <option value='cuda'>NVIDIA CUDA</option>
      </select>
      <label className='field-label' htmlFor='settings-download'>
        AUDIO DOWNLOAD DIRECTORY
      </label>
      <input
        id='settings-download'
        className='text-input'
        value={settings.download_dir}
        onChange={(event) => updateSetting('download_dir', event.target.value)}
      />
      <button
        className='button button-primary settings-save'
        onClick={() => saveSettings(settings)}
        disabled={loading}
      >
        <Check size={16} /> {loading ? 'Saving…' : 'Save preferences'}
      </button>
      <div className='settings-note'>
        <HardDrive size={16} />
        <p>
          Database, transcript text, and indexes are stored in <code>backend/data/</code>.
          Downloaded audio is stored separately under the configured audio directory.
        </p>
      </div>
    </section>
  );
}
