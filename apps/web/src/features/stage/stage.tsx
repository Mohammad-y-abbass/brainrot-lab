import { type Character, FORMATS, type ScriptLine, type VideoSettings } from '@brainrot-lab/shared';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/shallow';
import { cn } from '@/lib/cn';
import { Caption } from './caption';
import { CharacterArt } from './character-art';
import { BELOW_EDGE, captionCenter, LAYOUTS, type Standing, standCharacter } from './layout';
import { currentWord, type Playback } from './playback';

export interface StageProps {
  playback: Playback;
  lines: readonly ScriptLine[];
  characters: ReadonlyMap<string, Character>;
  video: VideoSettings;
  /** Still frame of the chosen background. */
  backdropUrl: string | null;
}

/** The video frame, drawn live: background, whoever is talking, and the real caption style. */
export function Stage({ playback, lines, characters, video, backdropUrl }: StageProps) {
  const [lineId, wordIndex, playing] = useStore(
    playback,
    useShallow((state) => {
      const now = currentWord(state);
      return [now?.segment.lineId ?? null, now?.word ?? 0, state.playing] as const;
    }),
  );
  const words = useStore(
    playback,
    (state) => state.segments.find((segment) => segment.lineId === lineId)?.words,
  );
  const line = lines.find((entry) => entry.id === lineId);
  const speaker = line && characters.get(line.characterId);
  const { captions, effects, format } = video;
  const isOpening = lineId !== null && lineId === lines.find((entry) => entry.text.trim())?.id;
  const punch = playing && effects.punchZoom && (line?.emphasis || isOpening);
  const shake = playing && effects.shake && line?.emphasis;
  const { width, height } = FORMATS[format];
  const place = speaker && standCharacter(format, speaker);

  return (
    <div className="grid size-full place-items-center" style={{ containerType: 'size' }}>
      <div
        role="img"
        aria-label={
          line && speaker ? `Preview: ${speaker.name} says “${line.text}”` : 'Preview of the video'
        }
        className="relative overflow-hidden rounded-2xl bg-sunken shadow-pop"
        style={{
          width: `min(100cqw, ${(100 * width) / height}cqh)`,
          aspectRatio: `${width} / ${height}`,
          containerType: 'size',
        }}
      >
        <div
          key={`${lineId}-${playing}`}
          className={cn('absolute inset-0', shake ? 'stage-shake' : punch && 'stage-punch')}
        >
          {backdropUrl && (
            <img src={backdropUrl} alt="" className="absolute inset-0 size-full object-cover" />
          )}
          {speaker && place && (
            <StandingCharacter
              key={speaker.id}
              character={speaker}
              place={place}
              entering={playing && !isOpening}
              hopping={playing && effects.talkingMotion}
              mouthOpen={playing && effects.talkingMotion && wordIndex % 2 === 0}
            />
          )}
        </div>
        {effects.vignette && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(0_0_0/0.62))]" />
        )}
        {words && (
          <div
            className="absolute inset-x-0 -translate-y-1/2"
            style={{ top: `${captionCenter(format, captions.position, place) * 100}%` }}
          >
            <Caption
              words={words}
              active={wordIndex}
              settings={{ ...captions, scale: captions.scale * LAYOUTS[format].captionScale }}
              maxWidth={LAYOUTS[format].captionWidth}
              animate={playing}
            />
          </div>
        )}
        {effects.progressBar && <VideoProgress playback={playback} color={captions.accent} />}
      </div>
    </div>
  );
}

interface StandingCharacterProps {
  character: Character;
  place: Standing;
  entering: boolean;
  hopping: boolean;
  mouthOpen: boolean;
}

function StandingCharacter({
  character,
  place,
  entering,
  hopping,
  mouthOpen,
}: StandingCharacterProps) {
  return (
    <div
      className="absolute flex -translate-x-1/2 items-end justify-center"
      style={{
        left: `${place.center * 100}%`,
        bottom: `${-BELOW_EDGE * 100}%`,
        height: `${place.height * 100}%`,
        width: `${place.maxWidth * 100}%`,
      }}
    >
      <div className={cn('flex size-full items-end justify-center', entering && 'stage-enter')}>
        <CharacterArt
          character={character}
          mouthOpen={mouthOpen}
          className={cn(hopping && 'stage-talking')}
        />
      </div>
    </div>
  );
}

function VideoProgress({ playback, color }: { playback: Playback; color: string }) {
  const fraction = useStore(playback, (state) =>
    state.duration > 0 ? state.time / state.duration : 0,
  );
  return (
    <div
      className="absolute inset-x-0 bottom-0 h-[0.8cqh] origin-left"
      style={{ background: color, transform: `scaleX(${fraction})` }}
    />
  );
}
