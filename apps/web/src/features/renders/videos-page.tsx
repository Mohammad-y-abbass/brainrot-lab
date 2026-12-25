import type { Render } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { Clapperboard, RotateCw, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button, IconButton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, LoadError, Skeleton } from '@/components/ui/feedback';
import { formatAgo, formatBytes, QUALITY_INFO } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { queries } from '@/lib/queries';
import { useCharacters } from '../characters/use-characters';
import { TILE_GRID } from '../home/project-list';
import { DownloadLinks } from './download-links';
import { PosterFrame } from './poster-frame';
import { RenderNote } from './render-note';
import { isActive } from './render-state';
import { useRenderActions } from './use-render-actions';
import { VideoPlayer } from './video-player';

export default function VideosPage() {
  useDocumentTitle('Videos');
  const { data: renders, error, refetch } = useQuery(queries.renders());
  const [openId, setOpenId] = useState<string | null>(null);
  const open = renders?.find((render) => render.id === openId) ?? null;
  const active = renders?.filter(isActive) ?? [];
  const rest = renders?.filter((render) => !isActive(render)) ?? [];

  return (
    <main className="px-gutter mx-auto w-full max-w-[76rem] pt-6 pb-16 sm:pt-10">
      <h1 className="text-3xl">Videos</h1>
      {error && !renders && <LoadError what="your videos" error={error} onRetry={refetch} />}
      {!renders && !error && (
        <div className={`mt-6 ${TILE_GRID}`}>
          {['a', 'b', 'c', 'd'].map((key) => (
            <Skeleton key={key} className="aspect-[4/5] rounded-2xl" />
          ))}
        </div>
      )}
      {renders?.length === 0 && (
        <EmptyState
          title="No videos yet"
          action={
            <Button asChild>
              <Link to="/">
                <Clapperboard aria-hidden /> Start a video
              </Link>
            </Button>
          }
        >
          Open a project and press “Render video”. It will be here to watch and download.
        </EmptyState>
      )}
      {active.length > 0 && <VideoGrid title="Rendering now" renders={active} onOpen={setOpenId} />}
      {rest.length > 0 && (
        <VideoGrid
          title={active.length > 0 ? 'Finished' : undefined}
          renders={rest}
          onOpen={setOpenId}
        />
      )}
      <VideoDialog render={open} onClose={() => setOpenId(null)} />
    </main>
  );
}

interface VideoGridProps {
  title?: string;
  renders: Render[];
  onOpen: (id: string) => void;
}

function VideoGrid({ title, renders, onOpen }: VideoGridProps) {
  return (
    <section className="mt-7">
      {title && <h2 className="mb-4 text-2xl">{title}</h2>}
      <ul className={TILE_GRID}>
        {renders.map((render) => (
          <VideoTile key={render.id} render={render} onOpen={() => onOpen(render.id)} />
        ))}
      </ul>
    </section>
  );
}

function VideoTile({ render, onOpen }: { render: Render; onOpen: () => void }) {
  const { cancel, retry, remove } = useRenderActions();
  const { byId } = useCharacters();
  const { data: projects } = useQuery(queries.projects());
  const cast = projects
    ?.find((project) => project.id === render.projectId)
    ?.cast.flatMap((id) => byId.get(id) ?? []);
  const title = render.projectTitle || 'Untitled';
  const details = [
    QUALITY_INFO[render.quality].label,
    render.size !== null && formatBytes(render.size),
    formatAgo(render.finishedAt ?? render.createdAt),
  ].filter(Boolean);
  const caption = (
    <>
      <PosterFrame render={render} cast={cast} />
      <span className="mt-2.5 line-clamp-2 font-medium group-hover:underline">{title}</span>
    </>
  );
  return (
    <li className="group min-w-0">
      {render.status === 'completed' ? (
        <button
          type="button"
          aria-label={`Watch ${title}`}
          onClick={onOpen}
          className="block w-full rounded-2xl text-left"
        >
          {caption}
        </button>
      ) : (
        <Link to={`/projects/${render.projectId}`} className="block rounded-2xl">
          {caption}
        </Link>
      )}
      <p className="text-ink-faint text-sm">{details.join(', ')}</p>
      {render.error && <p className="mt-1 text-danger text-sm">{render.error}</p>}
      {render.status !== 'completed' && (
        <div className="mt-1.5 -ml-1 flex items-center gap-1">
          {isActive(render) ? (
            <Button size="sm" variant="ghost" onClick={() => cancel.mutate(render.id)}>
              <X aria-hidden /> Cancel
            </Button>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => retry.mutate(render.id)}>
                <RotateCw aria-hidden /> Try again
              </Button>
              <IconButton label={`Delete ${title}`} onClick={() => remove(render)}>
                <Trash2 aria-hidden />
              </IconButton>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function VideoDialog({ render, onClose }: { render: Render | null; onClose: () => void }) {
  const { remove } = useRenderActions();
  if (!render) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={render.projectTitle || 'Untitled'}
      size="md"
      footer={
        <>
          <span className="flex gap-1 sm:mr-auto">
            <IconButton
              label="Delete video"
              onClick={async () => {
                if (await remove(render)) onClose();
              }}
            >
              <Trash2 aria-hidden />
            </IconButton>
            <Button variant="ghost" asChild>
              <Link to={`/projects/${render.projectId}`}>Open project</Link>
            </Button>
          </span>
          <DownloadLinks render={render} />
        </>
      }
    >
      <RenderNote render={render} />
      <VideoPlayer render={render} />
    </Dialog>
  );
}
