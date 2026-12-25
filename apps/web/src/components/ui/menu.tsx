import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface MenuProps {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  className?: string;
}

export function Menu({ trigger, children, align = 'end', className }: MenuProps) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            'z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 max-w-[calc(100vw-1.5rem)] animate-fade overflow-y-auto rounded-xl bg-surface p-1.5 shadow-pop',
            className,
          )}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const ITEM =
  'flex min-h-9 w-full cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 text-base text-ink outline-none data-disabled:cursor-not-allowed data-highlighted:bg-sunken data-disabled:text-ink-faint touch:min-h-11 [&_svg]:size-[1.125rem] [&_svg]:shrink-0';

interface MenuItemProps extends ComponentProps<typeof DropdownMenu.Item> {
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
}

export function MenuItem({ icon, shortcut, danger, className, children, ...props }: MenuItemProps) {
  return (
    <DropdownMenu.Item className={cn(ITEM, danger && 'text-danger', className)} {...props}>
      {icon}
      <span className="flex-1">{children}</span>
      {shortcut && <kbd className="font-sans text-ink-faint text-xs touch:hidden">{shortcut}</kbd>}
    </DropdownMenu.Item>
  );
}

export function MenuOption({
  icon,
  children,
  className,
  ...props
}: ComponentProps<typeof DropdownMenu.RadioItem> & { icon?: ReactNode }) {
  return (
    <DropdownMenu.RadioItem className={cn(ITEM, className)} {...props}>
      {icon}
      <span className="flex-1">{children}</span>
      <DropdownMenu.ItemIndicator>
        <Check aria-hidden />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}

export const MenuOptions = DropdownMenu.RadioGroup;

export function MenuDivider() {
  return <DropdownMenu.Separator className="mx-2 my-1.5 h-px bg-line" />;
}

/** Plain text in a menu, for saying why there is nothing to choose. */
export function MenuNote({ children }: { children: ReactNode }) {
  return <p className="max-w-64 px-2.5 py-2 text-ink-soft text-sm">{children}</p>;
}
