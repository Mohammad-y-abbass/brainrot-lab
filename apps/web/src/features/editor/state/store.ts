import {
  MAX_CAST,
  MAX_LINE_LENGTH,
  MAX_LINES,
  type Project,
  type ScriptLine,
  type VideoSettings,
} from '@brainrot-lab/shared';
import { createStore } from 'zustand';
import { type EditorDoc, newLine, nextSpeaker, toDoc } from './document';

const MAX_TITLE_LENGTH = 140;
const HISTORY_LIMIT = 100;
/** Edits to the same thing within this time undo as one step. */
const COALESCE_MS = 1000;

export interface EditorState {
  doc: EditorDoc;
  past: EditorDoc[];
  future: EditorDoc[];
  selectedId: string | null;
  /** Line whose text field should take focus once it is on screen. */
  focusId: string | null;

  /** The line being typed in the message box. Kept here so it survives a change of layout. */
  draft: { text: string; characterId: string | null };

  setDraft: (patch: Partial<EditorState['draft']>) => void;
  select: (id: string | null) => void;
  clearFocus: () => void;
  undo: () => void;
  redo: () => void;

  setTitle: (title: string) => void;
  setCast: (cast: string[]) => void;
  /** Changes with the same key in quick succession, like dragging a slider, undo as one. */
  setVideo: (patch: Partial<VideoSettings>, coalesceKey?: string) => void;
  setPublishKit: (kit: EditorDoc['publishKit']) => void;

  updateLine: (id: string, patch: Partial<Omit<ScriptLine, 'id'>>) => void;
  /** Adds a line after `afterId`, or at the end, and focuses it. */
  addLine: (options?: { afterId?: string | null; characterId?: string; text?: string }) => void;
  insertLines: (lines: ScriptLine[], afterId: string | null) => void;
  /** Swaps in a whole script, cut to what a project can hold. */
  replaceScript: (script: Pick<EditorDoc, 'lines'> & Partial<EditorDoc>) => void;
  duplicateLine: (id: string) => void;
  /** `focus` moves the cursor to the line before it, or after it for the first line. */
  removeLine: (id: string, options?: { focus?: boolean }) => void;
  /** Puts a deleted line back where it was. False when the script has no room for it. */
  restoreLine: (line: ScriptLine, index: number) => boolean;
  /**
   * Tells the editor which characters exist. Deleted ones leave the cast, and undo does
   * not bring them back, because the server refuses to write for a cast it does not know. Their
   * lines stay.
   */
  setKnownCharacters: (ids: ReadonlySet<string>) => void;
  moveLine: (id: string, toIndex: number) => void;
  nudgeLine: (id: string, step: -1 | 1) => void;
}

/** The server refuses a whole project over one line that is too long. */
function fitLine(line: ScriptLine): ScriptLine {
  return line.text.length > MAX_LINE_LENGTH
    ? { ...line, text: line.text.slice(0, MAX_LINE_LENGTH) }
    : line;
}

function prune(doc: EditorDoc, known: ReadonlySet<string>): EditorDoc {
  return doc.cast.every((id) => known.has(id))
    ? doc
    : { ...doc, cast: doc.cast.filter((id) => known.has(id)) };
}

export function createEditorStore(project: Project) {
  let lastEdit = { key: '', at: 0 };
  /** Null until the characters have loaded. */
  let known: ReadonlySet<string> | null = null;

  const withCast = (doc: EditorDoc, lines: ScriptLine[]): string[] => {
    const missing = new Set(lines.map((line) => line.characterId));
    for (const id of doc.cast) missing.delete(id);
    missing.delete('');
    if (known) for (const id of missing) if (!known.has(id)) missing.delete(id);
    if (missing.size === 0 && doc.cast.length <= MAX_CAST) return doc.cast;
    return [...doc.cast, ...missing].slice(0, MAX_CAST);
  };

  return createStore<EditorState>()((set, get) => {
    const edit = (
      change: (doc: EditorDoc) => Partial<EditorDoc>,
      extra: Partial<EditorState> = {},
      coalesceKey = '',
    ) => {
      const { doc, past } = get();
      const now = Date.now();
      const merges =
        coalesceKey !== '' && coalesceKey === lastEdit.key && now - lastEdit.at < COALESCE_MS;
      lastEdit = { key: coalesceKey, at: now };
      set({
        doc: { ...doc, ...change(doc) },
        past: merges ? past : [...past, doc].slice(-HISTORY_LIMIT),
        future: [],
        ...extra,
      });
    };

    const travel = (from: 'past' | 'future', to: 'past' | 'future') => {
      const state = get();
      const target = state[from].at(-1);
      if (!target) return;
      lastEdit = { key: '', at: 0 };
      const exists = target.lines.some((line) => line.id === state.selectedId);
      set({
        doc: known ? prune(target, known) : target,
        [from]: state[from].slice(0, -1),
        [to]: [...state[to], state.doc],
        selectedId: exists ? state.selectedId : (target.lines[0]?.id ?? null),
      });
    };

    const insertAt = (doc: EditorDoc, added: ScriptLine[], afterId: string | null) => {
      const found = doc.lines.findIndex((line) => line.id === afterId);
      const at = found === -1 ? doc.lines.length : found + 1;
      const room = MAX_LINES - doc.lines.length;
      return doc.lines.toSpliced(at, 0, ...added.slice(0, room).map(fitLine));
    };

    return {
      doc: toDoc(project),
      past: [],
      future: [],
      selectedId: project.lines[0]?.id ?? null,
      focusId: null,

      draft: { text: '', characterId: null },

      setDraft: (patch) => set({ draft: { ...get().draft, ...patch } }),
      select: (selectedId) => set({ selectedId }),
      clearFocus: () => set({ focusId: null }),
      undo: () => travel('past', 'future'),
      redo: () => travel('future', 'past'),

      setTitle: (title) => edit(() => ({ title }), {}, 'title'),
      setCast: (cast) => edit(() => ({ cast: [...new Set(cast)] })),
      setVideo: (patch, coalesceKey) =>
        edit((doc) => ({ video: { ...doc.video, ...patch } }), {}, coalesceKey),
      setPublishKit: (publishKit) => edit(() => ({ publishKit })),

      updateLine: (id, patch) =>
        edit(
          (doc) => {
            const lines = doc.lines.map((line) => (line.id === id ? { ...line, ...patch } : line));
            return { lines, cast: withCast(doc, lines) };
          },
          {},
          patch.text === undefined ? '' : `text-${id}`,
        ),

      addLine: ({ afterId = null, characterId, text = '' } = {}) => {
        const { doc } = get();
        const speaker = characterId ?? nextSpeaker(doc, afterId);
        if (!speaker || doc.lines.length >= MAX_LINES) return;
        const line = newLine(speaker, text.slice(0, MAX_LINE_LENGTH));
        edit(
          (current) => ({
            lines: insertAt(current, [line], afterId),
            cast: withCast(current, [line]),
          }),
          { selectedId: line.id, focusId: text ? null : line.id },
        );
      },

      insertLines: (added, afterId) => {
        if (added.length === 0) return;
        edit((doc) => ({ lines: insertAt(doc, added, afterId), cast: withCast(doc, added) }), {
          selectedId: added[0]?.id ?? null,
        });
      },

      replaceScript: (script) =>
        edit(
          (doc) => {
            const merged = { ...doc, ...script };
            const next = known ? prune(merged, known) : merged;
            const lines = script.lines.slice(0, MAX_LINES).map(fitLine);
            return {
              ...next,
              lines,
              cast: withCast(next, lines),
              title: next.title.slice(0, MAX_TITLE_LENGTH),
            };
          },
          { selectedId: script.lines[0]?.id ?? null },
        ),

      duplicateLine: (id) => {
        const source = get().doc.lines.find((line) => line.id === id);
        if (!source || get().doc.lines.length >= MAX_LINES) return;
        const copy = { ...source, id: newLine('').id };
        edit((doc) => ({ lines: insertAt(doc, [copy], id) }), { selectedId: copy.id });
      },

      setKnownCharacters: (ids) => {
        known = ids;
        const { doc } = get();
        const pruned = prune(doc, ids);
        if (pruned !== doc) set({ doc: pruned });
      },

      removeLine: (id, { focus = false } = {}) => {
        const { lines } = get().doc;
        const index = lines.findIndex((line) => line.id === id);
        if (index === -1) return;
        const neighbour = lines[index - 1] ?? lines[index + 1];
        const next = neighbour?.id ?? null;
        edit(() => ({ lines: lines.toSpliced(index, 1) }), {
          selectedId: next,
          focusId: focus ? next : null,
        });
      },

      restoreLine: (line, index) => {
        const { lines } = get().doc;
        // Undo may have brought it back already.
        if (lines.some((entry) => entry.id === line.id)) return true;
        if (lines.length >= MAX_LINES) return false;
        edit((doc) => ({ lines: lines.toSpliced(index, 0, line), cast: withCast(doc, [line]) }), {
          selectedId: line.id,
        });
        return true;
      },

      moveLine: (id, toIndex) => {
        const { lines } = get().doc;
        const from = lines.findIndex((line) => line.id === id);
        const line = lines[from];
        if (!line || toIndex === from || toIndex < 0 || toIndex >= lines.length) return;
        edit(() => ({ lines: lines.toSpliced(from, 1).toSpliced(toIndex, 0, line) }), {
          selectedId: id,
        });
      },

      nudgeLine: (id, step) => {
        const index = get().doc.lines.findIndex((line) => line.id === id);
        get().moveLine(id, index + step);
      },
    };
  });
}

export type EditorStore = ReturnType<typeof createEditorStore>;
