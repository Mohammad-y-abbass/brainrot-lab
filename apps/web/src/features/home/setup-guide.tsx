import type { ProviderKind, SystemStatus } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, Plus, Upload } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { queries } from '@/lib/queries';
import { CharacterDialog } from '../characters/character-dialog';

const HIDDEN_KEY = 'brainrot-lab-setup-hidden';

function wasHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) !== null;
  } catch {
    return false;
  }
}

/** Shown until a video can be made. Can be hidden, because writing by hand needs none of it. */
export function SetupGuide({ setup }: { setup: SystemStatus['setup'] }) {
  const [adding, setAdding] = useState(false);
  const hasCharacter = setup.characters > 0;
  const [hidden, setHidden] = useState(wasHidden);
  const next = [setup.llm, setup.tts, hasCharacter, setup.backgrounds > 0].indexOf(false) + 1;
  const ready = setup.llm && setup.tts && hasCharacter && setup.backgrounds > 0;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      // It stays hidden until the page is reloaded.
    }
  };
  return (
    <>
      {!ready && !hidden && (
        <section className="mt-10">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-3xl">Set up your studio</h2>
            <Button size="sm" variant="ghost" onClick={hide} className="-mr-2">
              Hide this
            </Button>
          </div>
          <p className="mt-1 max-w-xl text-ink-soft">
            You use your own keys. They are stored encrypted on your server.
          </p>
          <ol className="mt-5 divide-y rounded-2xl border bg-surface px-5 sm:px-7">
            <Step
              number={1}
              next={next === 1}
              done={setup.llm}
              title="Connect a model that writes (optional)"
              doneTitle="Writing is connected"
              body="Turns your idea into lines. You can skip this and write everything yourself."
            >
              <ProviderLinks kind="llm" to="/settings/ai" />
            </Step>
            <Step
              number={2}
              next={next === 2}
              done={setup.tts}
              title="Connect a voice service"
              doneTitle="Voices are connected"
              body="Learns each character’s voice from your sample, then speaks their lines."
            >
              <ProviderLinks kind="tts" to="/settings/voices" />
            </Step>
            <Step
              number={3}
              next={next === 3}
              done={hasCharacter}
              title="Add your first character"
              doneTitle="You have a character"
              body="A picture, a name and a voice sample. We take a plain background out for you."
            >
              <Button
                variant={next === 3 ? 'primary' : 'secondary'}
                onClick={() => setAdding(true)}
              >
                <Plus aria-hidden /> Add a character
              </Button>
            </Step>
            <Step
              number={4}
              next={next === 4}
              done={setup.backgrounds > 0}
              title="Upload gameplay"
              doneTitle="Your gameplay is in"
              body="Plays behind your characters. Any video works, and you can add as many as you like."
            >
              <Button variant={next === 4 ? 'primary' : 'secondary'} asChild>
                <Link to="/library/backgrounds">
                  <Upload aria-hidden /> Upload gameplay
                </Link>
              </Button>
            </Step>
          </ol>
        </section>
      )}
      {/* Outside the guide, which goes away as soon as the character is saved. */}
      <CharacterDialog target={adding ? 'new' : null} onClose={() => setAdding(false)} />
    </>
  );
}

interface StepProps {
  number: number;
  /** The first step that is not done yet. */
  next: boolean;
  done: boolean;
  title: string;
  doneTitle: string;
  body: string;
  children: ReactNode;
}

function Step({ number, next, done, title, doneTitle, body, children }: StepProps) {
  return (
    <li className={cn('flex gap-4', done ? 'items-center py-3' : 'items-start py-5')}>
      <span
        aria-hidden
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-full font-semibold text-sm tabular-nums',
          done ? 'text-ok' : next ? 'bg-accent text-on-accent' : 'bg-raised text-ink',
        )}
      >
        {done ? <Check className="size-5" /> : number}
      </span>
      {done ? (
        <p className="text-ink-soft">{doneTitle}</p>
      ) : (
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <div className="min-w-60 flex-1">
            <h3 className="font-semibold text-lg leading-7">{title}</h3>
            <p className="max-w-lg text-pretty text-ink-soft">{body}</p>
          </div>
          <div className="flex flex-wrap gap-2">{children}</div>
        </div>
      )}
    </li>
  );
}

/** Each opens the settings with that service ready to connect. */
function ProviderLinks({ kind, to }: { kind: ProviderKind; to: string }) {
  const { data: types = [] } = useQuery(queries.providerTypes());
  return types
    .filter((type) => type.kind === kind)
    .map(({ type, name }) => (
      <Button key={type} asChild>
        <Link to={`${to}?add=${encodeURIComponent(type)}`}>{name}</Link>
      </Button>
    ));
}
