import { useMemo } from 'react';

let lastFocused: HTMLElement | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', ({ target }) => {
    if (target instanceof HTMLElement) lastFocused = target;
  });
}

/** What the person used to open something. A menu closes by then, so its button stands in. */
function opener(): HTMLElement | null {
  const menu = lastFocused?.closest('[role="menu"]');
  const button = menu?.getAttribute('aria-labelledby');
  return button ? document.getElementById(button) : lastFocused;
}

/**
 * Dialogs here open from state, not from a trigger, so Radix has nowhere to send the focus back to.
 * Call `remember` before the dialog takes the focus and `restore` when it closes.
 */
export function useReturnFocus() {
  return useMemo(() => {
    let from: HTMLElement | null = null;
    return {
      remember: () => {
        from = opener();
      },
      restore: (event: Event) => {
        // What opened the dialog may be gone, such as the menu of a deleted project.
        if (!from?.isConnected) return;
        event.preventDefault();
        from.focus();
      },
    };
  }, []);
}
