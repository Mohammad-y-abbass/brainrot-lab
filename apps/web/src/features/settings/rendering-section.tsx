import { type AppSettings, appSettingsSchema } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Segmented, SliderField } from '@/components/ui/controls';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { Field, Select } from '@/components/ui/field';
import { plural, QUALITY_INFO } from '@/lib/format';
import { queries } from '@/lib/queries';
import { SettingsSection } from './section';
import { useSettings } from './use-settings';

type Encoding = AppSettings['hardwareEncoding'];

const ENCODINGS: Record<Encoding, string> = {
  off: 'Off, use the processor',
  auto: 'Automatic',
  nvenc: 'NVIDIA (NVENC)',
  qsv: 'Intel (Quick Sync)',
  vaapi: 'AMD or Intel on Linux (VAAPI)',
  videotoolbox: 'Apple (VideoToolbox)',
};

const KEEP_DAYS = [0, 1, 7, 14, 30, 90, 365];

export function RenderingSection() {
  const { settings, error, refetch, save } = useSettings();
  const { data: status } = useQuery(queries.status());
  const keepDays = settings?.keepRendersDays ?? 0;
  const keepOptions = KEEP_DAYS.includes(keepDays)
    ? KEEP_DAYS
    : [...KEEP_DAYS, keepDays].sort((a, b) => a - b);
  const found = (encoding: Encoding) =>
    encoding === 'off' ||
    encoding === 'auto' ||
    status?.encoders.some((encoder) => encoder.includes(encoding));

  return (
    <SettingsSection
      title="Rendering"
      intro="How videos are made on the server, and how long they stay."
    >
      {error && !settings && <LoadError what="your settings" error={error} onRetry={refetch} />}
      {!settings && !error && <Skeleton className="h-64" />}
      {settings && (
        <>
          <div>
            <Segmented
              label="Usual quality"
              value={settings.defaultQuality}
              onChange={(defaultQuality) => save({ defaultQuality })}
              options={[
                { value: 'draft', label: QUALITY_INFO.draft.label },
                { value: 'standard', label: QUALITY_INFO.standard.label },
                { value: 'high', label: QUALITY_INFO.high.label },
              ]}
            />
            <p className="mt-1.5 text-ink-faint text-sm">
              {QUALITY_INFO[settings.defaultQuality].hint}
            </p>
          </div>
          <SliderField
            label="Renders at the same time"
            value={settings.concurrentRenders}
            min={1}
            max={4}
            step={1}
            format={(value) => plural(value, 'render')}
            onCommit={(concurrentRenders) => save({ concurrentRenders })}
            hint="More than one needs a strong processor."
          />
          <Field
            label="Hardware encoding"
            hint="Uses the graphics card to make videos faster. Turn it off if renders fail."
          >
            <Select
              value={settings.hardwareEncoding}
              onChange={(event) =>
                save({
                  hardwareEncoding: appSettingsSchema.shape.hardwareEncoding.parse(
                    event.target.value,
                  ),
                })
              }
            >
              {(Object.keys(ENCODINGS) as Encoding[]).map((encoding) => (
                <option key={encoding} value={encoding}>
                  {ENCODINGS[encoding]}
                  {status && !found(encoding) ? ', not found on this server' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Keep finished videos"
            hint="Older videos are deleted from the server. Projects are always kept."
          >
            <Select
              value={keepDays}
              onChange={(event) => save({ keepRendersDays: Number(event.target.value) })}
            >
              {keepOptions.map((days) => (
                <option key={days} value={days}>
                  {days === 0 ? 'Forever' : plural(days, 'day')}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </SettingsSection>
  );
}
