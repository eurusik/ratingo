'use client';

import { createContext, use, type ReactNode } from 'react';
import { useKnownPeople, type KnownPeopleView } from '../model/use-known-people';

const NO_KNOWN_PEOPLE: KnownPeopleView = { people: new Map(), isEntering: false };

const KnownPeopleContext = createContext<KnownPeopleView>(NO_KNOWN_PEOPLE);

export function useKnownPeopleScope(): KnownPeopleView {
  return use(KnownPeopleContext);
}

export function KnownPeopleScope({
  mediaItemId,
  children,
}: {
  mediaItemId: string;
  children: ReactNode;
}) {
  const view = useKnownPeople(mediaItemId);
  return <KnownPeopleContext value={view}>{children}</KnownPeopleContext>;
}
