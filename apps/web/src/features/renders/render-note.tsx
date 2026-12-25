import type { Render } from '@brainrot-lab/shared';
import { Notice } from '@/components/ui/feedback';

const NOTHING_TO_SAY = new Set(['', 'Ready']);

/** A finished video can still come with a warning, such as captions that were only estimated. */
export function RenderNote({ render }: { render: Render }) {
  if (render.status !== 'completed' || NOTHING_TO_SAY.has(render.message)) return null;
  return <Notice className="mb-4">{render.message}</Notice>;
}
