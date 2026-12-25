import { MAX_LINE_LENGTH, type ScriptLine } from '@brainrot-lab/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Zap } from 'lucide-react';
import { type KeyboardEvent, memo, useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { EMOTION_LABELS } from '@/lib/format';
import { useEditor, useEditorContext } from '../state/context';
import { ALIGN, Bubble } from './bubble';
import { LineToolbar } from './line-toolbar';
import { SpeakerMenu } from './speaker-menu';
import { Suggestion } from './suggestion';
import { useDeleteLine } from './use-delete-line';
import { useLineRewrite } from './use-line-rewrite';

interface LineItemProps {
  line: ScriptLine;
  index: number;
  count: number;
  /** False when the line above has the same speaker. */
  showSpeaker: boolean;
}

export const LineItem = memo(function LineItem({ line, index, count, showSpeaker }: LineItemProps) {
  const { characters, store } = useEditorContext();
  const selected = useEditor((state) => state.selectedId === line.id);
  const shouldFocus = useEditor((state) => state.focusId === line.id);
  const field = useRef<HTMLTextAreaElement>(null);
  const deleteLine = useDeleteLine();
  const rewrite = useLineRewrite(line.id);
  const sortable = useSortable({ id: line.id });

  const character = characters.get(line.characterId);
  const position = character?.position ?? 'left';
  const name = character?.name ?? 'Deleted character';
  const { addLine, clearFocus, nudgeLine, select, updateLine } = store.getState();

  useEffect(() => {
    if (!shouldFocus) return;
    const { current } = field;
    current?.focus();
    current?.setSelectionRange(current.value.length, current.value.length);
    clearFocus();
  }, [shouldFocus, clearFocus]);

  const onSelect = () => {
    if (!selected) select(line.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      addLine({ afterId: line.id });
    } else if (event.key === 'Backspace' && line.text === '') {
      event.preventDefault();
      deleteLine(line, index, true);
    } else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      nudgeLine(line.id, event.key === 'ArrowUp' ? -1 : 1);
    }
  };

  return (
    <li
      ref={sortable.setNodeRef}
      data-line={line.id}
      style={{
        transform: CSS.Translate.toString(sortable.transform),
        transition: sortable.transition,
      }}
      className={cn(
        'group relative',
        sortable.isDragging && 'z-10',
        showSpeaker ? 'mt-4' : 'mt-1.5',
      )}
      onFocusCapture={onSelect}
    >
      <div
        className={cn(
          'flex items-end gap-2',
          position === 'right' && 'flex-row-reverse',
          position === 'center' && 'justify-center',
        )}
      >
        <SpeakerMenu line={line} hidden={!showSpeaker && !selected} />
        <div
          className={cn(
            'flex min-w-0 max-w-[min(34rem,calc(100%-5.5rem))] flex-col',
            ALIGN[position],
          )}
        >
          {showSpeaker && (
            <span className="mb-1 px-3 font-medium text-ink-soft text-sm">{name}</span>
          )}
          <Bubble
            position={position}
            solid={selected}
            className={cn('max-w-full', sortable.isDragging && 'shadow-pop')}
          >
            {/* The hidden copy of the text sizes the grid, so the field grows as you type. */}
            <div className="grid min-w-24 text-lg [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:whitespace-pre-wrap [&>*]:break-words [&>*]:px-4 [&>*]:py-2.5">
              <span aria-hidden dir="auto" className="invisible">
                {line.text || 'Write what they say'}{' '}
              </span>
              <textarea
                ref={field}
                rows={1}
                value={line.text}
                maxLength={MAX_LINE_LENGTH}
                data-history="script"
                dir="auto"
                aria-label={`Line ${index + 1}, ${name}`}
                placeholder="Write what they say"
                onChange={(event) =>
                  updateLine(line.id, { text: event.target.value.replace(/\n+/g, ' ') })
                }
                onKeyDown={onKeyDown}
                className="w-full min-w-0 resize-none overflow-hidden rounded-[1.25rem] bg-transparent placeholder:text-current placeholder:opacity-70 focus-visible:outline-offset-2"
              />
            </div>
          </Bubble>
          {!selected && (line.emphasis || line.emotion !== 'neutral') && (
            <span className="mt-1 flex items-center gap-1 px-3 text-ink-faint text-xs">
              {line.emphasis && <Zap className="size-3.5" fill="currentColor" aria-hidden />}
              {[
                line.emphasis && 'Punchline',
                line.emotion !== 'neutral' && EMOTION_LABELS[line.emotion],
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          )}
        </div>
        <button
          type="button"
          ref={sortable.setActivatorNodeRef}
          {...sortable.attributes}
          {...sortable.listeners}
          aria-label={`Move line ${index + 1}`}
          className={cn(
            'grid h-11 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-ink-faint opacity-0 transition-opacity hover:text-ink focus-visible:opacity-100 active:cursor-grabbing group-hover:opacity-100 touch:w-9',
            selected && 'opacity-100',
          )}
        >
          <GripVertical className="size-[1.125rem]" aria-hidden />
        </button>
      </div>
      {selected && (
        <LineToolbar
          line={line}
          index={index}
          count={count}
          align={position}
          rewriting={rewrite.isPending}
          onRewrite={rewrite.ask}
        />
      )}
      <Suggestion lineId={line.id} character={character} rewrite={rewrite} />
    </li>
  );
});
