import { ChevronDown, PenLine, SlidersHorizontal, Sparkles } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useId, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { SwitchRow } from '@/components/ui/controls';
import { Notice } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { TONE_LABELS } from '@/lib/format';
import { BriefOptions, durationLabel, languageError, SourceField } from '../brief/brief-options';
import { CastField } from '../characters/cast-field';
import { CharacterDialog } from '../characters/character-dialog';
import { useCharacters } from '../characters/use-characters';
import { BatchResults } from './batch-results';
import { StandingCast } from './standing-cast';
import { MAX_BATCH, type StartDraft, useStart } from './use-start';

const EXAMPLES = [
  'A pirate explains cryptocurrency to a very tired accountant',
  'Two roommates argue about who finished the oat milk',
  'Why the sky is blue, explained by someone who is clearly guessing',
];

interface IdeaBoxProps {
  draft: StartDraft;
  onChange: (patch: Partial<StartDraft>) => void;
  canWrite: boolean;
}

/** Where every video starts. The chosen cast stands on top of the box, waiting for something to say. */
export function IdeaBox({ draft, onChange, canWrite }: IdeaBoxProps) {
  const { list, byId, isPending } = useCharacters();
  const [adding, setAdding] = useState(false);
  const { brief, cast, batch, render } = draft;
  const { writeOne, writeSelf, writeMany, ideas, tooShort } = useStart(draft);
  const [missing, setMissing] = useState(false);
  const [withOptions, setWithOptions] = useState(false);
  const [withSource, setWithSource] = useState(false);
  const [example] = useState(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);
  const id = useId();
  const error = writeOne.error ?? writeSelf.error ?? writeMany.error;

  // Lines need someone to say them, so an empty library leads to adding that someone.
  const needsCharacter = !isPending && list.length === 0;

  const tooMany = batch && ideas.length > MAX_BATCH;
  const writing = writeOne.isPending || writeMany.isPending;
  const busy = writing || writeSelf.isPending;
  const hasIdea = batch
    ? ideas.length > 0 && !tooShort
    : Boolean(brief.idea.trim() || brief.source.trim());

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    // The keyboard shortcut gets here even while the button is off.
    if (!canWrite || tooMany || busy) return;
    if (languageError(brief.language)) setWithOptions(true);
    else if (!hasIdea) {
      setMissing(true);
      document.getElementById(id)?.focus();
    } else if (needsCharacter) setAdding(true);
    else if (batch) writeMany.mutate();
    else writeOne.mutate();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
  };

  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <h1 className="max-w-[11em] pb-5 text-[clamp(1.75rem,1.2rem+2vw,2.75rem)] leading-[1.08] tracking-[-0.035em] sm:pb-7">
          What are they talking about?
        </h1>
        <StandingCast characters={cast.flatMap((entry) => byId.get(entry) ?? [])} />
      </div>
      <div className="relative">
        <form
          onSubmit={submit}
          className="relative rounded-2xl border bg-surface transition-colors focus-within:border-line-strong"
        >
          <label htmlFor={id} className="sr-only">
            {batch ? 'Ideas, one per line' : 'Idea'}
          </label>
          <textarea
            id={id}
            dir="auto"
            rows={batch ? 5 : 2}
            value={brief.idea}
            maxLength={batch ? undefined : 4000}
            aria-invalid={missing || undefined}
            aria-describedby={missing ? `${id}-error` : undefined}
            placeholder={batch ? 'One idea per line. Each becomes its own video.' : example}
            onChange={(event) => {
              setMissing(false);
              onChange({ brief: { ...brief, idea: event.target.value } });
            }}
            onKeyDown={onKeyDown}
            className="field-sizing-content block max-h-[40dvh] min-h-24 w-full resize-none rounded-t-2xl bg-transparent px-5 pt-5 pb-3 text-xl leading-snug placeholder:text-ink-faint focus-visible:outline-none sm:px-7 sm:pt-6 sm:text-xl"
          />
          {missing && (
            <p
              id={`${id}-error`}
              role="alert"
              className="px-5 pb-2 font-medium text-danger sm:px-7"
            >
              {batch
                ? tooShort
                  ? 'Give every idea at least 3 characters.'
                  : 'Type at least one idea first.'
                : 'Type an idea first, or choose “Write it myself”.'}
            </p>
          )}
          <div className="flex flex-col gap-4 px-5 pt-1 pb-4 sm:gap-5 sm:pb-6 sm:px-7">
            <div className="flex flex-col gap-4 sm:gap-5 xl:flex-row xl:items-end xl:justify-between xl:gap-10">
              <div className="min-w-0">
                {' '}
                <CastField
                  value={cast}
                  onChange={(next) => onChange({ cast: next })}
                  className={cn(list.length > 0 && '-ml-3')}
                />
              </div>
              <button
                type="button"
                aria-expanded={withOptions}
                onClick={() => setWithOptions(!withOptions)}
                className="-my-1.5 flex min-h-11 items-center gap-2 text-left sm:hidden"
              >
                <SlidersHorizontal aria-hidden className="size-5 shrink-0 text-ink-soft" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {TONE_LABELS[brief.tone]}, {durationLabel(brief.duration)}, {brief.language}
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn('size-4 transition-transform', withOptions && 'rotate-180')}
                />
              </button>
              <div
                className={cn(
                  'grid max-w-3xl xl:w-[34rem] xl:shrink-0 grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child]:max-sm:col-span-2',
                  !withOptions && 'max-sm:hidden',
                )}
              >
                <BriefOptions
                  brief={brief}
                  onChange={(patch) => onChange({ brief: { ...brief, ...patch } })}
                />
              </div>
            </div>
            {!batch && (withSource || brief.source) && (
              <SourceField
                brief={brief}
                onChange={(patch) => onChange({ brief: { ...brief, ...patch } })}
              />
            )}
            {batch && (
              <SwitchRow
                label="Render each one when its script is ready"
                checked={render}
                onChange={(next) => onChange({ render: next })}
              />
            )}
            {error && <Notice tone="danger">{errorMessage(error)}</Notice>}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3.5 sm:px-6">
            <div
              className={cn('mr-auto flex flex-wrap gap-x-1', 'max-sm:order-last max-sm:w-full')}
            >
              <Button
                size="sm"
                variant="ghost"
                className="max-sm:px-2 max-sm:touch:px-2"
                onClick={() => onChange({ batch: !batch })}
              >
                {batch ? 'Back to one video' : 'Several videos at once'}
              </Button>
              {!batch && !withSource && !brief.source && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="max-sm:px-2 max-sm:touch:px-2"
                  onClick={() => setWithSource(true)}
                >
                  Add source text
                </Button>
              )}
            </div>
            {!batch && (
              <Button
                size="lg"
                disabled={busy}
                loading={writeSelf.isPending}
                onClick={() => {
                  if (languageError(brief.language)) setWithOptions(true);
                  else if (needsCharacter) setAdding(true);
                  else writeSelf.mutate();
                }}
                className="max-sm:flex-1 max-sm:px-3 max-sm:text-base"
              >
                <PenLine aria-hidden className="max-sm:hidden" /> Write it myself
              </Button>
            )}
            <Button
              size="lg"
              variant="primary"
              type="submit"
              disabled={!canWrite || tooMany || busy}
              loading={writing}
              className="max-sm:flex-1 max-sm:px-3 max-sm:text-base"
            >
              <Sparkles aria-hidden />
              {batch && ideas.length > 1 ? `Write ${ideas.length} scripts` : 'Write script'}
            </Button>
          </div>
        </form>
      </div>
      {!canWrite && (
        <p className="mt-3 text-ink-soft text-sm">
          “Write script” needs an AI model.{' '}
          <Link to="/settings/ai" className="font-semibold text-ink underline">
            Connect one
          </Link>
          , or write the lines yourself.
        </p>
      )}
      {tooMany && (
        <p role="alert" className="mt-3 text-danger text-sm">
          That’s {ideas.length} ideas. Send up to {MAX_BATCH} at a time.
        </p>
      )}
      <CharacterDialog
        target={adding ? 'new' : null}
        onClose={() => setAdding(false)}
        onSaved={(character) => onChange({ cast: [character.id] })}
      />
      <BatchResults pending={writeMany.isPending} count={ideas.length} result={writeMany.data} />
    </div>
  );
}
