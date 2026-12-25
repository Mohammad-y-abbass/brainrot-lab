import type { BatchResult } from '@brainrot-lab/shared';
import { Check, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router';
import { ProgressBar } from '@/components/ui/feedback';
import { plural } from '@/lib/format';

interface BatchResultsProps {
  pending: boolean;
  count: number;
  result: BatchResult | undefined;
}

export function BatchResults({ pending, count, result }: BatchResultsProps) {
  if (pending) {
    return (
      <div role="status" className="mt-5">
        <p className="font-semibold">Writing {plural(count, 'script')}</p>
        <p className="text-ink-soft text-sm">
          Each finished script becomes a project. You can use the rest of Brainrot Lab meanwhile,
          but keep this tab open: closing it stops the ones still to come.
        </p>
        <ProgressBar label="Writing scripts" className="mt-3" />
      </div>
    );
  }
  if (!result) return null;
  const done = result.items.filter((item) => item.projectId).length;
  return (
    <section aria-live="polite" className="mt-6">
      <h2 className="text-xl">
        {done === result.items.length
          ? `${plural(done, 'script')} written`
          : `${done} of ${plural(result.items.length, 'script')} written`}
      </h2>
      <ul className="mt-2 divide-y border-y">
        {result.items.map((item) => (
          <li key={item.projectId ?? item.idea} className="flex items-start gap-3 py-3">
            {item.projectId ? (
              <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" />
            ) : (
              <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
            )}
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2">{item.idea}</p>
              {item.error && <p className="text-danger text-sm">{item.error}</p>}
              {item.renderId && <p className="text-ink-soft text-sm">Render queued</p>}
            </div>
            {item.projectId && (
              <Link
                to={`/projects/${item.projectId}`}
                className="hit shrink-0 font-semibold underline"
              >
                Open
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
