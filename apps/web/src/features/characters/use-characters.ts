import type { Character } from '@brainrot-lab/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { queries } from '@/lib/queries';

const NONE: Character[] = [];

export function useCharacters() {
  const { data = NONE, isPending } = useQuery(queries.characters());
  const byId = useMemo(() => new Map(data.map((character) => [character.id, character])), [data]);
  return { list: data, byId, isPending };
}
