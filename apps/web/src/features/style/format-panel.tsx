import { FORMATS, formatSchema } from '@brainrot-lab/shared';
import { RadioGroup } from 'radix-ui';
import { SliderField } from '@/components/ui/controls';
import type { StylePanelProps } from './types';

const USES = {
  vertical: 'TikTok, Reels, Shorts',
  square: 'Feed posts',
  wide: 'YouTube, presentations',
} as const;

export function FormatPanel({ video, onChange }: StylePanelProps) {
  return (
    <div className="flex flex-col gap-6">
      <RadioGroup.Root
        aria-label="Video format"
        value={video.format}
        onValueChange={(value) => onChange({ format: formatSchema.parse(value) })}
        className="flex flex-col"
      >
        {formatSchema.options.map((format) => {
          const { width, height, label, ratio } = FORMATS[format];
          return (
            <RadioGroup.Item
              key={format}
              value={format}
              className="group flex items-center gap-4 rounded-xl px-3 py-2.5 text-left hover:bg-sunken data-[state=checked]:bg-sunken"
            >
              <span className="grid size-11 shrink-0 place-items-center">
                <span
                  className="rounded-[4px] border-2 border-line-strong group-data-[state=checked]:border-ink group-data-[state=checked]:bg-accent"
                  style={{
                    aspectRatio: `${width} / ${height}`,
                    [width > height ? 'width' : 'height']: 40,
                  }}
                />
              </span>
              <span>
                <span className="block font-semibold">
                  {label} <span className="font-normal text-ink-soft">{ratio}</span>
                </span>
                <span className="block text-ink-faint text-sm">{USES[format]}</span>
              </span>
            </RadioGroup.Item>
          );
        })}
      </RadioGroup.Root>
      <SliderField
        label="Pause between lines"
        value={video.lineGap}
        min={0}
        max={2}
        step={0.05}
        format={(value) => `${value.toFixed(2)} s`}
        onChange={(lineGap) => onChange({ lineGap }, 'lineGap')}
        onCommit={(lineGap) => onChange({ lineGap }, 'lineGap')}
      />
    </div>
  );
}
