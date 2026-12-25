import type { Asset, CharacterInput } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { FileAudio } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Notice, ProgressBar } from '@/components/ui/feedback';
import { formatDuration } from '@/lib/format';
import { queries } from '@/lib/queries';
import { ACCEPT } from '../library/kinds';
import { PlayButton } from '../library/play-button';
import type { WorkPart } from './character-form';
import { SpeedSlider } from './speed-slider';
import { useVoiceSample } from './use-voice-sample';

type VoiceChoice = Pick<CharacterInput, 'voice' | 'voiceSampleAssetId'>;

interface VoiceFieldProps {
  value: VoiceChoice;
  onChange: (choice: VoiceChoice) => void;
  /** What the character has now, when editing. */
  saved: { choice: VoiceChoice; sampleUrl: string | null };
  /** A sample added just now. It needs consent before it can be saved. */
  newSample: Asset | null;
  onNewSample: (sample: Asset | null) => void;
  consent: boolean;
  onConsent: (consent: boolean) => void;
  consentMissing: boolean;
  onBusy: (part: WorkPart, busy: boolean) => void;
}

/** A character sounds like the voice sample uploaded here. */
export function VoiceField(props: VoiceFieldProps) {
  const { value, onChange, saved, newSample, onNewSample, onBusy } = props;
  const input = useRef<HTMLInputElement>(null);
  const upload = useVoiceSample((sample) => {
    onNewSample(sample);
    onChange({ voice: null, voiceSampleAssetId: sample.id });
  });
  const { uploading } = upload;
  useEffect(() => onBusy('sample', uploading), [uploading, onBusy]);
  const removeSample = () => {
    onNewSample(null);
    onChange({ voice: null, voiceSampleAssetId: null });
  };
  const sampleUrl = newSample?.url ?? (value.voiceSampleAssetId ? saved.sampleUrl : null);
  const losesSample =
    saved.sampleUrl !== null && value.voiceSampleAssetId !== saved.choice.voiceSampleAssetId;

  return (
    <section aria-label="Voice" className="flex flex-col gap-4">
      <div>
        <h3 className="font-semibold text-lg">Voice</h3>
        <p className="text-ink-soft text-sm">
          Upload a voice sample and every line is spoken in that voice.
        </p>
      </div>
      {uploading && (
        <div role="status">
          <p className="mb-2 font-medium text-sm">Saving the voice sample</p>
          <ProgressBar value={upload.progress ?? undefined} label="Saving the voice sample" />
        </div>
      )}
      {!uploading && sampleUrl && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-xl border py-1.5 pr-3 pl-1.5">
            <PlayButton
              id={`sample-${value.voiceSampleAssetId}`}
              url={sampleUrl}
              name="the voice sample"
            />
            <span className="min-w-0 flex-1 truncate font-semibold">
              {newSample?.name ?? 'Voice sample'}
            </span>
            {newSample?.duration && (
              <span className="text-ink-soft text-sm tabular-nums">
                {formatDuration(newSample.duration)}
              </span>
            )}
            <Button size="sm" variant="ghost" onClick={removeSample}>
              Replace
            </Button>
          </div>
          {newSample && <Consent {...props} />}
          <CloningNote />
        </div>
      )}
      {!uploading && !sampleUrl && (
        <div className="flex flex-col items-start gap-3">
          <Button onClick={() => input.current?.click()}>
            <FileAudio aria-hidden /> Upload a voice sample
          </Button>
          <p className="text-ink-soft text-sm">
            15 to 60 seconds of one person speaking clearly, with nothing in the background. MP3,
            WAV, M4A, OGG or FLAC.
          </p>
          <input
            ref={input}
            type="file"
            hidden
            accept={ACCEPT['voice-sample']}
            aria-label="Voice sample file"
            onChange={({ target }) => {
              const file = target.files?.[0];
              target.value = '';
              if (file) void upload.add(file);
            }}
          />
        </div>
      )}
      {value.voice && (
        <SpeedSlider voice={value.voice} onChange={(voice) => onChange({ ...value, voice })} />
      )}
      {losesSample && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                upload.cancel();
                onNewSample(null);
                onChange(saved.choice);
              }}
            >
              Keep the old one
            </Button>
          }
        >
          Saving deletes the voice sample this character has now.
        </Notice>
      )}
      {upload.error && <Notice tone="danger">{upload.error}</Notice>}
    </section>
  );
}

function Consent({
  consent,
  onConsent,
  consentMissing,
}: Pick<VoiceFieldProps, 'consent' | 'onConsent' | 'consentMissing'>) {
  const id = useId();
  return (
    <div>
      <div className="flex min-h-11 items-center gap-3">
        <input
          id={id}
          type="checkbox"
          checked={consent}
          aria-invalid={consentMissing || undefined}
          aria-describedby={consentMissing ? `${id}-error` : undefined}
          onChange={(event) => onConsent(event.target.checked)}
          className="size-5 shrink-0 accent-ink"
        />
        <label htmlFor={id} className="cursor-pointer font-medium">
          I have permission to use this voice.
        </label>
      </div>
      {consentMissing && (
        <p id={`${id}-error`} role="alert" className="font-medium text-danger text-sm">
          Tick this to use the voice sample, or remove it.
        </p>
      )}
    </div>
  );
}

/** Says plainly what happens to a sample while no voice service is connected. */
export function CloningNote() {
  const { data: status } = useQuery(queries.status());
  if (!status || status.setup.tts) return null;
  return (
    <Notice
      action={
        <Link to="/settings/voices" className="hit font-semibold text-ink underline">
          Add a voice service
        </Link>
      }
    >
      The voice sample is stored now and used as soon as you connect a voice service.
    </Notice>
  );
}
