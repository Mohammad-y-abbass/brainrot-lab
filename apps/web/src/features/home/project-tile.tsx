import type { Character, ProjectSummary } from '@brainrot-lab/shared';
import { Copy, Ellipsis, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { Menu, MenuItem } from '@/components/ui/menu';
import { formatAgo, plural } from '@/lib/format';
import { PosterFrame } from '../renders/poster-frame';
import { useProjectActions } from './use-project-actions';

interface ProjectTileProps {
  project: ProjectSummary;
  characters: ReadonlyMap<string, Character>;
}

export function ProjectTile({ project, characters }: ProjectTileProps) {
  const { duplicate, remove } = useProjectActions();
  const { id, title, lineCount, cast, latestRender, updatedAt } = project;
  return (
    <li className="group relative min-w-0">
      <Link to={`/projects/${id}`} className="block rounded-2xl">
        <PosterFrame
          render={latestRender}
          cast={cast.flatMap((entry) => characters.get(entry) ?? [])}
        />
        <span dir="auto" className="mt-2.5 line-clamp-2 pr-9 font-medium group-hover:underline">
          {title || 'Untitled'}
        </span>
      </Link>
      <p className="pr-9 text-ink-faint text-sm">
        {lineCount === 0 ? 'No lines yet' : plural(lineCount, 'line')}, {formatAgo(updatedAt)}
      </p>
      <Menu
        trigger={
          <button
            type="button"
            aria-label={`Actions for ${title || 'untitled project'}`}
            className="hit absolute right-0 bottom-1 grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-sunken hover:text-ink"
          >
            <Ellipsis aria-hidden className="size-5" />
          </button>
        }
      >
        <MenuItem icon={<Copy aria-hidden />} onSelect={() => duplicate.mutate({ id })}>
          Duplicate
        </MenuItem>
        <MenuItem icon={<Trash2 aria-hidden />} danger onSelect={() => remove({ id, title })}>
          Delete
        </MenuItem>
      </Menu>
    </li>
  );
}
