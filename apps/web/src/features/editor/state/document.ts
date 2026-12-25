import type { Emotion, Project, ProjectPatch, ScriptLine } from '@brainrot-lab/shared';

/** The part of a project the editor changes. Everything here is undoable and autosaved. */
export type EditorDoc = Pick<
  Project,
  'title' | 'brief' | 'cast' | 'lines' | 'video' | 'publishKit'
>;

const DOC_KEYS = ['title', 'brief', 'cast', 'lines', 'video', 'publishKit'] as const;

export function toDoc(project: Project): EditorDoc {
  const { title, brief, cast, lines, video, publishKit } = project;
  // Earlier versions could save the same character twice.
  return { title, brief, cast: [...new Set(cast)], lines, video, publishKit };
}

export type DocKey = (typeof DOC_KEYS)[number];

/** Edits never change values in place, so comparing references finds every difference. */
export function changedKeys(saved: EditorDoc, current: EditorDoc): DocKey[] {
  return DOC_KEYS.filter((key) => saved[key] !== current[key]);
}

export function pickDoc(doc: EditorDoc, keys: Iterable<DocKey>): ProjectPatch {
  return Object.fromEntries(Array.from(keys, (key) => [key, doc[key]]));
}

export function newLine(characterId: string, text = '', emotion: Emotion = 'neutral'): ScriptLine {
  // randomUUID needs HTTPS or localhost, and self-hosted apps are often opened over plain HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = `line_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  return { id, characterId, text, emotion, emphasis: false };
}

/** Who should speak after `afterId`: whoever in the cast spoke least recently before it. */
export function nextSpeaker(doc: EditorDoc, afterId: string | null): string | null {
  const end = afterId ? doc.lines.findIndex((line) => line.id === afterId) + 1 : doc.lines.length;
  const before = doc.lines.slice(0, end).map((line) => line.characterId);
  const cast = doc.cast.length > 0 ? doc.cast : [...new Set(before)];
  const ranked = cast.map((id) => ({ id, last: before.lastIndexOf(id) }));
  ranked.sort((a, b) => a.last - b.last);
  return ranked[0]?.id ?? null;
}
