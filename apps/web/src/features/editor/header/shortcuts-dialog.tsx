import { Dialog } from '@/components/ui/dialog';
import { MOD } from '@/lib/platform';

const SHORTCUTS: [keys: string, action: string][] = [
  ['Enter', 'Add a line below'],
  ['Backspace', 'Delete an empty line'],
  ['Alt ↑ / Alt ↓', 'Move the line'],
  [`${MOD} D`, 'Duplicate the line'],
  [`${MOD} Z`, 'Undo'],
  [`${MOD} Shift Z`, 'Redo'],
  ['Space', 'Play or pause, outside a text field'],
  [`${MOD} S`, 'Save now'],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="sm"
      title="Keyboard shortcuts"
    >
      <dl className="divide-y">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="flex items-center justify-between gap-4 py-2.5">
            <dt>{action}</dt>
            <dd className="shrink-0 rounded-md bg-sunken px-2 py-0.5 font-medium text-sm">
              {keys}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
