import type { SystemStatus } from '@brainrot-lab/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { Logo } from '@/components/ui/logo';
import { onUnauthorized } from '@/lib/api';
import { queries } from '@/lib/queries';
import { LoginPage } from '../features/auth/login-page';
import { ServerDown } from './server-down';

const RETRY_MS = 3000;

/** Decides whether the app can open: the server must answer and the person must be signed in. */
export function Gate({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const { data: status, errorUpdateCount } = useQuery({
    ...queries.status(),
    retry: false,
    refetchInterval: (query) => (query.state.data ? false : RETRY_MS),
  });

  useEffect(
    () =>
      onUnauthorized(() => {
        client.setQueryData<SystemStatus>(queries.status().queryKey, (current) =>
          current?.auth.enabled
            ? { ...current, auth: { ...current.auth, authenticated: false } }
            : current,
        );
      }),
    [client],
  );

  if (!status) {
    // The error itself clears during each new attempt, so count failures to keep the page steady.
    if (errorUpdateCount > 0) return <ServerDown />;
    return (
      <div
        role="status"
        aria-label="Opening Brainrot Lab"
        className="grid min-h-dvh place-items-center"
      >
        <Logo className="size-14 animate-pulse" />
      </div>
    );
  }
  if (status.auth.enabled && !status.auth.authenticated) return <LoginPage />;
  return children;
}
