import { Clapperboard, LoaderCircle, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { isActive } from '../../renders/render-state';
import type { ProjectRender } from './use-project-render';

/** Doubles as the progress readout while a render runs. */
export function RenderButton({
  project,
  onClick,
  className,
}: {
  project: ProjectRender;
  onClick: () => void;
  className?: string;
}) {
  const { latest, outdated } = project;
  if (isActive(latest)) {
    const percent = Math.round(latest.progress * 100);
    return (
      <Button onClick={onClick} className={className}>
        <LoaderCircle aria-hidden className="animate-spin" />
        <span className="tabular-nums">Rendering {percent}%</span>
      </Button>
    );
  }
  const ready = latest?.status === 'completed' && !outdated;
  return (
    <Button variant="primary" onClick={onClick} className={className}>
      {ready ? <Play aria-hidden /> : <Clapperboard aria-hidden />}
      {ready ? 'Watch video' : 'Render video'}
    </Button>
  );
}
