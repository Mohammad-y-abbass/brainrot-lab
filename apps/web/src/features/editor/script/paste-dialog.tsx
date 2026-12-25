import {
  type Character,
  MAX_LINE_LENGTH,
  MAX_LINES,
  type PastedLine,
  parseScript,
} from '@brainrot-lab/shared';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/controls';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/feedback';
import { Field, Select, Textarea } from '@/components/ui/field';
import { plural } from '@/lib/format';
import { useEditor, useEditorContext } from '../state/context';
import { newLine } from '../state/document';

/** Key for lines pasted without a speaker. */
const NARRATOR = '';

function matchCharacter(speaker: string, characters: readonly Character[]): string | undefined {
  const name = speaker.toLowerCase();
  return (
    characters.find((character) => character.name.toLowerCase() === name) ??
    characters.find((character) => character.name.toLowerCase().split(' ')[0] === name)
  )?.id;
}

function speakersOf(lines: readonly PastedLine[]): string[] {
  return [...new Set(lines.map((line) => line.speaker ?? NARRATOR))];
}

interface PasteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PasteDialog({ open, onOpenChange }: PasteDialogProps) {
  const { store, characters } = useEditorContext();
  const lineCount = useEditor((state) => state.doc.lines.length);
  const hasLines = lineCount > 0;
  const cast = useEditor((state) => state.doc.cast);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<'add' | 'replace'>('add');

  const lines = useMemo(() => parseScript(text), [text]);
  const speakers = useMemo(() => speakersOf(lines), [lines]);
  const everyone = [...characters.values()];
  // People already in the cast come first, so unknown speakers get a sensible default.
  const ranked = [...everyone].sort((a, b) => +cast.includes(b.id) - +cast.includes(a.id));

  const mapping = new Map<string, string>();
  const unknown = speakers.filter((speaker) => {
    const known = speaker === NARRATOR ? undefined : matchCharacter(speaker, everyone);
    if (known) mapping.set(speaker, known);
    return !known;
  });
  for (const speaker of unknown) {
    const free = ranked.find((character) => ![...mapping.values()].includes(character.id));
    const id = picked[speaker] ?? free?.id ?? ranked[0]?.id;
    if (id) mapping.set(speaker, id);
  }
  const room = mode === 'replace' ? MAX_LINES : MAX_LINES - lineCount;
  const fitting = lines.slice(0, room);
  const leftOut = lines.length - fitting.length;
  const tooLong = fitting.filter((line) => line.text.length > MAX_LINE_LENGTH).length;

  const insert = () => {
    const parsed = fitting.map((line) =>
      newLine(mapping.get(line.speaker ?? NARRATOR) ?? '', line.text.slice(0, MAX_LINE_LENGTH)),
    );
    const state = store.getState();
    if (mode === 'replace') state.replaceScript({ lines: parsed });
    else state.insertLines(parsed, null);
    setText('');
    setPicked({});
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Paste a script"
      description="One line per row, with the speaker’s name first."
      footer={
        <Button
          variant="primary"
          disabled={fitting.length === 0 || !everyone.length}
          onClick={insert}
        >
          {mode === 'replace' && hasLines ? 'Replace with' : 'Add'} {plural(fitting.length, 'line')}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Script">
          <Textarea
            rows={8}
            value={text}
            placeholder={'Nova: Did you just microwave a fork?\nRex: It was an experiment.'}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        {unknown.length > 0 && lines.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold text-sm">Who says these lines?</legend>
            {unknown.map((speaker) => (
              <div key={speaker} className="grid grid-cols-2 items-center gap-3">
                <span className="truncate">
                  {speaker === NARRATOR ? 'Lines with no name' : speaker}
                </span>
                <Select
                  aria-label={`Character for ${speaker || 'lines with no name'}`}
                  value={mapping.get(speaker)}
                  onChange={(event) => setPicked({ ...picked, [speaker]: event.target.value })}
                >
                  {everyone.map((character) => (
                    <option key={character.id} value={character.id}>
                      {character.name}
                    </option>
                  ))}
                </Select>
              </div>
            ))}
          </fieldset>
        )}
        {hasLines && (
          <Segmented
            label="Where should it go?"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'add', label: 'After my lines' },
              { value: 'replace', label: 'Replace my script' },
            ]}
          />
        )}
        {tooLong > 0 && (
          <Notice>
            {plural(tooLong, 'line')} longer than {MAX_LINE_LENGTH} characters will be cut short.
          </Notice>
        )}
        {leftOut > 0 && (
          <Notice tone="danger">
            A video holds {MAX_LINES} lines and yours has {lineCount}. The last{' '}
            {plural(leftOut, 'pasted line')} won’t be added
            {mode === 'add' && ', unless you replace your script'}.
          </Notice>
        )}
      </div>
    </Dialog>
  );
}
