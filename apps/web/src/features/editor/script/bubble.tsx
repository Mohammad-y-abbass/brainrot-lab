import type { Position } from '@brainrot-lab/shared';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

const TAIL: Record<Position, string> = {
  left: 'rounded-bl-md',
  center: 'rounded-t-[1.25rem]',
  right: 'rounded-br-md',
};

interface BubbleProps extends ComponentProps<'div'> {
  /** The side its character stands on. */
  position?: Position;
  /** The line being worked on. */
  solid?: boolean;
  /** Written by the AI and not part of the script yet. */
  ghost?: boolean;
}

/** A speech bubble. Side, picture and name say who is talking. */
export function Bubble({ position = 'left', solid, ghost, className, ...props }: BubbleProps) {
  return (
    <div
      className={cn(
        'rounded-[1.25rem] transition-colors duration-200',
        solid && 'bg-raised ring-1 ring-line-strong',
        ghost && 'border-2 border-accent border-dashed bg-surface',
        !solid && !ghost && 'bg-surface',
        TAIL[position],
        className,
      )}
      {...props}
    />
  );
}

export const ALIGN: Record<Position, string> = {
  left: 'items-start',
  center: 'items-center',
  right: 'items-end',
};
