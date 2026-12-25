import { ChevronRight } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { PanelBody } from '../panels/panel-body';
import { PANELS, type PanelId } from '../panels/registry';
import { StageView } from '../stage-view';
import { useEditor } from '../state/context';
import { ScriptColumn, type ScriptProps } from './script-column';

const TABS = [
  { value: 'script', label: 'Script' },
  { value: 'stage', label: 'Stage' },
  { value: 'style', label: 'Style' },
] as const;

/** One thing at a time, with the tabs and the render button always under the thumb. */
export function PhoneLayout({
  script,
  renderButton,
}: {
  script: ScriptProps;
  renderButton: ReactNode;
}) {
  const [tab, setTab] = useState('script');
  return (
    <Tabs.Root value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
      {/* Stays mounted so a suggestion or a half-typed line survives a look at the stage. */}
      <Tabs.Content
        value="script"
        forceMount
        className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
      >
        <ScriptColumn {...script} />
      </Tabs.Content>
      <Tabs.Content value="stage" className="min-h-0 flex-1 p-4 data-[state=inactive]:hidden">
        <StageView />
      </Tabs.Content>
      <Tabs.Content
        value="style"
        className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
      >
        <StyleTab />
      </Tabs.Content>
      <div className="flex shrink-0 items-center gap-3 border-t bg-surface px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <Tabs.List
          aria-label="Editor views"
          className="flex min-w-0 flex-1 rounded-[10px] bg-sunken p-0.5"
        >
          {TABS.map(({ value, label }) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className="h-10 min-w-0 flex-1 rounded-lg font-medium text-ink-soft text-sm data-[state=active]:bg-raised data-[state=active]:font-semibold data-[state=active]:text-ink"
            >
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {renderButton}
      </div>
    </Tabs.Root>
  );
}

/** The stage stays visible above the sheets, so every style change can be seen as it is made. */
function StyleTab() {
  const [panel, setPanel] = useState<PanelId | null>(null);
  const doc = useEditor((state) => state.doc);
  const open = PANELS.find((entry) => entry.id === panel);
  return (
    <>
      <div className="h-[34dvh] shrink-0 bg-surface p-3">
        <StageView controls={false} />
      </div>
      <ul className="min-h-0 flex-1 divide-y overflow-y-auto px-4">
        {PANELS.map(({ id, label, icon: Icon, summary }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => setPanel(id)}
              className="flex min-h-14 w-full items-center gap-3.5 text-left"
            >
              <Icon aria-hidden className="size-5 text-ink-soft" />
              <span className="font-semibold">{label}</span>
              <span className="min-w-0 flex-1 truncate text-right text-ink-soft text-sm">
                {summary(doc)}
              </span>
              <ChevronRight aria-hidden className="size-4 text-ink-faint" />
            </button>
          </li>
        ))}
      </ul>
      <Dialog
        open={panel !== null}
        onOpenChange={(next) => !next && setPanel(null)}
        title={open?.label ?? ''}
        seeThrough
      >
        {panel && <PanelBody key={panel} id={panel} />}
      </Dialog>
    </>
  );
}
