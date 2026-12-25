import type { Character } from '@brainrot-lab/shared';
import { Logo } from '@/components/ui/logo';
import { CharacterArt } from '../stage/character-art';

const ORDER = { left: 0, center: 1, right: 2 } as const;

/** The chosen characters, standing on whatever is below them in their stage order. The lab's
 * own brain fills in while nobody is chosen. */
export function StandingCast({ characters }: { characters: readonly Character[] }) {
  const shown = characters.slice(0, 4).toSorted((a, b) => ORDER[a.position] - ORDER[b.position]);
  return (
    <div
      aria-hidden
      className="flex h-[clamp(5.5rem,12vw,10rem)] min-w-0 shrink items-end justify-end gap-2 overflow-hidden pr-3 sm:pr-8"
    >
      {shown.length === 0 && (
        <Logo className="h-[82%] w-auto translate-y-[6%] animate-pop-up object-contain object-bottom" />
      )}
      {shown.map((character) => (
        <div key={character.id} className="flex h-full min-w-0 animate-pop-up items-end">
          <CharacterArt character={character} />
        </div>
      ))}
    </div>
  );
}
