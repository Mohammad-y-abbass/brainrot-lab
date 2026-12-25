import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useEffect, useMemo, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/feedback';
import { errorMessage } from '@/lib/api';
import { useEditor, useEditorContext } from '../state/context';
import { ContinueGhost } from './continue-ghost';
import { LineItem } from './line-item';
import { restrictToVertical } from './restrict-to-vertical';
import { ScriptEmpty } from './script-empty';
import type { ScriptContinuer } from './use-continue-script';
import type { ScriptWriter } from './use-script-writer';
import { WritingState } from './writing-state';

// Constants, because a new object here re-renders every line on every keystroke.
const MODIFIERS = [restrictToVertical];
const POINTER_OPTIONS = { activationConstraint: { distance: 4 } };
const KEYBOARD_OPTIONS = { coordinateGetter: sortableKeyboardCoordinates };

interface ConversationProps {
  writer: ScriptWriter;
  continuer: ScriptContinuer;
  onPaste: () => void;
  onWrite: () => void;
}

/** The script, laid out as the conversation it will become. */
export function Conversation({ writer, continuer, onPaste, onWrite }: ConversationProps) {
  const { store, characters } = useEditorContext();
  const lines = useEditor((state) => state.doc.lines);
  const selectedId = useEditor((state) => state.selectedId);
  const list = useRef<HTMLOListElement>(null);
  // Every line re-renders when this list changes, so typing must not make a new one.
  const order = lines.map((line) => line.id).join(' ');
  const ids = useMemo(() => order.split(' ').filter(Boolean), [order]);
  const sensors = useSensors(
    useSensor(PointerSensor, POINTER_OPTIONS),
    useSensor(KeyboardSensor, KEYBOARD_OPTIONS),
  );

  // Keeps the current line in view when it was chosen elsewhere: the timeline, undo, a new line.
  useEffect(() => {
    if (!selectedId) return;
    const item = list.current?.querySelector(`[data-line="${CSS.escape(selectedId)}"]`);
    item?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedId]);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) store.getState().moveLine(String(active.id), ids.indexOf(String(over.id)));
  };
  const describe = (id: string | number) => {
    const index = ids.indexOf(String(id));
    const speaker = characters.get(lines[index]?.characterId ?? '')?.name ?? '';
    return `line ${index + 1}${speaker ? ` by ${speaker}` : ''}`;
  };

  if (writer.writing) return <WritingState writer={writer} />;
  if (lines.length === 0 && !continuer.isPending && !continuer.suggestion) {
    return <ScriptEmpty writer={writer} onPaste={onPaste} onWrite={onWrite} />;
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={MODIFIERS}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${describe(active.id)}.`,
          onDragOver: ({ over }) => (over ? `Now over ${describe(over.id)}.` : undefined),
          onDragEnd: ({ over }) => (over ? `Dropped at ${describe(over.id)}.` : 'Dropped.'),
          onDragCancel: () => 'Move cancelled.',
        },
      }}
    >
      {writer.error !== null && (
        <Notice
          tone="danger"
          className="mt-3"
          action={
            <span className="flex gap-1">
              <Button size="sm" onClick={writer.retry}>
                Try again
              </Button>
              <Button size="sm" variant="ghost" onClick={writer.dismiss}>
                Dismiss
              </Button>
            </span>
          }
        >
          The new script wasn’t written, so yours is unchanged. {errorMessage(writer.error)}
        </Notice>
      )}
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol ref={list} aria-label="Script" className="pb-4">
          {lines.map((line, index) => (
            <LineItem
              key={line.id}
              line={line}
              index={index}
              count={lines.length}
              showSpeaker={line.characterId !== lines[index - 1]?.characterId}
            />
          ))}
        </ol>
      </SortableContext>
      <ContinueGhost continuer={continuer} />
    </DndContext>
  );
}
