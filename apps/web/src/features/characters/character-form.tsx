import type { Asset, Character, CharacterInput } from '@brainrot-lab/shared';
import { ChevronDown } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { Segmented, SliderField } from '@/components/ui/controls';
import { Field, Input, Textarea } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { MouthPicture } from './mouth-picture';
import { PictureField } from './picture-field';
import { usePicture } from './use-picture';
import { VoiceField } from './voice-field';

const EMPTY: CharacterInput = {
  name: '',
  persona: '',
  position: 'left',
  scale: 1,
  imageAssetId: null,
  talkingImageAssetId: null,
  voice: null,
  voiceSampleAssetId: null,
};

function toInput(character: Character): CharacterInput {
  const { id, createdAt, updatedAt, imageUrl, talkingImageUrl, voiceSampleUrl, ...input } =
    character;
  return input;
}

/** The character as the form shows it: files that no longer exist count as not chosen. */
function toDraft(character: Character): CharacterInput {
  const input = toInput(character);
  return {
    ...input,
    imageAssetId: character.imageUrl && input.imageAssetId,
    talkingImageAssetId: character.talkingImageUrl && input.talkingImageAssetId,
    voiceSampleAssetId: character.voiceSampleUrl && input.voiceSampleAssetId,
  };
}

/** Only what was changed here, so a voice cloned while the form was open is not put back. */
export function characterPatch(before: Character, draft: CharacterInput): Partial<CharacterInput> {
  const original = toInput(before);
  const keys = (Object.keys(draft) as (keyof CharacterInput)[]).filter(
    (key) => JSON.stringify(draft[key]) !== JSON.stringify(original[key]),
  );
  return Object.fromEntries(keys.map((key) => [key, draft[key]]));
}

export interface CharacterSubmit {
  change: { input: CharacterInput } | { id: string; patch: Partial<CharacterInput> };
  /** Whether there is a new voice sample to clone. */
  hasNewSample: boolean;
}

/** Parts of the form that can still be at work when someone presses save. */
export type WorkPart = 'picture' | 'mouth' | 'sample';

interface CharacterFormProps {
  id: string;
  existing: Character | null;
  /** Where a new character stands, chosen so two in a row face each other. */
  startPosition: CharacterInput['position'];
  error: Error | null;
  onBusy: (part: WorkPart, busy: boolean) => void;
  /** Reports the voice sample uploaded here, so it can be deleted if it ends up unused. */
  onSample: (id: string | null) => void;
  onSubmit: (submit: CharacterSubmit) => void;
}

export function CharacterForm({
  id,
  existing,
  startPosition,
  error,
  onBusy,
  onSample,
  onSubmit,
}: CharacterFormProps) {
  // What the character was when the form opened. Live updates must not move this baseline.
  const [before] = useState(existing);
  const [draft, setDraft] = useState<CharacterInput>(() =>
    existing ? toDraft(existing) : { ...EMPTY, position: startPosition },
  );
  const [saved] = useState(() => ({
    choice: { voice: draft.voice, voiceSampleAssetId: draft.voiceSampleAssetId },
    sampleUrl: before?.voiceSampleUrl ?? null,
  }));
  const [imageUrl, setImageUrl] = useState(existing?.imageUrl ?? null);
  const [newSample, setNewSample] = useState<Asset | null>(null);
  const [consent, setConsent] = useState(false);
  const [checked, setChecked] = useState(false);
  const set = (patch: Partial<CharacterInput>) => setDraft((current) => ({ ...current, ...patch }));

  const chooseImage = (asset: Asset | null) => {
    set({ imageAssetId: asset?.id ?? null });
    setImageUrl(asset?.url ?? null);
  };
  const picture = usePicture(chooseImage);
  const { busy } = picture;
  useEffect(() => onBusy('picture', busy), [busy, onBusy]);

  const name = draft.name.trim();
  const fields = error instanceof ApiError ? error.fields : {};
  const consentMissing = checked && newSample !== null && !consent;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Dialogs inside this one bubble their submits through React.
    event.stopPropagation();
    setChecked(true);
    if (!name || !draft.imageAssetId || (newSample && !consent)) {
      const form = event.currentTarget;
      // After the messages have appeared.
      requestAnimationFrame(() =>
        form.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' }),
      );
      return;
    }
    onSubmit({
      change: before ? { id: before.id, patch: characterPatch(before, draft) } : { input: draft },
      hasNewSample: newSample !== null,
    });
  };

  return (
    <form id={id} noValidate onSubmit={submit} className="grid gap-7 md:grid-cols-2 md:gap-9">
      <PictureField
        picture={picture}
        imageUrl={imageUrl}
        chosenId={draft.imageAssetId}
        onChoose={chooseImage}
        error={
          checked && !draft.imageAssetId && !busy
            ? 'Add a picture, so there is someone to show.'
            : undefined
        }
      />
      <div className="flex min-w-0 flex-col gap-6">
        <Field label="Name" error={checked && !name ? 'Give the character a name.' : fields.name}>
          <Input
            value={draft.name}
            maxLength={60}
            autoComplete="off"
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>
        <Field
          label="How do they talk?"
          hint="Optional. The AI writes their lines from this."
          error={fields.persona}
        >
          <Textarea
            rows={3}
            value={draft.persona}
            maxLength={1000}
            placeholder="Overconfident. Short sentences. Never admits a mistake."
            onChange={(event) => set({ persona: event.target.value })}
          />
        </Field>
        <VoiceField
          value={draft}
          onChange={set}
          saved={saved}
          newSample={newSample}
          onNewSample={(sample) => {
            setNewSample(sample);
            onSample(sample?.id ?? null);
            setConsent(false);
          }}
          consent={consent}
          onConsent={setConsent}
          consentMissing={consentMissing}
          onBusy={onBusy}
        />
        <details className="group border-t pt-1">
          <summary className="flex min-h-11 list-none items-center justify-between rounded-lg font-semibold [&::-webkit-details-marker]:hidden">
            More options
            <ChevronDown
              aria-hidden
              className="size-5 text-ink-soft transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-6 pt-3">
            <Segmented
              label="Stands on the"
              value={draft.position}
              onChange={(position) => set({ position })}
              options={[
                { value: 'left', label: 'Left' },
                { value: 'center', label: 'Centre' },
                { value: 'right', label: 'Right' },
              ]}
            />
            <SliderField
              label="Size on stage"
              value={draft.scale}
              min={0.4}
              max={1.6}
              step={0.05}
              format={(value) => `${Math.round(value * 100)}%`}
              onCommit={(scale) => set({ scale })}
            />
            <MouthPicture
              value={draft.talkingImageAssetId}
              savedUrl={existing?.talkingImageUrl ?? null}
              onChange={(talkingImageAssetId) => set({ talkingImageAssetId })}
              onBusy={onBusy}
            />
          </div>
        </details>
      </div>
    </form>
  );
}
