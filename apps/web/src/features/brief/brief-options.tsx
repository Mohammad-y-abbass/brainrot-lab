import { type Brief, toneSchema } from '@brainrot-lab/shared';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { DURATIONS, LANGUAGES, plural, TONE_LABELS } from '@/lib/format';

interface BriefOptionsProps {
  brief: Brief;
  onChange: (patch: Partial<Brief>) => void;
}

/** Says what to do about a language that is missing or too short to be one. */
export function languageError(language: string): string | undefined {
  return language.trim().length < 2 ? 'Type a language, such as English.' : undefined;
}

export function durationLabel(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  if (seconds % 60 === 0) return plural(seconds / 60, 'minute');
  return `${seconds} seconds`;
}

export function BriefOptions({ brief, onChange }: BriefOptionsProps) {
  const durations = DURATIONS.some((value) => value === brief.duration)
    ? DURATIONS
    : [...DURATIONS, brief.duration].sort((a, b) => a - b);
  return (
    <>
      <Field label="Tone">
        <Select
          value={brief.tone}
          onChange={(event) => onChange({ tone: toneSchema.parse(event.target.value) })}
        >
          {toneSchema.options.map((tone) => (
            <option key={tone} value={tone}>
              {TONE_LABELS[tone]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Length">
        <Select
          value={brief.duration}
          onChange={(event) => onChange({ duration: Number(event.target.value) })}
        >
          {durations.map((seconds) => (
            <option key={seconds} value={seconds}>
              {durationLabel(seconds)}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Language" error={languageError(brief.language)}>
        <LanguageInput value={brief.language} onChange={(language) => onChange({ language })} />
      </Field>
    </>
  );
}

/** Suggests common languages and accepts any other. */
export function LanguageInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (language: string) => void;
}) {
  return (
    <>
      <Input
        list="languages"
        value={value}
        maxLength={40}
        onChange={(event) => onChange(event.target.value)}
      />
      <datalist id="languages">
        {LANGUAGES.map((language) => (
          <option key={language} value={language} />
        ))}
      </datalist>
    </>
  );
}

export function SourceField({ brief, onChange }: BriefOptionsProps) {
  return (
    <Field
      label="Source text"
      hint="Paste an article, notes or a thread. The script will stick to what it says."
    >
      <Textarea
        rows={5}
        maxLength={40_000}
        value={brief.source}
        onChange={(event) => onChange({ source: event.target.value })}
      />
    </Field>
  );
}
