import type { Character } from '@brainrot-lab/shared';
import { cn } from '@/lib/cn';

/** A plain silhouette for characters whose picture is missing. */
export function Figure({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 170" aria-hidden className={cn('fill-line-strong', className)}>
      <circle cx="60" cy="48" r="34" />
      <path d="M4 170v-22c0-29 22-50 50-50h12c28 0 50 21 50 50v22Z" />
    </svg>
  );
}

const SIZES = { xs: 'size-6', sm: 'size-8', md: 'size-10', lg: 'size-14' } as const;

type AvatarCharacter = Pick<Character, 'name' | 'imageUrl'>;

export function Avatar({
  character,
  size = 'md',
  className,
}: {
  /** Undefined for a character that has been deleted. */
  character: AvatarCharacter | undefined;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'block shrink-0 overflow-hidden rounded-full bg-raised',
        SIZES[size],
        className,
      )}
    >
      {character?.imageUrl ? (
        <img
          src={character.imageUrl}
          alt=""
          loading="lazy"
          className="size-full scale-110 object-cover object-top"
        />
      ) : (
        <Figure className="mx-auto mt-[12%] w-[72%]" />
      )}
    </span>
  );
}
