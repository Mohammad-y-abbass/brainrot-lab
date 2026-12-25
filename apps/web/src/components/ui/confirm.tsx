import { AlertDialog } from 'radix-ui';
import { create } from 'zustand';
import { useReturnFocus } from '@/lib/return-focus';
import { Button } from './button';

interface ConfirmOptions {
  title: string;
  body: string;
  /** Says what happens, such as "Delete video". */
  action: string;
  danger?: boolean;
}

interface ConfirmState {
  request: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null;
}
const useConfirm = create<ConfirmState>(() => ({ request: null }));

/** Asks before something that is hard to reverse. Resolves to the answer. */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => useConfirm.setState({ request: { ...options, resolve } }));
}

function answer(ok: boolean): void {
  useConfirm.getState().request?.resolve(ok);
  useConfirm.setState({ request: null });
}

export function ConfirmHost() {
  const request = useConfirm((state) => state.request);
  const returnFocus = useReturnFocus();
  return (
    <AlertDialog.Root open={request !== null} onOpenChange={(open) => !open && answer(false)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[60] animate-fade bg-scrim" />
        <AlertDialog.Content
          onOpenAutoFocus={returnFocus.remember}
          onCloseAutoFocus={returnFocus.restore}
          className="fixed top-1/2 left-1/2 z-[60] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 animate-fade rounded-2xl bg-surface p-6 shadow-pop focus:outline-none"
        >
          <AlertDialog.Title className="font-display text-xl">{request?.title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-ink-soft">
            {request?.body}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button>Cancel</Button>
            </AlertDialog.Cancel>
            <Button variant={request?.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
              {request?.action}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
