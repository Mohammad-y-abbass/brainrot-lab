import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { Avatar } from '../../stage/figure';
import { useEditorContext } from '../state/context';
import { ALIGN, Bubble } from './bubble';
import { TypingDots } from './typing';
import type { ScriptContinuer } from './use-continue-script';

/** Proposed next lines at the end of the conversation, waiting for a yes or no. */
export function ContinueGhost({ continuer }: { continuer: ScriptContinuer }) {
  const { characters } = useEditorContext();
  const { suggestion, error, isPending, accept, again, dismiss } = continuer;
  const box = useRef<HTMLDivElement>(null);
  const visible = Boolean(suggestion) || Boolean(error) || isPending;

  // Again when the lines arrive, because they take more room than the typing dots.
  const lineCount = suggestion?.length;
  useEffect(() => {
    if (visible || lineCount) box.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }, [visible, lineCount]);

  if (!visible) return null;
  return (
    <div ref={box} aria-live="polite" className="animate-rise pb-6">
      {isPending && (
        <Bubble ghost className="ml-12 w-fit px-4 py-3 text-accent">
          <TypingDots label="Writing the next lines" />
        </Bubble>
      )}
      {error && !isPending && (
        <Notice
          tone="danger"
          action={
            <span className="flex gap-1">
              <Button size="sm" onClick={again}>
                Try again
              </Button>
              <Button size="sm" variant="ghost" onClick={dismiss}>
                Dismiss
              </Button>
            </span>
          }
        >
          {errorMessage(error)}
        </Notice>
      )}
      {suggestion && !isPending && (
        <>
          <ul className="flex flex-col gap-3">
            {suggestion.map((line) => {
              const character = characters.get(line.characterId);
              const position = character?.position ?? 'left';
              return (
                <li
                  key={line.id}
                  className={cn(
                    'flex items-end gap-2',
                    position === 'right' && 'flex-row-reverse',
                    position === 'center' && 'justify-center',
                  )}
                >
                  <Avatar character={character} />
                  <div className={cn('flex max-w-[80%] flex-col', ALIGN[position])}>
                    <span className="mb-1 px-3 font-medium text-ink-soft text-sm">
                      {character?.name}
                    </span>
                    <Bubble position={position} ghost dir="auto" className="px-4 py-2.5 text-lg">
                      {line.text}
                    </Bubble>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <Button variant="primary" onClick={accept}>
              Add {plural(suggestion.length, 'line')}
            </Button>
            <Button variant="ghost" onClick={again}>
              Try again
            </Button>
            <Button variant="ghost" onClick={dismiss}>
              Discard
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
