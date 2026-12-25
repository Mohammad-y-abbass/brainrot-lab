import { CircleAlert, LoaderCircle, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Logo } from './logo';

export function Spinner({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-ink-soft', className)}>
      <LoaderCircle className="size-5 animate-spin text-accent" aria-hidden />
      <span>{label}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-sunken', className)} />;
}

interface EmptyStateProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** Replaces the sleepy brain. */
  art?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  children,
  action,
  art = <Logo className="size-20" />,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex max-w-md flex-col items-start py-10', className)}>
      <div className="mb-5">{art}</div>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-1.5 text-ink-soft">{children}</p>
      {action && <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function LoadError({
  what,
  error,
  onRetry,
  className,
}: {
  /** What failed to load, such as "your videos". */
  what: string;
  error: unknown;
  onRetry: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('flex max-w-md flex-col items-start py-10', className)}>
      <h2 className="text-2xl">Couldn’t load {what}</h2>
      <p className="mt-1.5 text-ink-soft">{errorMessage(error)}</p>
      <Button className="mt-5" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

interface NoticeProps {
  tone?: 'info' | 'danger';
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Notice({ tone = 'info', children, action, className }: NoticeProps) {
  const Icon = tone === 'danger' ? TriangleAlert : CircleAlert;
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 text-sm',
        tone === 'danger' ? 'bg-danger-soft text-ink' : 'bg-sunken text-ink-soft',
        className,
      )}
    >
      <div className="flex min-w-48 flex-1 items-start gap-2.5">
        <Icon
          aria-hidden
          className={cn('mt-px size-[1.125rem] shrink-0', tone === 'danger' && 'text-danger')}
        />
        <div className="min-w-0">{children}</div>
      </div>
      {action}
    </div>
  );
}

export function ProgressBar({
  value,
  label,
  className,
}: {
  /** 0 to 1. Omit while the length is unknown. */
  value?: number;
  label: string;
  className?: string;
}) {
  const percent = value === undefined ? undefined : Math.round(value * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn('h-1.5 overflow-hidden rounded-full bg-raised', className)}
    >
      <div
        className={cn(
          'h-full rounded-full bg-accent transition-[width] duration-500',
          percent === undefined && 'w-1/3 animate-pulse',
        )}
        style={percent === undefined ? undefined : { width: `${percent}%` }}
      />
    </div>
  );
}
