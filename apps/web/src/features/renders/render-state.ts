import type { Render } from '@brainrot-lab/shared';

type ActiveRender = Render & { status: 'queued' | 'running' };

export function isActive(render: Render | null | undefined): render is ActiveRender {
  return render?.status === 'queued' || render?.status === 'running';
}

const STAGES: Record<Render['stage'], string> = {
  queued: 'Waiting to start',
  voices: 'Recording voices',
  video: 'Making the picture',
  done: 'Finished',
};

/** What is happening to a render right now, in a few words. */
export function describeRender(render: Render): string {
  switch (render.status) {
    case 'queued':
      return 'Waiting to start';
    case 'running':
      return STAGES[render.stage];
    case 'completed':
      return 'Ready';
    case 'failed':
      return 'Render failed';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function downloadUrl(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}download=1`;
}
