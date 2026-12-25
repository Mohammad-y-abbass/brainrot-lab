import { type Character, MAX_CAST } from '@brainrot-lab/shared';
import { Check, Plus } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/cn';
import { Avatar } from '../stage/figure';

export const CAST_FULL = `A video holds ${MAX_CAST} characters. Take someone out of the cast to add another.`;

interface CastPickerProps {
  characters: readonly Character[];
  value: readonly string[];
  onChange: (cast: string[]) => void;
  onAdd: () => void;
  className?: string;
}

/** Tap faces to put them in the video. */
export function CastPicker({ characters, value, onChange, onAdd, className }: CastPickerProps) {
  const noteId = useId();
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((entry) => entry !== id) : [...value, id]);
  const full = value.length >= MAX_CAST;
  return (
    <>
      <fieldset
        aria-describedby={full ? noteId : undefined}
        className={cn('flex flex-wrap gap-x-1.5 gap-y-2', className)}
      >
        <legend className="sr-only">Characters</legend>
        {characters.map((character) => {
          const chosen = value.includes(character.id);
          return (
            <button
              key={character.id}
              type="button"
              aria-pressed={chosen}
              disabled={!chosen && full}
              onClick={() => toggle(character.id)}
              className="group flex w-[4.5rem] shrink-0 flex-col items-center gap-1 rounded-xl py-1 disabled:opacity-40"
            >
              <span
                className={cn(
                  'relative rounded-full transition-opacity',
                  chosen
                    ? 'outline-2 outline-ink outline-offset-2'
                    : 'opacity-60 group-hover:opacity-100',
                )}
              >
                <Avatar character={character} size="md" />
                {chosen && (
                  <span className="absolute -right-1 -bottom-1 grid size-[1.125rem] place-items-center rounded-full bg-ink text-canvas">
                    <Check className="size-3" strokeWidth={3} aria-hidden />
                  </span>
                )}
              </span>
              <span
                className={cn(
                  'mt-0.5 line-clamp-2 w-full text-center text-xs leading-tight',
                  chosen ? 'font-semibold' : 'text-ink-soft',
                )}
              >
                {character.name}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onAdd}
          disabled={full}
          className={cn(
            'group relative disabled:opacity-40 flex shrink-0 items-center gap-3 rounded-xl py-1',
            characters.length > 0 ? 'w-[4.5rem] flex-col gap-1 self-start' : 'pr-3',
          )}
        >
          <span className="grid size-10 place-items-center rounded-full border-2 border-line-strong border-dashed text-ink-soft group-hover:border-ink group-hover:text-ink">
            <Plus className="size-5" aria-hidden />
          </span>
          {characters.length > 0 ? (
            <span className="mt-0.5 text-ink-soft text-xs">
              Add<span className="sr-only"> a character</span>
            </span>
          ) : (
            <span className="text-left">
              <span className="block font-semibold">Add your first character</span>
              <span className="block text-ink-soft text-sm">A picture, a name and a voice</span>
            </span>
          )}
        </button>
      </fieldset>
      {full && (
        <p id={noteId} role="status" className="mt-2 text-ink-soft text-sm">
          {CAST_FULL}
        </p>
      )}
    </>
  );
}
