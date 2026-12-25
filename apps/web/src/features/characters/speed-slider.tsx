import type { VoiceRef } from '@brainrot-lab/shared';
import { SliderField } from '@/components/ui/controls';

export function SpeedSlider({
  voice,
  onChange,
}: {
  voice: VoiceRef;
  onChange: (voice: VoiceRef) => void;
}) {
  return (
    <SliderField
      label="Speed"
      value={voice.speed}
      min={0.5}
      max={2}
      step={0.05}
      format={(speed) => `${speed.toFixed(2)}×`}
      onCommit={(speed) => onChange({ ...voice, speed })}
    />
  );
}
