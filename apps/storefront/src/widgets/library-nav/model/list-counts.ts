'use client';

import { listCount, useLibraryCounts, type MainLibraryList } from '@/entities/library';
import { useFollowedPeopleCount } from '@/entities/person';

export type MainListCount = (list: MainLibraryList) => number | undefined;

export function useMainListCount(): MainListCount {
  const counts = useLibraryCounts();
  const peopleCount = useFollowedPeopleCount();
  return (list) => (list === 'people' ? peopleCount : counts && listCount(counts, list));
}
