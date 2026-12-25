import { cn } from '@/lib/cn';
import { UploadButton, UploadList } from './upload';
import { useUploads } from './use-uploads';

/** Asks for the first gameplay clip right where it is missing. */
export function GameplayPrompt({ className }: { className?: string }) {
  const uploads = useUploads();
  return (
    <div className={cn('flex flex-col gap-3 rounded-xl bg-sunken p-4', className)}>
      <p className="text-ink-soft text-sm">Add gameplay to run behind your characters.</p>
      <UploadButton kind="background" onFiles={uploads.add}>
        Upload gameplay
      </UploadButton>
      <UploadList uploads={uploads} />
    </div>
  );
}
