import type { Render } from '@brainrot-lab/shared';
import { isActive } from '../../renders/render-state';

/** The line under the editor's header. While a render runs, it fills up. */
export function RenderLine({ render }: { render: Render | null | undefined }) {
  const running = isActive(render);
  return (
    <div aria-hidden className={running ? 'h-0.5 shrink-0 bg-raised' : 'h-px shrink-0 bg-line'}>
      {running && (
        <div
          className="h-full  bg-accent transition-[width] duration-500"
          style={{ width: `${render.progress * 100}%` }}
        />
      )}
    </div>
  );
}
