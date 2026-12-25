import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { queries } from '@/lib/queries';
import { CharacterDialog } from '../../characters/character-dialog';
import { useEditor, useEditorContext } from '../state/context';
import type { ScriptWriter } from './use-script-writer';

interface ScriptEmptyProps {
  writer: ScriptWriter;
  onPaste: () => void;
  onWrite: () => void;
}

export function ScriptEmpty({ writer, onPaste, onWrite }: ScriptEmptyProps) {
  const { data: status } = useQuery(queries.status());
  const { store, characters } = useEditorContext();
  const [adding, setAdding] = useState(false);
  const idea = useEditor((state) => state.doc.brief.idea);
  if (writer.error) {
    return (
      <div role="alert" className="max-w-md py-10">
        <h2 className="text-3xl">The script wasn’t written</h2>
        <p className="mt-2 text-ink-soft">{errorMessage(writer.error)}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={writer.retry}>
            Try again
          </Button>
          <Button onClick={onWrite}>Change the idea</Button>
          {status && !status.setup.llm && (
            <Button asChild>
              <Link to="/settings/ai">Connect an AI model</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }
  // Kept while adding, because the dialog has more to show after the character exists.
  if (characters.size === 0 || adding) {
    return (
      <div className="max-w-md py-10">
        <h2 className="text-3xl">Nobody to talk yet</h2>
        <p className="mt-2 text-ink-soft">
          Add a character with a picture, a name and a voice. Then write what they say.
        </p>
        <Button variant="primary" className="mt-5" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> Add a character
        </Button>
        <CharacterDialog
          target={adding ? 'new' : null}
          onClose={() => setAdding(false)}
          onSaved={(character) => store.getState().setCast([character.id])}
        />
      </div>
    );
  }
  return (
    <div className="max-w-md py-10">
      <h2 className="text-3xl">Who speaks first?</h2>
      <p className="mt-2 text-ink-soft">
        Pick a face below and type their line. Press Enter to send it, and the next character is up.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={onWrite}>{idea ? 'Write it from my idea' : 'Write it with AI'}</Button>
        <Button onClick={onPaste}>Paste a script</Button>
      </div>
    </div>
  );
}
