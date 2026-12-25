import { Pause, Play } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, useRef } from 'react';
import { useStore } from 'zustand';
import { IconButton } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { type Playback, segmentAt } from './playback';
import { togglePlayback } from './toggle-playback';

interface TransportProps {
  playback: Playback;
  /** Called when the person jumps to a line. */
  onSelectLine: (lineId: string) => void;
}

const STEP_SECONDS = 1;

/** Play button and a timeline drawn from the conversation: one block per line. */
export function Transport({ playback, onSelectLine }: TransportProps) {
  const { segments, time, playing, duration } = useStore(playback);
  const track = useRef<HTMLDivElement>(null);
  const current = segmentAt(segments, time);
  const empty = duration === 0;

  const seek = (next: number) => {
    playback.seek(next);
    const target = segmentAt(segments, next);
    if (target) onSelectLine(target.lineId);
  };
  const seekToPointer = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (box) seek(((event.clientX - box.left) / box.width) * duration);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowRight: time + STEP_SECONDS,
      ArrowLeft: time - STEP_SECONDS,
      Home: 0,
      End: duration,
    };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    seek(next);
  };

  return (
    <div className="flex items-center gap-3">
      <IconButton
        label={playing ? 'Pause' : 'Play the whole script'}
        disabled={empty}
        onClick={() => togglePlayback(playback)}
        className="rounded-full bg-ink text-canvas hover:bg-ink-soft hover:text-canvas disabled:hover:bg-ink"
      >
        {playing ? (
          <Pause aria-hidden fill="currentColor" />
        ) : (
          <Play aria-hidden fill="currentColor" className="translate-x-px" />
        )}
      </IconButton>
      <div
        ref={track}
        role="slider"
        tabIndex={empty ? -1 : 0}
        aria-label="Position in the video"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        aria-valuetext={`${formatDuration(time)} of ${formatDuration(duration)}`}
        aria-disabled={empty}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          if (empty) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          seekToPointer(event);
        }}
        onPointerMove={(event) => event.buttons === 1 && !empty && seekToPointer(event)}
        className="relative flex h-10 min-w-0 flex-1 cursor-pointer touch-none items-center gap-px rounded-md touch:h-11"
      >
        {empty && <span className="h-2 w-full rounded-full bg-sunken" />}
        {segments.map((segment) => (
          <span
            key={segment.lineId}
            className={cn(
              'min-w-0 rounded-[3px] transition-[height] duration-150',
              segment === current ? 'h-4 bg-accent' : 'h-2 bg-line-strong/70',
            )}
            style={{
              flexGrow: segment.end - segment.start,
              flexBasis: 0,
            }}
          />
        ))}
        {!empty && (
          <span
            aria-hidden
            className="absolute top-1/2 h-7 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink ring-2 ring-surface"
            style={{ left: `${(time / duration) * 100}%` }}
          />
        )}
      </div>
      <span className="shrink-0 font-mono text-ink-soft text-xs">
        {formatDuration(time)} / {formatDuration(duration)}
      </span>
    </div>
  );
}
