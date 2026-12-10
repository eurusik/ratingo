'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { MY_PEOPLE_KEY, followedPeopleKey, followedPersonIdsKey } from '@/entities/person';
import { peopleApi, type FollowedPerson, type NotifyGroups } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import { openFollowSettings } from './follow-settings-request';

export interface FollowablePerson {
  tmdbId: number;
  name: string;
}

type FollowChange =
  | { kind: 'follow' }
  | { kind: 'unfollow' }
  | { kind: 'restore'; notifyGroups: NotifyGroups }
  | { kind: 'roles'; notifyGroups: NotifyGroups };

interface FollowMutation {
  person: FollowablePerson;
  change: FollowChange;
}

interface Snapshot {
  idsKey: QueryKey;
  peopleKey: QueryKey;
  ids: number[] | undefined;
  people: FollowedPerson[] | undefined;
}

const FOLLOW_MUTATION_KEY = [...MY_PEOPLE_KEY, 'follow'] as const;
const FOLLOW_MUTATION_SCOPE = 'person-follow';

function undoKey(tmdbId: number): string {
  return `person-follow:${tmdbId}`;
}

function send(tmdbId: number, change: FollowChange): Promise<unknown> {
  if (change.kind === 'follow') return peopleApi.follow(tmdbId);
  if (change.kind === 'unfollow') return peopleApi.unfollow(tmdbId);
  return peopleApi.follow(tmdbId, change.notifyGroups);
}

function withFollowedId(ids: readonly number[], tmdbId: number, isFollowing: boolean): number[] {
  const others = ids.filter((id) => id !== tmdbId);
  return isFollowing ? [...others, tmdbId] : others;
}

function withFollowChange(
  people: readonly FollowedPerson[],
  tmdbId: number,
  change: Exclude<FollowChange, { kind: 'follow' }>,
): FollowedPerson[] {
  if (change.kind === 'unfollow') return people.filter((person) => person.tmdbId !== tmdbId);
  return people.map((person) =>
    person.tmdbId === tmdbId ? { ...person, notifyGroups: change.notifyGroups } : person,
  );
}

export function usePersonFollows() {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const userId = useAuth().user?.id ?? null;
  const runSignedIn = useSignedInAction();
  const copy = dict.followPerson;

  const isOnlyChange = useCallback(
    () => queryClient.isMutating({ mutationKey: FOLLOW_MUTATION_KEY }) <= 1,
    [queryClient],
  );

  const showFollowed = useCallback(
    (tmdbId: number) => {
      const toastId = toast(copy.followed, {
        actionProps: {
          children: copy.configure,
          variant: 'tertiary',
          size: 'sm',
          onPress: () => {
            toast.close(toastId);
            openFollowSettings(tmdbId);
          },
        },
      });
    },
    [copy],
  );

  const { mutate } = useMutation({
    mutationKey: FOLLOW_MUTATION_KEY,
    scope: { id: FOLLOW_MUTATION_SCOPE },
    mutationFn: ({ person, change }: FollowMutation) => send(person.tmdbId, change),
    onMutate: async ({ person, change }): Promise<Snapshot> => {
      const idsKey = followedPersonIdsKey(userId);
      const peopleKey = followedPeopleKey(userId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: idsKey }),
        queryClient.cancelQueries({ queryKey: peopleKey }),
      ]);
      const ids = queryClient.getQueryData<number[]>(idsKey);
      const people = queryClient.getQueryData<FollowedPerson[]>(peopleKey);
      const isFollowing = change.kind !== 'unfollow';
      if (ids) queryClient.setQueryData(idsKey, withFollowedId(ids, person.tmdbId, isFollowing));
      if (people && change.kind !== 'follow') {
        queryClient.setQueryData(peopleKey, withFollowChange(people, person.tmdbId, change));
      }
      return { idsKey, peopleKey, ids, people };
    },
    onSuccess: (_result, { person, change }) => {
      track('follow_person', { action: change.kind });
      if (change.kind === 'follow') showFollowed(person.tmdbId);
    },
    onError: (error, { person, change }, snapshot) => {
      console.error('Changing a person follow failed', {
        tmdbId: person.tmdbId,
        change: change.kind,
        error,
      });
      if (snapshot && isOnlyChange()) {
        queryClient.setQueryData(snapshot.idsKey, snapshot.ids);
        queryClient.setQueryData(snapshot.peopleKey, snapshot.people);
      }
      closeUndoToast(undoKey(person.tmdbId));
      toast.danger(copy.failed);
    },
    onSettled: async () => {
      if (isOnlyChange()) await queryClient.invalidateQueries({ queryKey: MY_PEOPLE_KEY });
    },
  });

  const follow = useCallback(
    (person: FollowablePerson) =>
      runSignedIn(() => mutate({ person, change: { kind: 'follow' } }), {
        kind: 'follow',
        title: person.name,
        personTmdbId: person.tmdbId,
      }),
    [mutate, runSignedIn],
  );

  const unfollow = useCallback(
    (person: FollowablePerson, restoreTo: NotifyGroups) => {
      mutate({ person, change: { kind: 'unfollow' } });
      showUndoToast({
        key: undoKey(person.tmdbId),
        message: interpolate(copy.unfollowed, { name: person.name }),
        undoLabel: copy.undo,
        onUndo: () => mutate({ person, change: { kind: 'restore', notifyGroups: restoreTo } }),
      });
    },
    [copy, mutate],
  );

  const setNotifyGroups = useCallback(
    (person: FollowablePerson, notifyGroups: NotifyGroups) =>
      mutate({ person, change: { kind: 'roles', notifyGroups } }),
    [mutate],
  );

  return { follow, unfollow, setNotifyGroups };
}
