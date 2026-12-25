import { Spinner } from '@/components/ui/feedback';
import { Logo } from '@/components/ui/logo';

/** The first load failed. The status check behind it keeps trying by itself. */
export function ServerDown() {
  return (
    <main className="px-gutter grid min-h-dvh place-items-center">
      <div role="alert" className="max-w-md">
        <Logo className="size-24" />
        <h1 className="mt-6 text-3xl">Can’t reach the server</h1>
        <p className="mt-3 text-ink-soft text-lg">
          Check that Brainrot Lab is running and that this device is on the same network. This page
          opens by itself once the server answers.
        </p>
        <Spinner label="Trying again" className="mt-6" />
      </div>
    </main>
  );
}
