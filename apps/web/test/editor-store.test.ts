import { projectPatchSchema } from '@brainrot-lab/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextSpeaker } from '@/features/editor/state/document';
import { createEditorStore, type EditorStore } from '@/features/editor/state/store';
import { makeLine, makeProject } from './fixtures';

let store: EditorStore;
const order = () =>
  store
    .getState()
    .doc.lines.map((line) => line.id)
    .join('');
const text = (id: string) => store.getState().doc.lines.find((line) => line.id === id)?.text;

beforeEach(() => {
  store = createEditorStore(makeProject());
});

describe('undo and redo', () => {
  it('undoes a burst of typing in one step', () => {
    const { updateLine, undo, redo } = store.getState();
    for (const value of ['H', 'He', 'Hey']) updateLine('a', { text: value });
    undo();
    expect(text('a')).toBe('First line');
    redo();
    expect(text('a')).toBe('Hey');
  });

  it('starts a new step after a pause or in another line', () => {
    vi.useFakeTimers();
    const { updateLine, undo } = store.getState();
    updateLine('a', { text: 'One' });
    vi.advanceTimersByTime(1500);
    updateLine('a', { text: 'One two' });
    updateLine('b', { text: 'Other' });
    undo();
    expect(text('b')).toBe('Second line');
    undo();
    expect(text('a')).toBe('One');
  });

  it('forgets the redo history after a new edit', () => {
    const { removeLine, updateLine, undo, redo } = store.getState();
    removeLine('b');
    undo();
    updateLine('a', { text: 'Changed' });
    redo();
    expect(order()).toBe('abc');
  });
});

describe('lines', () => {
  it('moves by index and by step, and stops at the ends', () => {
    const { moveLine, nudgeLine } = store.getState();
    moveLine('a', 2);
    expect(order()).toBe('bca');
    nudgeLine('a', -1);
    expect(order()).toBe('bac');
    nudgeLine('b', -1);
    nudgeLine('c', 1);
    expect(order()).toBe('bac');
  });

  it('puts a deleted line back in its place, even after later edits', () => {
    const { removeLine, restoreLine, updateLine } = store.getState();
    removeLine('b');
    expect(order()).toBe('ac');
    expect(store.getState().selectedId).toBe('a');
    updateLine('a', { text: 'Edited meanwhile' });
    restoreLine(makeLine('b', 'rex', 'Second line'), 1);
    expect(order()).toBe('abc');
    expect(text('a')).toBe('Edited meanwhile');
  });

  it('does not restore a line twice when undo was faster', () => {
    const { removeLine, restoreLine, undo } = store.getState();
    removeLine('b');
    undo();
    expect(restoreLine(makeLine('b', 'rex', 'Second line'), 1)).toBe(true);
    expect(order()).toBe('abc');
  });

  it('refuses to restore a line into a full script', () => {
    const { insertLines, removeLine, restoreLine } = store.getState();
    removeLine('b');
    const many = Array.from({ length: 80 }, (_, i) => makeLine(`x${i}`, 'rex', 'Hi'));
    insertLines(many, null);
    expect(restoreLine(makeLine('b', 'rex', 'Second line'), 1)).toBe(false);
    expect(store.getState().doc.lines).toHaveLength(80);
  });

  it('keeps deleted characters out of the cast through edits and undo', () => {
    const { setKnownCharacters, updateLine, undo } = store.getState();
    updateLine('a', { text: 'Edited' });
    setKnownCharacters(new Set(['nova']));
    updateLine('b', { text: 'Still said by Rex' });
    expect(store.getState().doc.cast).toEqual(['nova']);
    undo();
    undo();
    expect(store.getState().doc.cast).toEqual(['nova']);
    expect(order()).toBe('abc');
  });

  it('cuts a script that is larger than a project can hold', () => {
    const cast = Array.from({ length: 12 }, (_, i) => `c${i}`);
    const lines = Array.from({ length: 90 }, (_, i) => ({
      ...makeLine(`y${i}`, `c${i % 12}`, ''),
      text: 'x'.repeat(700),
    }));
    store.getState().replaceScript({ lines, cast, title: 't'.repeat(200) });
    const { title, cast: kept, lines: stored } = store.getState().doc;
    expect(projectPatchSchema.safeParse({ title, cast: kept, lines: stored }).success).toBe(true);
  });

  it('gives a new line to whoever spoke least recently and focuses it', () => {
    store.getState().addLine({ afterId: 'a' });
    const { doc, focusId } = store.getState();
    expect(doc.lines[1]).toMatchObject({ id: focusId, characterId: 'rex', text: '' });
    expect(nextSpeaker(doc, 'a')).toBe('rex');
  });

  it('holds each character once, even in a project saved with a repeat', () => {
    store = createEditorStore(makeProject({ cast: ['nova', 'rex', 'rex'] }));
    expect(store.getState().doc.cast).toEqual(['nova', 'rex']);
    store.getState().setCast(['nova', 'nova']);
    expect(store.getState().doc.cast).toEqual(['nova']);
  });

  it('adds a new speaker to the cast', () => {
    store.getState().updateLine('a', { characterId: 'pip' });
    expect(store.getState().doc.cast).toEqual(['nova', 'rex', 'pip']);
  });

  it('never grows past the limit', () => {
    const many = Array.from({ length: 100 }, (_, i) => makeLine(`x${i}`, 'rex', 'Hi'));
    store.getState().insertLines(many, null);
    expect(store.getState().doc.lines).toHaveLength(80);
  });
});
