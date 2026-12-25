import { LoaderCircle } from 'lucide-react';
import { Slot, Tooltip } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const VARIANTS = {
  primary:
    'bg-accent text-on-accent hover:bg-accent-hover disabled:bg-sunken disabled:text-ink-faint',
  secondary: 'bg-raised text-ink hover:bg-raised-hover disabled:bg-sunken disabled:text-ink-faint',
  ghost:
    'text-ink-soft hover:bg-sunken hover:text-ink disabled:opacity-45 disabled:hover:bg-transparent',
  danger: 'bg-danger text-canvas hover:opacity-90 disabled:opacity-50',
} as const;

const SIZES = {
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-sm touch:h-11 touch:px-3.5',
  md: 'h-10 gap-2 rounded-[10px] px-4 text-base touch:h-11',
  lg: 'h-12 gap-2 rounded-xl px-5 text-lg',
} as const;

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  loading?: boolean;
  /** Renders the single child element (a link, usually) with the button's look. */
  asChild?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  asChild = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(
    'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold transition-colors duration-150 [&_svg]:size-[1.15em] [&_svg]:shrink-0',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'aria-label'> {
  /** Read aloud and shown as a tooltip. */
  label: string;
  /** Extra tooltip text, such as a shortcut. */
  shortcut?: string;
  active?: boolean;
  children: ReactNode;
}

export function IconButton({
  label,
  shortcut,
  active,
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <Tip label={label} shortcut={shortcut}>
      <button
        type="button"
        aria-label={label}
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft transition-colors duration-150 hover:bg-sunken hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent touch:size-11 [&_svg]:size-[1.125rem]',
          active && 'bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Tip>
  );
}

export function Tip({
  label,
  shortcut,
  children,
}: {
  label: string;
  shortcut?: string;
  children: ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          sideOffset={6}
          collisionPadding={8}
          className="z-[70] flex animate-fade items-center gap-2 rounded-md bg-ink px-2 py-1 text-canvas text-xs shadow-pop"
        >
          {label}
          {shortcut && <kbd className="font-sans opacity-70">{shortcut}</kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
