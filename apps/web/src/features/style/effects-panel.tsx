import type { EffectSettings } from '@brainrot-lab/shared';
import { SwitchRow } from '@/components/ui/controls';
import type { StylePanelProps } from './types';

const EFFECTS: { key: keyof EffectSettings; label: string; hint: string }[] = [
  { key: 'punchZoom', label: 'Punch zoom', hint: 'Zooms in on the opening line and punchlines.' },
  { key: 'shake', label: 'Shake', hint: 'Shakes the picture on punchlines.' },
  { key: 'talkingMotion', label: 'Talking motion', hint: 'Characters move while they speak.' },
  { key: 'vignette', label: 'Vignette', hint: 'Darkens the edges of the picture.' },
  { key: 'progressBar', label: 'Progress bar', hint: 'Shows how much of the video is left.' },
];

export function EffectsPanel({ video, onChange }: StylePanelProps) {
  const { effects } = video;
  return (
    <div className="divide-y">
      {EFFECTS.map(({ key, label, hint }) => (
        <SwitchRow
          key={key}
          label={label}
          hint={hint}
          checked={effects[key]}
          onChange={(value) => onChange({ effects: { ...effects, [key]: value } })}
        />
      ))}
    </div>
  );
}
