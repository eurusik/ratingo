'use client';

import { useMutationState, type Mutation } from '@tanstack/react-query';
import { MY_PEOPLE_KEY } from './followed-people-keys';

export const FOLLOW_MUTATION_KEY = [...MY_PEOPLE_KEY, 'follow'] as const;

export type FollowChangeKind = 'follow' | 'unfollow' | 'restore' | 'roles';

export interface FollowChangeVariables {
  person: { tmdbId: number };
  change: { kind: FollowChangeKind };
}

function changesPerson(tmdbId: number) {
  return (mutation: Mutation<unknown, Error, unknown, unknown>) =>
    (mutation.state.variables as FollowChangeVariables | undefined)?.person.tmdbId === tmdbId;
}

function kindOf(mutation: Mutation<unknown, Error, unknown, unknown>): FollowChangeKind {
  return (mutation.state.variables as FollowChangeVariables).change.kind;
}

type MembershipChangeKind = Exclude<FollowChangeKind, 'roles'>;

function isMembershipChange(kind: FollowChangeKind): kind is MembershipChangeKind {
  return kind !== 'roles';
}

export function usePendingMembershipChange(tmdbId: number): MembershipChangeKind | null {
  const kinds = useMutationState({
    filters: {
      mutationKey: FOLLOW_MUTATION_KEY,
      status: 'pending',
      predicate: changesPerson(tmdbId),
    },
    select: kindOf,
  });
  return kinds.filter(isMembershipChange).at(-1) ?? null;
}
