import { type CaptionSettings, type CaptionStyle, captionStyleSchema } from '@brainrot-lab/shared';
import { RadioGroup } from 'radix-ui';
import { ColorField } from '@/components/ui/color-field';
import { Segmented, SliderField, SwitchRow } from '@/components/ui/controls';
import { plural } from '@/lib/format';
import { Caption } from '../stage/caption';
import type { StylePanelProps } from './types';

const STYLE_LABELS: Record<CaptionStyle, string> = {
  highlight: 'Highlight',
  karaoke: 'Karaoke',
  pop: 'Pop',
  boxed: 'Boxed',
  comic: 'Comic',
  minimal: 'Minimal',
  none: 'No captions',
};

/** The samples sit in short, wide tiles, so they need more than life size to read. */
const SAMPLE_SCALE: Record<CaptionStyle, number> = {
  highlight: 3.3,
  karaoke: 3.4,
  pop: 2.4,
  boxed: 3.6,
  comic: 3.2,
  minimal: 4.2,
  none: 1,
};

const ACCENTS = ['#FFC629', '#FF5A4E', '#3DDC84', '#4CC9F0', '#FF7AC6', '#FFFFFF'] as const;

const SAMPLE = [
  { word: 'wait', start: 0, end: 1, glued: false },
  { word: 'what?', start: 1, end: 2, glued: false },
];

export function CaptionsPanel({ video, onChange }: StylePanelProps) {
  const { captions } = video;
  const set = (patch: Partial<CaptionSettings>) =>
    onChange({ captions: { ...captions, ...patch } }, `captions-${Object.keys(patch).join()}`);
  const off = captions.style === 'none';

  return (
    <div className="flex flex-col gap-6">
      <RadioGroup.Root
        aria-label="Caption style"
        value={captions.style}
        onValueChange={(style) => set({ style: captionStyleSchema.parse(style) })}
        className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3"
      >
        {captionStyleSchema.options.map((style) => (
          <RadioGroup.Item key={style} value={style} className="group rounded-lg text-left">
            <span
              className="flex h-16 items-center justify-center overflow-hidden rounded-lg bg-sunken group-data-[state=checked]:outline-3 group-data-[state=checked]:outline-ink group-data-[state=checked]:outline-offset-2"
              style={{ containerType: 'size' }}
            >
              <Caption
                words={SAMPLE}
                active={1}
                animate={false}
                maxWidth={0.94}
                settings={{
                  ...captions,
                  style,
                  wordsPerGroup: 2,
                  scale: SAMPLE_SCALE[style],
                }}
              />
              {style === 'none' && <span className="h-0.5 w-8 rounded-full bg-white/60" />}
            </span>
            <span className="mt-1.5 block text-ink-soft text-sm group-data-[state=checked]:font-semibold group-data-[state=checked]:text-ink">
              {STYLE_LABELS[style]}
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {!off && (
        <>
          <Segmented
            label="Position"
            value={captions.position}
            onChange={(position) => set({ position })}
            options={[
              { value: 'top', label: 'Top' },
              { value: 'middle', label: 'Middle' },
              { value: 'bottom', label: 'Bottom' },
            ]}
          />
          {captions.style !== 'minimal' && (
            <ColorField
              label="Active word colour"
              value={captions.accent}
              swatches={ACCENTS}
              onChange={(accent) => set({ accent })}
            />
          )}
          <SliderField
            label="Size"
            value={captions.scale}
            min={0.6}
            max={1.6}
            step={0.05}
            format={(value) => `${Math.round(value * 100)}%`}
            onChange={(scale) => set({ scale })}
            onCommit={(scale) => set({ scale })}
          />
          {captions.style !== 'pop' && (
            <SliderField
              label="Words at a time"
              value={captions.wordsPerGroup}
              min={1}
              max={7}
              step={1}
              format={(value) => plural(value, 'word')}
              onChange={(wordsPerGroup) => set({ wordsPerGroup })}
              onCommit={(wordsPerGroup) => set({ wordsPerGroup })}
            />
          )}
          <SwitchRow
            label="All capitals"
            checked={captions.uppercase}
            onChange={(uppercase) => set({ uppercase })}
          />
        </>
      )}
    </div>
  );
}
