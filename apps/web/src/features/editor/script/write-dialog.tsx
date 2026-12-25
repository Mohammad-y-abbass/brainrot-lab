import type { Brief } from '@brainrot-lab/shared';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { plural } from '@/lib/format';
import { BriefOptions, languageError, SourceField } from '../../brief/brief-options';
import { CastField } from '../../characters/cast-field';
import { useEditorContext } from '../state/context';

interface WriteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onWrite: (request: { brief: Brief; cast: string[] }) => void;
}

/** Writes the whole script from the brief, spelling out what it replaces. */
export function WriteDialog({ open, onOpenChange, onWrite }: WriteDialogProps) {
  const { store } = useEditorContext();
  const lineCount = store.getState().doc.lines.length;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={lineCount > 0 ? 'Write a new script' : 'Write it with AI'}
      footer={
        <Button variant="primary" type="submit" form="write-form">
          {lineCount > 0 ? 'Replace my script' : 'Write script'}
        </Button>
      }
    >
      <WriteForm
        lineCount={lineCount}
        onSubmit={(request) => {
          onOpenChange(false);
          onWrite(request);
        }}
      />
    </Dialog>
  );
}

function WriteForm({
  lineCount,
  onSubmit,
}: {
  lineCount: number;
  onSubmit: WriteDialogProps['onWrite'];
}) {
  const { store } = useEditorContext();
  const [brief, setBrief] = useState(store.getState().doc.brief);
  const [cast, setCast] = useState(store.getState().doc.cast);
  const [missing, setMissing] = useState(false);
  const change = (patch: Partial<Brief>) => {
    setMissing(false);
    setBrief({ ...brief, ...patch });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // The field says what is wrong.
    if (languageError(brief.language)) return;
    if (!brief.idea.trim() && !brief.source.trim()) setMissing(true);
    else onSubmit({ brief, cast });
  };
  return (
    <form id="write-form" onSubmit={submit} className="flex flex-col gap-5">
      {lineCount > 0 && (
        <Notice>
          This replaces your {plural(lineCount, 'line')}. You can bring them back with Undo.
        </Notice>
      )}
      <Field
        label="Idea"
        error={missing ? 'Say what the video is about, or paste some source text.' : undefined}
      >
        <Textarea
          rows={3}
          value={brief.idea}
          maxLength={4000}
          onChange={(event) => change({ idea: event.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <BriefOptions brief={brief} onChange={change} />
      </div>
      <div>
        <p className="mb-2 font-semibold text-sm">Characters</p>
        <CastField value={cast} onChange={setCast} />
        {cast.length === 0 && (
          <p className="mt-1 text-ink-faint text-sm">Pick nobody and the AI chooses who fits.</p>
        )}
      </div>
      <SourceField brief={brief} onChange={change} />
    </form>
  );
}
