'use client';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { SoundName } from '@/services/AudioManager';
import { ComfortSettings } from './ComfortSettings';

const TESTS: Array<{ sound: SoundName; label: string }> = [
  { sound: 'coin', label: 'Coin' },
  { sound: 'jump', label: 'Jump' },
  { sound: 'powerup', label: 'Power-up' },
  { sound: 'explosion', label: 'Boom' },
  { sound: 'success', label: 'Success' },
];

function Slider({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-ink">{label}</span>
        <span className="tabular font-mono text-ink-muted">
          {Math.round(value * 100)}%
        </span>
      </div>
      <input
        data-testid={id}
        aria-label={label}
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className="h-7 w-full cursor-pointer accent-brand"
      />
    </div>
  );
}

/** Volume, sound on/off and comfort choices: what most players came for. */
export function VolumePanel({
  master,
  effects,
  music,
  muted,
  onMaster,
  onEffects,
  onMusic,
  onToggleMute,
  onTest,
}: {
  master: number;
  effects: number;
  music: number;
  muted: boolean;
  onMaster: (value: number) => void;
  onEffects: (value: number) => void;
  onMusic: (value: number) => void;
  onToggleMute: () => void;
  onTest: (sound: SoundName) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between rounded-control bg-surface-2 px-3 py-2">
        <span className="text-sm font-semibold text-ink">Sound</span>
        <button
          type="button"
          role="switch"
          aria-checked={!muted}
          aria-label="Sound"
          data-testid="mute-toggle"
          onClick={onToggleMute}
          className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
            muted ? 'bg-surface-3' : 'bg-brand'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
              muted ? 'translate-x-1' : 'translate-x-6'
            }`}
          />
        </button>
      </div>

      <Slider
        id="master-volume-slider"
        label="Master volume"
        value={master}
        onChange={onMaster}
      />
      <Slider
        id="sfx-volume-slider"
        label="Sound effects volume"
        value={effects}
        onChange={onEffects}
      />
      <Slider
        id="music-volume-slider"
        label="Background music volume"
        value={music}
        onChange={onMusic}
      />

      <section
        aria-labelledby="comfort-heading"
        className="border-t border-line pt-3"
      >
        <h4
          id="comfort-heading"
          className="flex items-baseline gap-2 text-sm font-semibold text-ink"
        >
          Comfort
          <span className="text-xs font-normal text-ink-faint">
            Applies to every game
          </span>
        </h4>
        <div className="mt-1">
          <ComfortSettings />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="flex items-center gap-1.5 text-xs text-ink-faint">
          <Icon name="audio" size={14} />
          Try a sound
        </span>
        {TESTS.map(({ sound, label }) => (
          <Button
            key={sound}
            size="sm"
            variant="secondary"
            onClick={() => onTest(sound)}
          >
            {label}
          </Button>
        ))}
      </div>
    </div>
  );
}
