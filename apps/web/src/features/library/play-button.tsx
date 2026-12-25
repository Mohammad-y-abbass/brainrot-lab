import { LoaderCircle, Play, Square } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { IconButton } from '@/components/ui/button';
import { errorMessage } from '@/lib/api';
import { playAudio, stopAudio, stopAudioOf, usePlayer } from '@/lib/audio';

interface PlayButtonProps {
  id: string;
  /** A file, or a function that makes the clip. */
  url: string | (() => Promise<Blob>);
  name: string;
  className?: string;
}

export function PlayButton({ id, url, name, className }: PlayButtonProps) {
  const active = usePlayer((state) => state.current === id);
  const loading = usePlayer((state) => state.current === id && state.loading);
  // Leaving the page takes the stop button away, so the sound goes with it.
  useEffect(() => () => stopAudioOf(id), [id]);
  const toggle = () => {
    if (active) return stopAudio();
    playAudio(id, url).catch((error: unknown) =>
      toast.error(`Couldn’t play ${name}`, {
        description:
          typeof url === 'string' ? 'The file may be missing or damaged.' : errorMessage(error),
      }),
    );
  };
  return (
    <IconButton
      label={active ? `Stop ${name}` : `Play ${name}`}
      onClick={toggle}
      className={className}
    >
      {loading ? (
        <LoaderCircle aria-hidden className="animate-spin" />
      ) : active ? (
        <Square aria-hidden fill="currentColor" className="scale-75" />
      ) : (
        <Play aria-hidden fill="currentColor" className="scale-90" />
      )}
    </IconButton>
  );
}
