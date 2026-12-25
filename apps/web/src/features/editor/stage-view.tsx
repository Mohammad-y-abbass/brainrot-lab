import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { queries } from '@/lib/queries';
import { GameplayPrompt } from '../library/gameplay-prompt';
import { currentWord } from '../stage/playback';
import { Stage } from '../stage/stage';
import { Transport } from '../stage/transport';
import { useEditor, useEditorContext } from './state/context';

/** The preview with its controls, filling whatever space it is given. */
export function StageView({ controls = true }: { controls?: boolean }) {
  const { playback, characters, store } = useEditorContext();
  const lines = useEditor((state) => state.doc.lines);
  const video = useEditor((state) => state.doc.video);
  const { data: backgrounds } = useQuery(queries.assets('background'));
  const background =
    backgrounds?.find((asset) => asset.id === video.backgroundId) ?? backgrounds?.[0];
  const backdropUrl =
    background?.posterUrl ?? (background?.mime.startsWith('image/') ? background.url : null);

  // While the whole script plays, the conversation follows along.
  const playing = useStore(playback, (state) => state.playing);
  const spoken = useStore(playback, (state) => currentWord(state)?.segment.lineId);
  useEffect(() => {
    if (playing && spoken) store.getState().select(spoken);
  }, [playing, spoken, store]);

  return (
    <div className="flex size-full min-h-0 flex-col gap-3">
      <div className="relative min-h-0 flex-1">
        {backgrounds?.length === 0 && (
          <GameplayPrompt className="absolute inset-x-4 top-4 z-10 mx-auto max-w-72 shadow-pop" />
        )}
        <Stage
          playback={playback}
          lines={lines}
          characters={characters}
          video={video}
          backdropUrl={backdropUrl}
        />
      </div>
      {controls && <Transport playback={playback} onSelectLine={store.getState().select} />}
    </div>
  );
}
