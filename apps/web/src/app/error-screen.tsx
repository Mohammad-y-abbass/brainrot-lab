import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { Button } from '@/components/ui/button';

/** Catches a crash in any page, and a page whose code could not be downloaded. */
export function ErrorScreen() {
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);
  return (
    <main role="alert" className="px-gutter mx-auto flex max-w-2xl flex-col items-start py-20">
      <h1 className="text-3xl">This page stopped working</h1>
      <p className="mt-3 text-ink-soft text-lg">
        Your saved work is safe. Reload to carry on. If it keeps happening, the browser console has
        the details for a bug report.
      </p>
      <div className="mt-7 flex gap-2">
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload page
        </Button>
        <Button asChild>
          <a href="/">Go to your projects</a>
        </Button>
      </div>
    </main>
  );
}
