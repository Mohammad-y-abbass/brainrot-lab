import {
  briefSchema,
  type Character,
  characterInputSchema,
  type Project,
  type ScriptLine,
  scriptLineSchema,
  videoSettingsSchema,
} from '@brainrot-lab/shared';

const NOW = '2026-12-24T10:00:00.000Z';

export function makeLine(id: string, characterId: string, text: string): ScriptLine {
  return scriptLineSchema.parse({ id, characterId, text });
}

export function makeProject(extra: Partial<Project> = {}): Project {
  return {
    id: 'p1',
    title: 'Toast debate',
    brief: briefSchema.parse({}),
    cast: ['nova', 'rex'],
    lines: [
      makeLine('a', 'nova', 'First line'),
      makeLine('b', 'rex', 'Second line'),
      makeLine('c', 'nova', 'Third line'),
    ],
    video: videoSettingsSchema.parse({}),
    publishKit: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
}

export function makeCharacter(
  id: string,
  name: string,
  position: Character['position'],
): Character {
  return {
    ...characterInputSchema.parse({ name, position }),
    id,
    imageUrl: null,
    talkingImageUrl: null,
    voiceSampleUrl: null,
    createdAt: NOW,
    updatedAt: NOW,
  };
}
