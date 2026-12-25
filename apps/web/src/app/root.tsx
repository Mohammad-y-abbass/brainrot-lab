import { Tooltip } from 'radix-ui';
import { Outlet, ScrollRestoration, useNavigation } from 'react-router';
import { Toaster } from 'sonner';
import { ConfirmHost } from '@/components/ui/confirm';
import { Gate } from './gate';
import { LiveUpdates } from './live-updates';
import { BottomBar, TopBar } from './navigation';

export function Root() {
  return (
    <Tooltip.Provider delayDuration={350}>
      <Gate>
        <LiveUpdates />
        <LoadingLine />
        <Outlet />
      </Gate>
      <ConfirmHost />
      <Toaster
        theme="dark"
        position="bottom-center"
        offset={24}
        mobileOffset={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        toastOptions={{
          style: {
            fontFamily: 'var(--font-sans)',
            background: 'var(--color-raised)',
            borderColor: 'var(--color-line-strong)',
            color: 'var(--color-ink)',
          },
        }}
      />
      <ScrollRestoration />
    </Tooltip.Provider>
  );
}

/** Every page except the editor, which needs the whole screen. */
export function Shell() {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a
        href="#content"
        className="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-ink px-4 py-2.5 font-semibold text-canvas focus:translate-y-0"
      >
        Skip to content
      </a>
      <TopBar />
      <div id="content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </div>
      <BottomBar />
    </div>
  );
}

function LoadingLine() {
  const { state } = useNavigation();
  if (state !== 'loading') return null;
  return <div className="fixed inset-x-0 top-0 z-50 h-0.5 animate-pulse bg-accent" />;
}
