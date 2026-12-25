import type { AppSettings } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useDocumentTitle } from '@/lib/hooks';
import { queries } from '@/lib/queries';
import { useCharacters } from '../characters/use-characters';
import { IdeaBox } from './idea-box';
import { ProjectList } from './project-list';
import { SetupGuide } from './setup-guide';
import type { StartDraft } from './use-start';

const BLANK = { idea: '', tone: 'funny', duration: 45, source: '' } as const;

export default function HomePage() {
  useDocumentTitle('');
  const { data: status } = useQuery(queries.status());
  const { data: settings } = useQuery(queries.settings());
  const { list, byId, isPending } = useCharacters();
  // Only what the person changed, so defaults can arrive late without overwriting it.
  const [changes, setChanges] = useState<Partial<StartDraft>>({});
  const cast = changes.cast ?? list.slice(0, 2).map((character) => character.id);
  const draft: StartDraft = {
    batch: changes.batch ?? false,
    render: changes.render ?? false,
    brief: changes.brief ?? { ...BLANK, language: language(settings) },
    // An earlier choice can name a character that was deleted since.
    cast: isPending ? cast : cast.filter((id) => byId.has(id)),
  };
  const change = (patch: Partial<StartDraft>) =>
    setChanges((current) => ({ ...current, ...patch }));

  return (
    <main className="px-gutter mx-auto w-full max-w-[76rem] pt-6 pb-16 sm:pt-10">
      <div>
        <IdeaBox draft={draft} onChange={change} canWrite={status?.setup.llm ?? true} />
        {status && <SetupGuide setup={status.setup} />}
      </div>
      <div className="mt-12">
        <ProjectList />
      </div>
    </main>
  );
}

function language(settings: AppSettings | undefined): string {
  return settings?.language ?? 'English';
}
