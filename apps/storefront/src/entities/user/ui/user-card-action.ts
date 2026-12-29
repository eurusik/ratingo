'use client';

import { createContext, useContext, type ReactNode } from 'react';

type CardPerson = { id: string; username: string };

type UserCardAction = (person: CardPerson, onStart: () => void) => ReactNode;

const UserCardActionContext = createContext<UserCardAction | null>(null);

export const UserCardActionProvider = UserCardActionContext.Provider;

export function useUserCardAction(): UserCardAction | null {
  return useContext(UserCardActionContext);
}
