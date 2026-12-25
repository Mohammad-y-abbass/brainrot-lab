import type { AssetKind } from '@brainrot-lab/shared';
import { Upload, X } from 'lucide-react';
import { type DragEvent, type ReactNode, useRef, useState } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { ProgressBar } from '@/components/ui/feedback';
import { cn } from '@/lib/cn';
import { ACCEPT, accepts } from './kinds';
import type { Uploads } from './use-uploads';

interface UploadButtonProps {
  kind: AssetKind;
  onFiles: (files: Iterable<File>) => void;
  multiple?: boolean;
  children: ReactNode;
  variant?: 'primary' | 'secondary';
}

export function UploadButton({
  kind,
  onFiles,
  multiple = true,
  children,
  variant,
}: UploadButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} onClick={() => input.current?.click()} className="self-start">
        <Upload aria-hidden />
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={ACCEPT[kind]}
        onChange={(event) => {
          // Copied first: clearing the field, so the same file can be picked again, empties it.
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          onFiles(files);
        }}
      />
    </>
  );
}

export function UploadList({ uploads }: { uploads: Uploads }) {
  if (uploads.items.length === 0) return null;
  return (
    <ul aria-label="Uploads" className="flex flex-col gap-3">
      {uploads.items.map((item) => (
        <li key={item.key} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-sm">{item.file.name}</p>
            {item.error ? (
              <p role="alert" className="text-danger text-sm">
                {item.error}
              </p>
            ) : (
              <ProgressBar
                value={item.progress}
                label={`Uploading ${item.file.name}`}
                className="mt-1.5"
              />
            )}
          </div>
          {item.error && (
            <>
              {accepts('background', item.file) && (
                <Button size="sm" onClick={() => uploads.retry(item)}>
                  Try again
                </Button>
              )}
              <IconButton
                label={`Dismiss ${item.file.name}`}
                onClick={() => uploads.dismiss(item.key)}
              >
                <X aria-hidden />
              </IconButton>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Makes everything inside it a place to drop gameplay. */
export function DropZone({
  onFiles,
  children,
}: {
  onFiles: (files: Iterable<File>) => void;
  children: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  const leave = () => {
    depth.current = 0;
    setOver(false);
  };
  return (
    <section
      aria-label="Backgrounds. Files can be dropped here"
      className="relative min-h-[50dvh]"
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        depth.current += 1;
        setOver(true);
      }}
      onDragLeave={() => {
        depth.current -= 1;
        if (depth.current <= 0) leave();
      }}
      onDragOver={(event) => hasFiles(event) && event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        leave();
        onFiles(event.dataTransfer.files);
      }}
    >
      {children}
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -inset-3 grid place-items-center rounded-2xl border-2 border-ink border-dashed bg-canvas/90 opacity-0 transition-opacity',
          over && 'opacity-100',
        )}
      >
        <p className="font-display text-2xl">Drop to upload gameplay</p>
      </div>
    </section>
  );
}
