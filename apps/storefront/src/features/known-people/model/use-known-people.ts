'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { knownPeopleKey } from '@/entities/library';
import { peopleApi, type KnownPeople, type KnownPerson } from '@/shared/api';

const KNOWN_PEOPLE_STALE_MS = 5 * 60 * 1000;

export const ENTRANCE_WINDOW_MS = 1000;

type KnownPeopleMap = ReadonlyMap<number, KnownPerson>;

export interface KnownPeopleView {
  people: KnownPeopleMap;
  isEntering: boolean;
}

const NO_PEOPLE: KnownPeopleMap = new Map();

function toPeopleMap({ people }: KnownPeople): KnownPeopleMap {
  return new Map(people.map((person) => [person.tmdbId, person]));
}

interface Entrance {
  key: string;
  isEntering: boolean;
}

function useEntrance(key: string, hasArrived: boolean, arrivedAfterMount: boolean): boolean {
  const [isAway, setIsAway] = useState(false);
  const [entrance, setEntrance] = useState<Entrance | null>(null);
  if (hasArrived && entrance?.key !== key) {
    setEntrance({ key, isEntering: arrivedAfterMount && !isAway });
  }
  const isEntering = entrance?.key === key && entrance.isEntering;
  const settle = useCallback(
    () => setEntrance((current) => current && { ...current, isEntering: false }),
    [],
  );

  useEffect(() => {
    if (!isEntering) return;
    const timer = setTimeout(settle, ENTRANCE_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [isEntering, settle]);

  useLayoutEffect(() => {
    const firstFrame = requestAnimationFrame(() => setIsAway(false));
    return () => {
      cancelAnimationFrame(firstFrame);
      setIsAway(true);
      settle();
    };
  }, [settle]);

  return isEntering;
}

export function useKnownPeople(mediaItemId: string): KnownPeopleView {
  const { user, isAuthenticated } = useAuth();
  const userId = isAuthenticated ? (user?.id ?? null) : null;
  const { data, isFetchedAfterMount } = useQuery({
    queryKey: knownPeopleKey(userId ?? '', mediaItemId),
    queryFn: () => peopleApi.getKnownPeople(mediaItemId),
    enabled: userId !== null,
    staleTime: KNOWN_PEOPLE_STALE_MS,
    select: toPeopleMap,
  });
  const people = userId !== null ? data : undefined;
  const isEntering = useEntrance(
    `${userId}:${mediaItemId}`,
    people !== undefined,
    isFetchedAfterMount,
  );

  return useMemo(() => ({ people: people ?? NO_PEOPLE, isEntering }), [people, isEntering]);
}
