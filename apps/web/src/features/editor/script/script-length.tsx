import { estimateDuration } from '@brainrot-lab/shared';
import { formatDuration, plural } from '@/lib/format';
import { useEditor } from '../state/context';

/** Estimated length on a scale where the notch marks the target. */
export function ScriptLength() {
  const lines = useEditor((state) => state.doc.lines);
  const target = useEditor((state) => state.doc.brief.duration);
  const gap = useEditor((state) => state.doc.video.lineGap);
  const length = estimateDuration(lines, gap);
  const scale = Math.max(target * 1.25, length);
  const off = length / target - 1;
  const verdict =
    lines.length === 0
      ? `Aiming for ${formatDuration(target)}`
      : off > 0.15
        ? `${formatDuration(length - target)} over your ${formatDuration(target)} target`
        : off < -0.15
          ? `${formatDuration(target - length)} short of your ${formatDuration(target)} target`
          : `On target for ${formatDuration(target)}`;

  return (
    <div className="min-w-0 flex-1">
      <p className="truncate text-ink-soft text-sm">
        <span className="font-semibold text-ink">
          {plural(lines.length, 'line')}, about {formatDuration(length)}
        </span>
        <span className="mx-1.5 text-ink-faint">·</span>
        {verdict}
      </p>
      <div aria-hidden className="relative mt-2 h-1 max-w-72 rounded-full bg-sunken">
        <div
          className="h-full rounded-full bg-ink-soft transition-[width] duration-300"
          style={{ width: `${(length / scale) * 100}%` }}
        />
        <div
          className="absolute -top-1 h-3 w-0.5 rounded-full bg-ink"
          style={{ left: `${(target / scale) * 100}%` }}
        />
      </div>
    </div>
  );
}
