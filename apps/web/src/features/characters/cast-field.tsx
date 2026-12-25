import { useState } from 'react';
import { CastPicker } from './cast-picker';
import { CharacterDialog } from './character-dialog';
import { useCharacters } from './use-characters';

interface CastFieldProps {
  value: readonly string[];
  onChange: (cast: string[]) => void;
  className?: string;
}

/** The cast picker with a way to add someone new, who joins the cast straight away. */
export function CastField({ value, onChange, className }: CastFieldProps) {
  const { list, byId, isPending } = useCharacters();
  // Deleted characters have no face to tap away, so they are dropped here.
  const present = isPending ? value : value.filter((id) => byId.has(id));
  const [adding, setAdding] = useState(false);
  return (
    <>
      <CastPicker
        characters={list}
        value={present}
        onChange={onChange}
        onAdd={() => setAdding(true)}
        className={className}
      />
      <CharacterDialog
        target={adding ? 'new' : null}
        onClose={() => setAdding(false)}
        onSaved={(character) => onChange([...present, character.id])}
      />
    </>
  );
}
