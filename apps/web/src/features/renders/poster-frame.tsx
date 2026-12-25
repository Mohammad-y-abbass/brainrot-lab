import type { Character, Render } from '@brainrot-lab/shared';
import { Play, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { CharacterArt } from '../stage/character-art';
import { describeRender, isActive } from './render-state';

interface PosterFrameProps {
  render: Render | null;
  /** Drawn when there is no poster yet. */
  cast?: readonly Character[];
  className?: string;
}

/** A video's still frame with its state on it. Without a video, the cast poses instead. */
export function PosterFrame({ render, cast = [], className }: PosterFrameProps) {
  const poster = render?.status === 'completed' ? render.posterUrl : null;
  return (
    <span
      className={cn(
        'relative block aspect-[4/5] overflow-hidden rounded-2xl bg-sunken',
        render?.status === 'running' && 'ring-2 ring-accent',
        render?.status === 'queued' &&
          'outline-2 outline-line-strong outline-dashed outline-offset-2',
        className,
      )}
    >
      {poster ? (
        <img src={poster} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <span
          className={cn(
            'absolute inset-x-0 flex h-3/5 items-end justify-center gap-1 px-3',
            isActive(render) ? 'bottom-14' : 'bottom-0',
          )}
        >
          {cast.slice(0, 2).map((character) => (
            <span key={character.id} className="flex h-full min-w-0 items-end">
              <CharacterArt character={character} />
            </span>
          ))}
        </span>
      )}
      {render && <RenderBadge render={render} />}
    </span>
  );
}

const BADGE =
  'absolute left-2 bottom-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md bg-black/80 px-2 py-0.5 font-medium text-ink text-xs tabular-nums';

function RenderBadge({ render }: { render: Render }) {
  if (isActive(render)) {
    const percent = Math.round(render.progress * 100);
    return (
      <span className="absolute inset-x-0 bottom-0 bg-canvas px-3 pt-2.5 pb-3 text-sm">
        <span className="flex justify-between gap-2">
          <span className="truncate">{describeRender(render)}</span>
          <span className="tabular-nums">{percent}%</span>
        </span>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-raised-hover">
          <span
            className="block h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${percent}%` }}
          />
        </span>
      </span>
    );
  }
  if (render.status === 'completed') {
    return (
      <span className={BADGE}>
        <Play aria-hidden fill="currentColor" className="size-3" />
        <span className="sr-only">Video ready, </span>
        {render.duration === null ? 'Ready' : formatDuration(render.duration)}
      </span>
    );
  }
  return (
    <span className={cn(BADGE, render.status === 'failed' && 'text-danger')}>
      {render.status === 'failed' && <TriangleAlert aria-hidden className="size-3.5" />}
      {describeRender(render)}
    </span>
  );
}
