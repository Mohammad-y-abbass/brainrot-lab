import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useReturnFocus } from '@/lib/return-focus';
import { IconButton } from './button';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Stays in view below the scrolling content. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Keeps the page behind visible, for sheets that change what is behind them. */
  seeThrough?: boolean;
}

const WIDTHS = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' } as const;

/**
 * Starts in the first text field, except on touch screens, where that would open the keyboard
 * over the dialog. Radix would otherwise pick the close button.
 */
function focusFirstField(event: Event): void {
  event.preventDefault();
  const content = event.currentTarget as HTMLElement;
  const field = window.matchMedia('(pointer: fine)').matches
    ? content.querySelector<HTMLElement>('input:not([type="color"]):not([hidden]), textarea')
    : null;
  (field ?? content).focus();
}

/** Escape closes an open suggestion list first. Radix hears the key before the list does. */
function keepOpenForList(event: globalThis.KeyboardEvent): void {
  if (document.activeElement?.matches('[role="combobox"][aria-expanded="true"]')) {
    event.preventDefault();
  }
}

/** A centred dialog on larger screens and a bottom sheet on phones. */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  seeThrough = false,
}: DialogProps) {
  const returnFocus = useReturnFocus();
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay
          className={cn(
            'fixed inset-0 z-50 animate-fade',
            seeThrough ? 'bg-transparent' : 'bg-scrim',
          )}
        />
        <Radix.Content
          onOpenAutoFocus={(event) => {
            returnFocus.remember();
            focusFirstField(event);
          }}
          onCloseAutoFocus={returnFocus.restore}
          onEscapeKeyDown={keepOpenForList}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed z-50 flex flex-col bg-surface shadow-pop focus:outline-none',
            'inset-x-0 bottom-0 max-h-[92dvh] animate-sheet rounded-t-2xl',
            'sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[min(86dvh,54rem)] sm:w-[calc(100vw-3rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-fade sm:rounded-2xl',
            WIDTHS[size],
            seeThrough && 'max-h-[56dvh] sm:max-h-[56dvh]',
          )}
        >
          <header className="flex items-start gap-3 px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
            <div className="min-w-0 flex-1 pt-1">
              <Radix.Title className="font-display text-2xl">{title}</Radix.Title>
              {description && (
                <Radix.Description className="mt-1 text-ink-soft">{description}</Radix.Description>
              )}
            </div>
            <Radix.Close asChild>
              <IconButton label="Close" className="-mr-2">
                <X aria-hidden />
              </IconButton>
            </Radix.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5 sm:px-6 sm:pb-6">
            {children}
          </div>
          {footer && (
            <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
              {footer}
            </footer>
          )}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
