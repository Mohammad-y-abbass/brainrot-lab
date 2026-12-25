import type { Render, RenderQuality } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { RadioGroup } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice, ProgressBar } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { QUALITY_INFO } from '@/lib/format';
import { queries } from '@/lib/queries';
import { GameplayPrompt } from '../../library/gameplay-prompt';
import { DownloadLinks } from '../../renders/download-links';
import { RenderNote } from '../../renders/render-note';
import { describeRender, isActive } from '../../renders/render-state';
import { useRenderActions } from '../../renders/use-render-actions';
import { VideoPlayer } from '../../renders/video-player';
import type { ProjectRender } from './use-project-render';

interface RenderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectRender;
}

/** One place for a render's whole life: choose quality, watch it progress, get the video. */
export function RenderDialog({ open, onOpenChange, project }: RenderDialogProps) {
  // Null until the person chooses, then whichever they asked for.
  const [wanted, setWanted] = useState<'setup' | 'result' | null>(null);
  const { latest, outdated } = project;
  const showSetup = wanted ? wanted === 'setup' : outdated || latest?.status === 'cancelled';
  const frame = (title: string, body: ReactNode, footer: ReactNode) => (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setWanted(null);
      }}
      title={title}
      footer={footer}
      size={title === READY ? 'md' : 'sm'}
    >
      {body}
    </Dialog>
  );

  if (isActive(latest)) return <RenderProgress render={latest} frame={frame} />;
  if (latest && !showSetup) {
    return <RenderResult render={latest} frame={frame} onAgain={() => setWanted('setup')} />;
  }
  return (
    <RenderSetup
      project={project}
      frame={frame}
      onStarted={() => setWanted(null)}
      onWatch={latest?.status === 'completed' ? () => setWanted('result') : undefined}
    />
  );
}

const READY = 'Your video is ready';
type Frame = (title: string, body: ReactNode, footer: ReactNode) => ReactNode;

function RenderSetup({
  project,
  frame,
  onStarted,
  onWatch,
}: {
  project: ProjectRender;
  frame: Frame;
  onStarted: () => void;
  /** Set when an earlier video can be watched instead. */
  onWatch?: () => void;
}) {
  const { data: settings } = useQuery(queries.settings());
  const { data: status } = useQuery(queries.status());
  const { data: backgrounds } = useQuery(queries.assets('background'));
  const hasGameplay = backgrounds?.length !== 0;
  const [picked, setPicked] = useState<RenderQuality>();
  const { start, hasLines, latest } = project;
  // Starting over after a cancelled render keeps its quality.
  const again = latest?.status === 'cancelled' ? latest.quality : undefined;
  const quality = picked ?? again ?? settings?.defaultQuality ?? 'standard';

  return frame(
    'Render video',
    <div className="flex flex-col gap-4">
      <RadioGroup.Root
        aria-label="Quality"
        value={quality}
        onValueChange={(value) => setPicked(value as RenderQuality)}
        className="flex flex-col gap-1"
      >
        {(Object.keys(QUALITY_INFO) as RenderQuality[]).map((option) => (
          <RadioGroup.Item
            key={option}
            value={option}
            className="group flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-left hover:bg-sunken data-[state=checked]:bg-sunken"
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full border-2 border-line-strong group-data-[state=checked]:border-accent">
              <RadioGroup.Indicator className="size-2.5 rounded-full bg-accent" />
            </span>
            <span>
              <span className="block font-semibold">{QUALITY_INFO[option].label}</span>
              <span className="block text-ink-soft text-sm">{QUALITY_INFO[option].hint}</span>
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {status && !status.setup.tts && (
        <Notice
          action={
            <Link to="/settings/voices" className="font-semibold text-ink underline">
              Set up voices
            </Link>
          }
        >
          No voice service is connected, so characters can’t speak yet.
        </Notice>
      )}
      {status && !status.ffmpeg.ok && (
        <Notice tone="danger">
          FFmpeg isn’t installed on the server. Install it, then restart Brainrot Lab to render.
        </Notice>
      )}
      {!hasGameplay && <GameplayPrompt />}
      {!hasLines && <Notice>Write at least one line first.</Notice>}
      {start.error && <Notice tone="danger">{errorMessage(start.error)}</Notice>}
    </div>,
    <>
      {onWatch && (
        <Button variant="ghost" onClick={onWatch} className="mr-auto">
          Watch the last video
        </Button>
      )}
      <Button
        variant="primary"
        disabled={!hasLines || !hasGameplay}
        loading={start.isPending}
        onClick={() => start.mutate(quality, { onSuccess: onStarted })}
      >
        Render video
      </Button>
    </>,
  );
}

function RenderProgress({ render, frame }: { render: Render; frame: Frame }) {
  const { cancel } = useRenderActions();
  return frame(
    'Rendering your video',
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{describeRender(render)}</p>
        <p className="font-display text-3xl tabular-nums">{Math.round(render.progress * 100)}%</p>
      </div>
      <ProgressBar value={render.progress} label="Render progress" className="mt-3 h-2" />
      <p aria-live="polite" className="mt-3 text-ink-soft">
        {/* The server may repeat the stage in its own words, which is not worth a second line. */}
        {render.message && render.message !== describeRender(render)
          ? render.message
          : 'This runs in the background.'}
      </p>
      <p className="mt-1 text-ink-faint text-sm">
        You can keep editing or leave this page. Changes you make now go into the next render.
      </p>
    </div>,
    <Button loading={cancel.isPending} onClick={() => cancel.mutate(render.id)}>
      Cancel render
    </Button>,
  );
}

function RenderResult({
  render,
  frame,
  onAgain,
}: {
  render: Render;
  frame: Frame;
  onAgain: () => void;
}) {
  const { retry } = useRenderActions();
  if (render.status === 'failed') {
    return frame(
      'The render didn’t finish',
      <Notice tone="danger">
        {render.error ?? 'The server stopped before the video was done. Try again.'}
      </Notice>,
      <>
        <Button onClick={onAgain}>Change quality</Button>
        <Button variant="primary" loading={retry.isPending} onClick={() => retry.mutate(render.id)}>
          Try again
        </Button>
      </>,
    );
  }
  return frame(
    READY,
    <>
      <RenderNote render={render} />
      <VideoPlayer render={render} />
    </>,
    <>
      <Button variant="ghost" onClick={onAgain} className="sm:mr-auto">
        Render again
      </Button>
      <DownloadLinks render={render} />
    </>,
  );
}
