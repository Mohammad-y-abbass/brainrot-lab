import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { Avatar } from '../../stage/figure';
import { useEditorContext } from '../state/context';
import { Bubble } from './bubble';
import { TypingDots } from './typing';
import type { ScriptWriter } from './use-script-writer';

/** The cast "typing" while the model writes. */
export function WritingState({ writer }: { writer: ScriptWriter }) {
  const { characters } = useEditorContext();
  const chosen = writer.writingFor.flatMap((id) => characters.get(id) ?? []);
  const typing = (chosen.length > 0 ? chosen : [...characters.values()]).slice(0, 3);
  return (
    <div className="flex flex-col gap-4 py-8">
      <div>
        <Logo className="mb-4 size-16 motion-safe:animate-pulse" />
        <h2 className="text-2xl">Writing your script</h2>
        <p className="mt-1 text-ink-soft">
          This usually takes a few seconds. You can leave this project; the script will be here when
          you come back.
        </p>
      </div>
      {typing.map((character) => (
        <div
          key={character.id}
          className={cn(
            'flex animate-rise items-end gap-2',
            character.position === 'right' && 'flex-row-reverse',
            character.position === 'center' && 'justify-center',
          )}
        >
          <Avatar character={character} />
          <Bubble position={character.position} className="px-4 py-3.5">
            <TypingDots label={`${character.name} is typing`} />
          </Bubble>
        </div>
      ))}
      <Button className="self-start" onClick={writer.dismiss}>
        Stop writing
      </Button>
    </div>
  );
}
