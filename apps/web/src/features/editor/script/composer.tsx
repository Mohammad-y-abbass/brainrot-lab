import { MAX_CAST, MAX_LINE_LENGTH, MAX_LINES } from '@brainrot-lab/shared';
import { ArrowUp, Plus, UserPlus } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { Menu, MenuDivider, MenuItem, MenuNote } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { CAST_FULL } from '../../characters/cast-picker';
import { CharacterDialog } from '../../characters/character-dialog';
import { Avatar } from '../../stage/figure';
import { useEditor, useEditorContext } from '../state/context';
import { nextSpeaker } from '../state/document';
import { ContinueButton } from './continue-button';
import type { ScriptContinuer } from './use-continue-script';

/** Add the next line the way you would send a message: pick who, type, press Enter. */
export function Composer({ continuer }: { continuer: ScriptContinuer }) {
  const { store, characters } = useEditorContext();
  const cast = useEditor((state) => state.doc.cast);
  const lineCount = useEditor((state) => state.doc.lines.length);
  const upNext = useEditor((state) => nextSpeaker(state.doc, null));
  const { text, characterId: chosen } = useEditor((state) => state.draft);
  const { addLine, setCast, setDraft } = store.getState();
  const [adding, setAdding] = useState(false);

  const inCast = cast.flatMap((id) => characters.get(id) ?? []);
  const others = [...characters.values()].filter((character) => !cast.includes(character.id));
  const speakerId = chosen ?? upNext ?? inCast[0]?.id;
  const speaker = speakerId ? characters.get(speakerId) : undefined;
  const castFull = cast.length >= MAX_CAST;
  const full = lineCount >= MAX_LINES;

  const hadLines = useRef(false);
  const chips = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!speakerId) return;
    chips.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [speakerId]);

  // Deleting the only line removes the field that had the focus.
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (lineCount === 0 && document.activeElement === document.body && hadLines.current) {
      field.current?.focus();
    }
    hadLines.current = lineCount > 0;
  }, [lineCount]);

  const send = () => {
    const line = text.replace(/\s+/g, ' ').trim();
    if (!line || !speaker) return;
    addLine({ characterId: speaker.id, text: line });
    setDraft({ text: '', characterId: null });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <div className="border-t bg-canvas pt-2.5 pb-3">
      <CharacterDialog
        target={adding ? 'new' : null}
        onClose={() => setAdding(false)}
        onSaved={(character) => {
          setCast([...cast, character.id]);
          setDraft({ characterId: character.id });
        }}
      />
      <div className="flex items-center gap-1">
        <fieldset
          ref={chips}
          className="scrollbar-none -my-1 flex min-w-0 items-center gap-1 overflow-x-auto px-1 py-1"
        >
          <legend className="sr-only">Who says the next line</legend>
          {inCast.map((character) => {
            const active = character.id === speaker?.id;
            return (
              <button
                key={character.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft({ characterId: character.id })}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-1 text-sm transition-colors touch:h-11',
                  active ? 'bg-raised font-medium text-ink' : 'text-ink-soft hover:bg-sunken',
                )}
              >
                <Avatar character={character} size="xs" />
                {character.name}
              </button>
            );
          })}
        </fieldset>
        <Menu
          align="start"
          trigger={
            <IconButton label="Add a character">
              <Plus aria-hidden />
            </IconButton>
          }
        >
          {castFull ? (
            <MenuNote>{CAST_FULL}</MenuNote>
          ) : (
            <>
              {others.map((character) => (
                <MenuItem
                  key={character.id}
                  icon={<Avatar character={character} size="sm" />}
                  onSelect={() => {
                    setCast([...cast, character.id]);
                    setDraft({ characterId: character.id });
                  }}
                >
                  {character.name}
                </MenuItem>
              ))}
              {others.length > 0 && <MenuDivider />}
              <MenuItem icon={<UserPlus aria-hidden />} onSelect={() => setAdding(true)}>
                New character
              </MenuItem>
            </>
          )}
        </Menu>
        <span className="flex-1" />
        <ContinueButton continuer={continuer} disabled={lineCount === 0 || full} />
      </div>
      <div className="relative mt-2">
        <textarea
          ref={field}
          rows={1}
          dir="auto"
          value={text}
          maxLength={MAX_LINE_LENGTH}
          disabled={full || !speaker}
          aria-label={speaker ? `Next line, said by ${speaker.name}` : 'Next line'}
          placeholder={
            full
              ? `That’s the limit of ${MAX_LINES} lines`
              : speaker
                ? `Write as ${speaker.name}`
                : 'Add a character to start'
          }
          onChange={(event) => setDraft({ text: event.target.value })}
          onKeyDown={onKeyDown}
          className="field-sizing-content block max-h-32 min-h-12 w-full resize-none rounded-3xl border border-line-strong/60 bg-surface py-[0.7rem] pr-13 pl-4 text-lg leading-snug placeholder:text-ink-faint focus-visible:border-ink focus-visible:outline-1 focus-visible:outline-offset-0"
        />
        <IconButton
          label="Add line"
          shortcut="Enter"
          disabled={!text.trim() || !speaker}
          onClick={send}
          className="absolute right-1.5 bottom-1.5 rounded-full bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent disabled:bg-sunken disabled:text-ink-faint disabled:hover:bg-sunken touch:right-0.5 touch:bottom-0.5"
        >
          <ArrowUp aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}
