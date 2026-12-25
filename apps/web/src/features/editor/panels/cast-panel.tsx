import type { Character } from '@brainrot-lab/shared';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { plural } from '@/lib/format';
import { CastField } from '../../characters/cast-field';
import { CharacterDialog } from '../../characters/character-dialog';
import { useVoiceInfo } from '../../characters/voice-state';
import { Avatar } from '../../stage/figure';
import { useEditor, useEditorContext } from '../state/context';

export function CastPanel() {
  const { store, characters } = useEditorContext();
  const cast = useEditor((state) => state.doc.cast);
  const lines = useEditor((state) => state.doc.lines);
  const voiceOf = useVoiceInfo();
  const [editing, setEditing] = useState<Character | null>(null);
  const members = cast.flatMap((id) => characters.get(id) ?? []);
  const { setCast } = store.getState();

  return (
    <div className="flex flex-col gap-6">
      <CastField value={cast} onChange={setCast} />
      {members.length > 0 && (
        <ul className="divide-y border-y">
          {members.map((character) => {
            const count = lines.filter((line) => line.characterId === character.id).length;
            return (
              <li key={character.id} className="flex items-center gap-3 py-2.5">
                <Avatar character={character} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{character.name}</p>
                  <p className="truncate text-ink-faint text-sm">
                    {plural(count, 'line')} · {voiceOf(character).text}
                  </p>
                </div>
                <IconButton label={`Edit ${character.name}`} onClick={() => setEditing(character)}>
                  <Pencil aria-hidden />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      <CharacterDialog target={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
