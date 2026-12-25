import { X } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { useMediaQuery } from '@/lib/hooks';
import { PanelBody } from '../panels/panel-body';
import { PANELS, type PanelId } from '../panels/registry';
import { StageView } from '../stage-view';
import { ScriptColumn, type ScriptProps } from './script-column';

interface LayoutProps {
  script: ScriptProps;
  renderButton: ReactNode;
}

/** Conversation, stage and style side by side. On tablets the style panel opens as a dialog. */
export function FullLayout({ script }: LayoutProps) {
  const hasRoom = useMediaQuery('(width >= 75rem)');
  const [panel, setPanel] = useState<PanelId | null>(hasRoom ? 'captions' : null);
  const label = PANELS.find((entry) => entry.id === panel)?.label ?? '';
  const toggle = (id: PanelId) => setPanel(panel === id ? null : id);

  return (
    <div className="flex min-h-0 flex-1">
      <ScriptColumn {...script} />
      <section
        aria-label="Stage"
        className="flex w-[42%] max-w-[34rem] shrink-0 flex-col bg-surface p-4 lg:p-6 xl:w-[30%] 2xl:w-[32%] 2xl:max-w-[42rem]"
      >
        <StageView />
      </section>
      {panel && hasRoom && (
        <aside aria-label={label} className="flex w-88 shrink-0 flex-col border-l 2xl:w-104">
          <div className="flex h-14 shrink-0 items-center justify-between pr-3 pl-5">
            <h2 className="text-xl">{label}</h2>
            <IconButton label={`Close ${label.toLowerCase()}`} onClick={() => setPanel(null)}>
              <X aria-hidden />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-2 pb-8">
            <PanelBody key={panel} id={panel} />
          </div>
        </aside>
      )}
      <nav
        aria-label="Style"
        className="flex w-22 shrink-0 flex-col items-stretch gap-1 overflow-y-auto border-l px-1.5 py-2"
      >
        {PANELS.map(({ id, label: name, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={panel === id}
            onClick={() => toggle(id)}
            className={cn(
              'flex h-14 flex-col items-center justify-center gap-1 rounded-lg font-medium text-ink-soft text-xs transition-colors hover:bg-sunken hover:text-ink',
              panel === id && 'bg-raised text-ink hover:bg-raised',
            )}
          >
            <Icon aria-hidden className="size-5" />
            <span className="max-w-full truncate text-xs">{name}</span>
          </button>
        ))}
      </nav>
      {!hasRoom && (
        <Dialog
          open={panel !== null}
          onOpenChange={(open) => !open && setPanel(null)}
          title={label}
          size="sm"
        >
          {panel && <PanelBody key={panel} id={panel} />}
        </Dialog>
      )}
    </div>
  );
}
