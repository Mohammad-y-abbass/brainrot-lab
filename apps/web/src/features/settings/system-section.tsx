import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { api, errorMessage } from '@/lib/api';
import { useConnection } from '@/lib/events';
import { formatBytes } from '@/lib/format';
import { queries } from '@/lib/queries';
import { SettingsSection } from './section';

const CONNECTION = {
  connecting: 'Connecting',
  open: 'Connected',
  lost: 'Lost, trying again',
} as const;

export function SystemSection() {
  const { data: status, error, refetch } = useQuery(queries.status());
  const connection = useConnection((state) => state.state);
  const client = useQueryClient();
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => client.resetQueries(),
    onError: (failure) =>
      toast.error('Couldn’t sign you out', { description: errorMessage(failure) }),
  });

  return (
    <SettingsSection title="System" intro="How the server is doing.">
      {error && !status && <LoadError what="the server status" error={error} onRetry={refetch} />}
      {!status && !error && <Skeleton className="h-48" />}
      {status && (
        <>
          <dl className="divide-y border-y">
            <Row label="Version">{status.version}</Row>
            <Row label="FFmpeg">
              {status.ffmpeg.ok ? (
                (status.ffmpeg.version ?? 'Installed')
              ) : (
                <span className="text-danger">
                  Not found. Install FFmpeg on the server and restart Brainrot Lab.
                </span>
              )}
            </Row>
            <Row label="Hardware encoders">{status.encoders.join(', ') || 'None found'}</Row>
            <Row label="Storage used">{formatBytes(status.storageBytes)}</Row>
            <Row label="Live updates">{CONNECTION[connection]}</Row>
          </dl>
          <div>
            <h3 className="font-semibold text-lg">Sign-in</h3>
            {status.auth.enabled ? (
              <>
                <p className="mt-1 text-ink-soft">
                  This server asks for a password. Sign out on shared devices.
                </p>
                <Button className="mt-4" loading={logout.isPending} onClick={() => logout.mutate()}>
                  <LogOut aria-hidden /> Sign out
                </Button>
              </>
            ) : (
              <p className="mt-1 text-ink-soft">
                No password is set, so anyone who can reach this address can use it. Set{' '}
                <code className="font-mono text-ink text-sm">BRAINROT_LAB_PASSWORD</code> and
                restart the server before you share the address.
              </p>
            )}
          </div>
        </>
      )}
    </SettingsSection>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
