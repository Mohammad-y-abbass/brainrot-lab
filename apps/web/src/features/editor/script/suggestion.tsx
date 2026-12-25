import type { Character } from '@brainrot-lab/shared';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useEditorContext } from '../state/context';
import { ALIGN, Bubble } from './bubble';
import { TypingDots } from './typing';
import type { LineRewrite } from './use-line-rewrite';

interface SuggestionProps {
  lineId: string;
  character: Character | undefined;
  rewrite: LineRewrite;
}

/** The AI's version of a line, shown under the original until the person decides. */
export function Suggestion({ lineId, character, rewrite }: SuggestionProps) {
  const { store } = useEditorContext();
  const { suggestion, error, isPending, again, dismiss } = rewrite;
  if (!suggestion && !error && !isPending) return null;
  const position = character?.position ?? 'left';

  const accept = () => {
    if (!suggestion) return;
    // Only the words were asked for. Emotion and punchline may have been set since.
    store.getState().updateLine(lineId, { text: suggestion.text });
    dismiss();
  };

  return (
    <div
      aria-live="polite"
      className={cn('mt-2 flex animate-rise flex-col px-12', ALIGN[position])}
    >
      {isPending && (
        <Bubble position={character?.position} ghost className="px-4 py-3">
          <TypingDots label="Rewriting this line" />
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
          <Bubble
            position={character?.position}
            ghost
            dir="auto"
            className="max-w-[34rem] px-4 py-2.5 text-lg"
          >
            {suggestion.text}
          </Bubble>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" variant="primary" onClick={accept}>
              <Check aria-hidden /> Use this
            </Button>
            <Button size="sm" variant="ghost" onClick={again}>
              Try again
            </Button>
            <Button size="sm" variant="ghost" onClick={dismiss}>
              Keep mine
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
