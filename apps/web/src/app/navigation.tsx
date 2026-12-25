import { useQuery } from '@tanstack/react-query';
import { Clapperboard, House, type LucideIcon, Settings, Shapes } from 'lucide-react';
import { Link, NavLink } from 'react-router';
import { Logo } from '@/components/ui/logo';
import { cn } from '@/lib/cn';
import { queries } from '@/lib/queries';
import { isActive as isRendering } from '../features/renders/render-state';
import { ConnectionBanner } from './connection-banner';

const PLACES: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Projects', icon: House, end: true },
  { to: '/videos', label: 'Videos', icon: Clapperboard },
  { to: '/library', label: 'Library', icon: Shapes },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function useRenderingCount(): number {
  const { data } = useQuery({
    ...queries.renders(),
    select: (renders) => renders.filter(isRendering).length,
  });
  return data ?? 0;
}

function RenderCount({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span
      className={cn(
        'grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 font-semibold text-on-accent text-xs tabular-nums',
        className,
      )}
    >
      {count}
      <span className="sr-only"> rendering</span>
    </span>
  );
}

export function TopBar() {
  const rendering = useRenderingCount();
  return (
    <header className="sticky top-0 z-30 bg-canvas pt-[env(safe-area-inset-top)]">
      <ConnectionBanner />
      <div className="px-gutter mx-auto flex h-14 max-w-[76rem] items-center gap-8 md:h-16">
        <Link to="/" className="hit flex items-center gap-2.5 rounded-lg">
          <Logo className="size-8" />
          <span className="font-display text-lg">Brainrot Lab</span>
        </Link>
        <nav aria-label="Main" className="flex flex-1 gap-1 max-md:hidden">
          {PLACES.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex h-9 items-center gap-2 rounded-lg px-3 font-medium text-ink-soft transition-colors hover:bg-surface hover:text-ink',
                  isActive && 'bg-raised text-ink hover:bg-raised',
                )
              }
            >
              {label}
              {to === '/videos' && <RenderCount count={rendering} />}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function BottomBar() {
  const rendering = useRenderingCount();
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 z-30 mt-auto border-t bg-surface pb-safe md:hidden"
    >
      <ul className="grid grid-cols-4">
        {PLACES.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'relative flex h-15 flex-col items-center justify-center gap-0.5 font-medium text-ink-soft text-xs focus-visible:-outline-offset-2',
                  isActive &&
                    'font-semibold text-ink before:absolute before:top-0 before:h-0.5 before:w-10 before:rounded-b before:bg-accent',
                )
              }
            >
              <Icon aria-hidden className="size-[1.375rem]" />
              {label}
              {to === '/videos' && (
                <RenderCount count={rendering} className="absolute top-1 left-1/2 ml-1.5" />
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
