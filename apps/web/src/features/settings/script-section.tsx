import type { AppSettings } from '@brainrot-lab/shared';
import { SliderField } from '@/components/ui/controls';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { LanguageInput, languageError } from '../brief/brief-options';
import { SettingsSection } from './section';
import { useDebouncedSettings } from './use-debounced-settings';
import { useSettings } from './use-settings';

export function ScriptSection() {
  const { settings, error, refetch } = useSettings();
  return (
    <SettingsSection title="Writing" intro="Applies to everything the AI writes for you.">
      {error && !settings && <LoadError what="your settings" error={error} onRetry={refetch} />}
      {!settings && !error && <Skeleton className="h-64" />}
      {settings && <WritingForm initial={settings} />}
    </SettingsSection>
  );
}

function creativity(value: number): string {
  if (value < 0.5) return 'Predictable';
  if (value < 1.1) return 'Balanced';
  if (value < 1.5) return 'Surprising';
  return 'Chaotic';
}

function WritingForm({ initial }: { initial: AppSettings }) {
  const { save } = useSettings();
  const [houseStyle, setHouseStyle] = useDebouncedSettings(initial.houseStyle, (value) => ({
    houseStyle: value,
  }));
  const [language, setLanguage] = useDebouncedSettings(initial.language, (value) =>
    value.trim().length >= 2 ? { language: value.trim() } : {},
  );
  return (
    <>
      <Field label="Language for new videos" error={languageError(language)} className="max-w-xs">
        <LanguageInput value={language} onChange={(value) => setLanguage(() => value)} />
      </Field>
      <Field
        label="House style"
        hint="Rules the AI follows every time, such as words to avoid or how each video should end."
      >
        <Textarea
          rows={6}
          maxLength={4000}
          value={houseStyle}
          placeholder="No swearing. Open with a question. Keep lines under 15 words."
          onChange={(event) => setHouseStyle(() => event.target.value)}
        />
      </Field>
      <SliderField
        label="Creativity"
        value={initial.temperature}
        min={0}
        max={2}
        step={0.1}
        format={(value) => `${creativity(value)} (${value.toFixed(1)})`}
        onCommit={(temperature) => save({ temperature })}
        hint="Higher values take more risks. Very high ones can stop making sense."
      />
    </>
  );
}
