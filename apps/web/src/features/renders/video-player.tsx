import { FORMATS, type Render } from '@brainrot-lab/shared';
import { useState } from 'react';
import { Notice } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';

export function VideoPlayer({ render, className }: { render: Render; className?: string }) {
  const [broken, setBroken] = useState(false);
  const { width, height } = FORMATS[render.format];
  if (broken) {
    return (
      <Notice tone="danger">
        This video won’t play. The file may have been removed. Render it again to get a new one.
      </Notice>
    );
  }
  return (
    <video
      controls
      playsInline
      preload="metadata"
      src={render.videoUrl ?? undefined}
      poster={render.posterUrl ?? undefined}
      onError={() => setBroken(true)}
      aria-label={render.projectTitle}
      className={cn('mx-auto max-h-[62dvh] max-w-full rounded-xl bg-black', className)}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      <track kind="captions" src={render.vttUrl ?? undefined} label="Captions" />
    </video>
  );
}
