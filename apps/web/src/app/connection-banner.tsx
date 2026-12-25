import { WifiOff } from 'lucide-react';
import { useConnection } from '@/lib/events';

/** Sits at the top of every layout while the server is out of reach. */
export function ConnectionBanner() {
  const lost = useConnection((state) => state.state === 'lost');
  if (!lost) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-center gap-2 bg-ink px-4 py-2 font-medium text-canvas text-sm"
    >
      <WifiOff aria-hidden className="size-4 shrink-0" />
      The server isn’t answering. Reconnecting; your changes save once it’s back.
    </div>
  );
}
