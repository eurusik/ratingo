'use client';

import { useCallback } from 'react';
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { MY_PEOPLE_KEY, followedPersonIdsKey, personFollowKey } from '@/entities/person';
import { peopleApi, type NotifyGroups, type PersonFollow } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import { openFollowSettings, type SettingsOpener } from './follow-settings-request';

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
  openSettings?: SettingsOpener;
}

interface Snapshot {
  idsKey: QueryKey;
  followKey: QueryKey;
  ids: number[] | undefined;
  follow: PersonFollow | null | undefined;
}

const FOLLOW_MUTATION_KEY = [...MY_PEOPLE_KEY, 'follow'] as const;
const followedToastIds = new Map<number, string>();

function closeFollowedToast(tmdbId: number): void {
  const toastId = followedToastIds.get(tmdbId);
  if (toastId) toast.close(toastId);
  followedToastIds.delete(tmdbId);
}
const FOLLOW_MUTATION_SCOPE = 'person-follow';

function undoKey(tmdbId: number): string {
  return `person-follow:${tmdbId}`;
}

async function send(tmdbId: number, change: FollowChange): Promise<NotifyGroups | undefined> {
  if (change.kind === 'unfollow') {
    await peopleApi.unfollow(tmdbId);
    return undefined;
  }
  const result =
    change.kind === 'follow'
      ? await peopleApi.follow(tmdbId)
      : await peopleApi.follow(tmdbId, change.notifyGroups);
  return result.notifyGroups;
}

function withFollowedId(ids: readonly number[], tmdbId: number, isFollowing: boolean): number[] {
  const others = ids.filter((id) => id !== tmdbId);
  return isFollowing ? [...others, tmdbId] : others;
}

function withNotifyGroups(
  follow: PersonFollow | null | undefined,
  notifyGroups: NotifyGroups,
): PersonFollow | null | undefined {
  return follow ? { ...follow, notifyGroups } : follow;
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
    (tmdbId: number, openSettings?: SettingsOpener) => {
      closeFollowedToast(tmdbId);
      const toastId = toast(copy.followed, {
        actionProps: {
          children: copy.configure,
          variant: 'tertiary',
          size: 'sm',
          onPress: () => {
            closeFollowedToast(tmdbId);
            openFollowSettings(tmdbId, openSettings);
          },
        },
        onClose: () => {
          if (followedToastIds.get(tmdbId) === toastId) followedToastIds.delete(tmdbId);
        },
      });
      followedToastIds.set(tmdbId, toastId);
    },
    [copy],
  );

  const { mutate } = useMutation({
    mutationKey: FOLLOW_MUTATION_KEY,
    scope: { id: FOLLOW_MUTATION_SCOPE },
    mutationFn: ({ person, change }: FollowMutation) => send(person.tmdbId, change),
    onMutate: async ({ person, change }): Promise<Snapshot> => {
      const idsKey = followedPersonIdsKey(userId);
      const followKey = personFollowKey(userId, person.tmdbId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: idsKey }),
        queryClient.cancelQueries({ queryKey: followKey }),
      ]);
      const ids = queryClient.getQueryData<number[]>(idsKey);
      const follow = queryClient.getQueryData<PersonFollow | null>(followKey);
      const isFollowing = change.kind !== 'unfollow';
      if (ids) queryClient.setQueryData(idsKey, withFollowedId(ids, person.tmdbId, isFollowing));
      if (change.kind === 'unfollow') queryClient.setQueryData(followKey, null);
      if (change.kind === 'roles' || change.kind === 'restore') {
        queryClient.setQueryData(followKey, withNotifyGroups(follow, change.notifyGroups));
      }
      return { idsKey, followKey, ids, follow };
    },
    onSuccess: (notifyGroups, { person, change, openSettings }, snapshot) => {
      track('follow_person', { action: change.kind });
      if (change.kind === 'follow') showFollowed(person.tmdbId, openSettings);
      if (change.kind === 'roles' && notifyGroups !== undefined && isOnlyChange()) {
        queryClient.setQueryData<PersonFollow | null>(snapshot.followKey, (follow) =>
          withNotifyGroups(follow, notifyGroups),
        );
      }
    },
    onError: (error, { person, change }, snapshot) => {
      console.error('Changing a person follow failed', {
        tmdbId: person.tmdbId,
        change: change.kind,
        error,
      });
      if (snapshot && isOnlyChange()) {
        queryClient.setQueryData(snapshot.idsKey, snapshot.ids);
        queryClient.setQueryData(snapshot.followKey, snapshot.follow);
      }
      closeUndoToast(undoKey(person.tmdbId));
      toast.danger(copy.failed);
    },
    onSettled: async (_notifyGroups, error, { change }) => {
      if (!isOnlyChange()) return;
      const isSavedRoleChange = change.kind === 'roles' && !error;
      await queryClient.invalidateQueries({
        queryKey: MY_PEOPLE_KEY,
        refetchType: isSavedRoleChange ? 'none' : 'active',
      });
    },
  });

  const follow = useCallback(
    (person: FollowablePerson, openSettings?: SettingsOpener) =>
      runSignedIn(() => mutate({ person, change: { kind: 'follow' }, openSettings }), {
        kind: 'follow',
        title: person.name,
        personTmdbId: person.tmdbId,
      }),
    [mutate, runSignedIn],
  );

  const unfollow = useCallback(
    (person: FollowablePerson, restoreTo: NotifyGroups) => {
      closeFollowedToast(person.tmdbId);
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
