import { emotionSchema, type Position, type ScriptLine } from '@brainrot-lab/shared';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  Ellipsis,
  LoaderCircle,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import { Button, IconButton } from '@/components/ui/button';
import { Menu, MenuItem, MenuOption, MenuOptions } from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { EMOTION_LABELS } from '@/lib/format';
import { useEditorContext } from '../state/context';
import { RewriteMenu } from './rewrite-menu';
import { useDeleteLine } from './use-delete-line';
import { useHearLine } from './use-hear-line';
import type { RewriteRequest } from './use-line-rewrite';

interface LineToolbarProps {
  line: ScriptLine;
  index: number;
  count: number;
  align: Position;
  rewriting: boolean;
  onRewrite: (request: RewriteRequest) => void;
}

const JUSTIFY = { left: '', center: 'justify-center', right: 'justify-end' } as const;

export function LineToolbar({ line, index, count, align, rewriting, onRewrite }: LineToolbarProps) {
  const { store } = useEditorContext();
  const { updateLine, nudgeLine, duplicateLine } = store.getState();
  const deleteLine = useDeleteLine();
  const hearing = useHearLine(line);

  return (
    <div
      role="toolbar"
      aria-label={`Line ${index + 1} actions`}
      className={cn(
        'mt-1.5 flex animate-fade flex-wrap items-center @lg:gap-0.5 @lg:px-11',
        JUSTIFY[align],
      )}
    >
      <Menu
        align="start"
        trigger={
          <Button
            size="sm"
            variant="ghost"
            className="@max-xl:gap-1 @max-xl:px-1.5"
            aria-label={`Emotion: ${EMOTION_LABELS[line.emotion]}`}
          >
            {EMOTION_LABELS[line.emotion]}
            <ChevronDown aria-hidden className="opacity-60" />
          </Button>
        }
      >
        <MenuOptions
          value={line.emotion}
          onValueChange={(value) => updateLine(line.id, { emotion: emotionSchema.parse(value) })}
        >
          {emotionSchema.options.map((emotion) => (
            <MenuOption key={emotion} value={emotion}>
              {EMOTION_LABELS[emotion]}
            </MenuOption>
          ))}
        </MenuOptions>
      </Menu>
      <IconButton
        label={line.emphasis ? 'Punchline: on' : 'Mark as punchline'}
        aria-pressed={line.emphasis}
        active={line.emphasis}
        onClick={() => updateLine(line.id, { emphasis: !line.emphasis })}
      >
        <Zap aria-hidden />
      </IconButton>
      <RewriteMenu busy={rewriting} disabled={!line.text.trim()} onRewrite={onRewrite} />
      <IconButton
        label={hearing.playing ? 'Stop' : 'Hear this line'}
        disabled={!line.text.trim()}
        onClick={hearing.toggle}
        className="@max-xl:hidden"
      >
        {hearing.loading ? (
          <LoaderCircle aria-hidden className="animate-spin" />
        ) : (
          <Volume2 aria-hidden />
        )}
      </IconButton>
      <span aria-hidden className="mx-1 h-5 w-px bg-line @max-xl:hidden" />
      <IconButton
        label="Move up"
        shortcut="Alt ↑"
        disabled={index === 0}
        onClick={() => nudgeLine(line.id, -1)}
      >
        <ArrowUp aria-hidden />
      </IconButton>
      <IconButton
        label="Move down"
        shortcut="Alt ↓"
        disabled={index === count - 1}
        onClick={() => nudgeLine(line.id, 1)}
      >
        <ArrowDown aria-hidden />
      </IconButton>
      <span className="flex @max-xl:hidden">
        <IconButton label="Duplicate line" onClick={() => duplicateLine(line.id)}>
          <Copy aria-hidden />
        </IconButton>
        <IconButton
          label="Delete line" // A click made with the keyboard has no pointer detail.
          onClick={(event) => deleteLine(line, index, event.detail === 0)}
        >
          <Trash2 aria-hidden />
        </IconButton>
      </span>
      <span className="@xl:hidden">
        <Menu
          trigger={
            <IconButton label="More for this line">
              <Ellipsis aria-hidden />
            </IconButton>
          }
        >
          <MenuItem
            icon={<Volume2 aria-hidden />}
            disabled={!line.text.trim()}
            onSelect={hearing.toggle}
          >
            {hearing.playing ? 'Stop' : 'Hear this line'}
          </MenuItem>
          <MenuItem icon={<Copy aria-hidden />} onSelect={() => duplicateLine(line.id)}>
            Duplicate
          </MenuItem>
          <MenuItem
            icon={<Trash2 aria-hidden />}
            danger
            onSelect={() => deleteLine(line, index, false)}
          >
            Delete
          </MenuItem>
        </Menu>
      </span>
    </div>
  );
}
