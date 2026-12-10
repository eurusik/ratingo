'use client';

import { useState } from 'react';
import { isEmptyLibrary } from '@/entities/library';
import type { FollowedPeopleTally } from '@/entities/person';
import type { LibraryCounts } from '@/shared/api';

export function useStartsEmpty(
  counts: LibraryCounts | undefined,
  people: FollowedPeopleTally,
): boolean | undefined {
  const [startsEmpty, setStartsEmpty] = useState<boolean>();
  if (counts && people.count !== undefined && startsEmpty === undefined)
    setStartsEmpty(isEmptyLibrary(counts) && people.count === 0);
  if (startsEmpty !== undefined) return startsEmpty;
  return counts && people.hasFailed ? isEmptyLibrary(counts) : undefined;
}
