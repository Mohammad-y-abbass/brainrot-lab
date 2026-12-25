import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { expect, it, vi } from 'vitest';
import { Combobox } from '@/components/ui/combobox';
import { Dialog } from '@/components/ui/dialog';

it('closes the list with the first Escape and the dialog with the second', async () => {
  const onOpenChange = vi.fn();
  const options = [{ value: 'a', label: 'Model A' }];
  render(
    <Tooltip.Provider>
      <Dialog open onOpenChange={onOpenChange} title="Connect">
        <Combobox value="" options={options} onChange={() => {}} />
      </Dialog>
    </Tooltip.Provider>,
  );
  await userEvent.click(screen.getByRole('combobox'));
  expect(screen.getByRole('option')).toBeTruthy();
  await userEvent.keyboard('{Escape}');
  expect(screen.queryByRole('option')).toBeNull();
  expect(onOpenChange).not.toHaveBeenCalled();
  await userEvent.keyboard('{Escape}');
  expect(onOpenChange).toHaveBeenCalledWith(false);
});
