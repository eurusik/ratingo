'use client';

import { useState } from 'react';
import { isEmptyLibrary } from '@/entities/library';
import type { LibraryCounts } from '@/shared/api';

export function useStartsEmpty(
  counts: LibraryCounts | undefined,
  peopleCount: number | undefined,
): boolean | undefined {
  const [startsEmpty, setStartsEmpty] = useState<boolean>();
  if (counts && peopleCount !== undefined && startsEmpty === undefined)
    setStartsEmpty(isEmptyLibrary(counts) && peopleCount === 0);
  return startsEmpty;
}
