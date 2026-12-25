import { MAX_CAST, type ScriptLine } from '@brainrot-lab/shared';
import { Menu, MenuDivider, MenuNote, MenuOption, MenuOptions } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { CAST_FULL } from '../../characters/cast-picker';
import { Avatar } from '../../stage/figure';
import { useEditor, useEditorContext } from '../state/context';

/** The speaker's face. Opens the list of who else could say the line. */
export function SpeakerMenu({ line, hidden }: { line: ScriptLine; hidden: boolean }) {
  const { characters, store } = useEditorContext();
  const cast = useEditor((state) => state.doc.cast);
  const speaker = characters.get(line.characterId);
  const inCast = cast.flatMap((id) => characters.get(id) ?? []);
  const others = [...characters.values()].filter((character) => !cast.includes(character.id));

  const options = (list: typeof others) =>
    list.map((character) => (
      <MenuOption
        key={character.id}
        value={character.id}
        icon={<Avatar character={character} size="sm" />}
      >
        {character.name}
      </MenuOption>
    ));

  return (
    <Menu
      align="start"
      trigger={
        <button
          type="button"
          aria-label={`Speaker: ${speaker?.name ?? 'deleted character'}. Change speaker`}
          className={cn(
            'hit shrink-0 rounded-full transition-opacity',
            hidden && 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100',
          )}
        >
          <Avatar character={speaker} size="md" />
        </button>
      }
    >
      <MenuOptions
        value={line.characterId}
        onValueChange={(characterId) => store.getState().updateLine(line.id, { characterId })}
      >
        {options(inCast)}
        {inCast.length > 0 && others.length > 0 && <MenuDivider />}
        {cast.length < MAX_CAST ? options(others) : <MenuNote>{CAST_FULL}</MenuNote>}
      </MenuOptions>
    </Menu>
  );
}
