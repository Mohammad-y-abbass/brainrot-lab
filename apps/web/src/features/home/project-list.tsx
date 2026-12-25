import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { queries } from '@/lib/queries';
import { useCharacters } from '../characters/use-characters';
import { ProjectTile } from './project-tile';

export const TILE_GRID =
  'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 xl:grid-cols-5';

export function ProjectList() {
  const { data: projects, error, refetch } = useQuery(queries.projects());
  const { byId } = useCharacters();
  const [search, setSearch] = useState('');

  if (error && !projects) {
    return <LoadError what="your projects" error={error} onRetry={refetch} />;
  }
  if (!projects) {
    return (
      <div className={TILE_GRID}>
        {['a', 'b', 'c', 'd'].map((key) => (
          <Skeleton key={key} className="aspect-[4/5] rounded-2xl" />
        ))}
      </div>
    );
  }
  if (projects.length === 0) {
    return (
      <p className="text-ink-soft">
        Your projects will show up here. Type an idea above to make the first one.
      </p>
    );
  }

  const needle = search.trim().toLowerCase();
  const matches = projects.filter((project) => {
    const names = project.cast.map((id) => byId.get(id)?.name ?? '');
    return [project.title, ...names].join(' ').toLowerCase().includes(needle);
  });
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 className="text-2xl">Your projects</h2>
        <div className="relative w-full sm:w-72">
          <Search
            aria-hidden
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
          />
          <Input
            type="search"
            aria-label="Search projects"
            placeholder="Search by title or character"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
          />
        </div>
      </div>
      {matches.length === 0 ? (
        <p role="status" className="py-8 text-ink-soft">
          No projects match “{search}”.
        </p>
      ) : (
        <ul className={TILE_GRID}>
          {matches.map((project) => (
            <ProjectTile key={project.id} project={project} characters={byId} />
          ))}
        </ul>
      )}
    </section>
  );
}
