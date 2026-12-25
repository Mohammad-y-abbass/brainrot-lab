import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { Dialog } from '@/components/ui/dialog';
import { Menu, MenuItem } from '@/components/ui/menu';

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Provider>
      <button type="button" onClick={() => setOpen(true)}>
        Open it
      </button>
      <Menu trigger={<button type="button">More</button>}>
        <MenuItem onSelect={() => setOpen(true)}>Open from here</MenuItem>
      </Menu>
      <Dialog open={open} onOpenChange={setOpen} title="A dialog">
        Hello
      </Dialog>
    </Tooltip.Provider>
  );
}

it('gives the focus back to the button that opened a dialog', async () => {
  const user = userEvent.setup();
  render(<Page />);
  await user.click(screen.getByRole('button', { name: 'Open it' }));
  await screen.findByRole('dialog');
  await user.keyboard('{Escape}');
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open it' })),
  );
});

it('gives the focus back to the menu button when a menu item opened the dialog', async () => {
  const user = userEvent.setup();
  render(<Page />);
  await user.click(screen.getByRole('button', { name: 'More' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Open from here' }));
  await screen.findByRole('dialog');
  await user.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More' })),
  );
});
