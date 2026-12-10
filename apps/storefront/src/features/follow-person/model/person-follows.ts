'use client';

import { useCallback } from 'react';
import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { toast } from '@heroui/react';
import {
  FOLLOWED_PERSON_IDS_KEY,
  FOLLOW_MUTATION_KEY,
  MY_PEOPLE_KEY,
  peopleCacheOwner,
  personFollowKey,
  type FollowChangeVariables,
} from '@/entities/person';
import { peopleApi, type NotifyGroups, type PersonFollow } from '@/shared/api';
import { useSignedInAction } from '@/shared/auth';
import { interpolate, useTranslation } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import {
  hasSettingsOpener,
  openFollowSettings,
  type SettingsOpener,
} from './follow-settings-request';

export interface FollowablePerson {
  tmdbId: number;
  name: string;
}

type FollowChange =
  | { kind: 'follow' }
  | { kind: 'unfollow' }
  | { kind: 'restore'; notifyGroups: NotifyGroups }
  | { kind: 'roles'; notifyGroups: NotifyGroups };

interface FollowMutation extends FollowChangeVariables {
  person: FollowablePerson;
  change: FollowChange;
  openSettings?: SettingsOpener;
}

interface Snapshot {
  userId: string | null;
  ids: number[] | undefined;
  follow: PersonFollow | null | undefined;
}

const FOLLOW_MUTATION_SCOPE = 'person-follow';
const followedToastIds = new Map<number, string>();
const clientsOwingReload = new WeakSet<QueryClient>();

function closeFollowedToast(tmdbId: number): void {
  const toastId = followedToastIds.get(tmdbId);
  if (toastId) toast.close(toastId);
  followedToastIds.delete(tmdbId);
}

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

function isMembershipChangeOf(variables: unknown, tmdbId: number): boolean {
  const { person, change } = variables as FollowChangeVariables;
  return person.tmdbId === tmdbId && change.kind !== 'roles';
}

function hasLaterMembershipChange(queryClient: QueryClient, variables: FollowMutation): boolean {
  const pending = queryClient
    .getMutationCache()
    .findAll({ mutationKey: FOLLOW_MUTATION_KEY, status: 'pending' });
  const current = pending.find((mutation) => mutation.state.variables === variables);
  return pending.some(
    (mutation) =>
      current !== undefined &&
      mutation.mutationId > current.mutationId &&
      isMembershipChangeOf(mutation.state.variables, variables.person.tmdbId),
  );
}

function notifyGroupsOf(queryClient: QueryClient, tmdbId: number): NotifyGroups {
  return (
    queryClient.getQueryData<PersonFollow | null>(personFollowKey(tmdbId))?.notifyGroups ?? null
  );
}

function restoreQuery<Data>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  previous: Data | undefined,
): void {
  if (previous === undefined) void queryClient.resetQueries({ queryKey, exact: true });
  else queryClient.setQueryData(queryKey, previous);
}

export function usePersonFollows() {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const runSignedIn = useSignedInAction();
  const copy = dict.followPerson;
  const isStillTheUserOf = useCallback(
    (snapshot: Snapshot | undefined): snapshot is Snapshot =>
      snapshot !== undefined &&
      (snapshot.userId === null || snapshot.userId === peopleCacheOwner(queryClient)),
    [queryClient],
  );

  const isOnlyChange = useCallback(
    () => queryClient.isMutating({ mutationKey: FOLLOW_MUTATION_KEY }) <= 1,
    [queryClient],
  );

  const showFollowed = useCallback(
    (tmdbId: number, openSettings?: SettingsOpener) => {
      closeFollowedToast(tmdbId);
      const configure = {
        children: copy.configure,
        variant: 'tertiary',
        size: 'sm',
        onPress: () => {
          closeFollowedToast(tmdbId);
          openFollowSettings(tmdbId, openSettings);
        },
      } as const;
      const toastId = toast(copy.followed, {
        actionProps: openSettings || hasSettingsOpener(tmdbId) ? configure : undefined,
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
      const followKey = personFollowKey(person.tmdbId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: FOLLOWED_PERSON_IDS_KEY }),
        queryClient.cancelQueries({ queryKey: followKey }),
      ]);
      const ids = queryClient.getQueryData<number[]>(FOLLOWED_PERSON_IDS_KEY);
      const follow = queryClient.getQueryData<PersonFollow | null>(followKey);
      const isFollowing = change.kind !== 'unfollow';
      if (ids) {
        queryClient.setQueryData(
          FOLLOWED_PERSON_IDS_KEY,
          withFollowedId(ids, person.tmdbId, isFollowing),
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: FOLLOWED_PERSON_IDS_KEY });
      }
      if (change.kind === 'unfollow') queryClient.setQueryData(followKey, null);
      if (change.kind === 'roles' || change.kind === 'restore') {
        queryClient.setQueryData(followKey, withNotifyGroups(follow, change.notifyGroups));
      }
      return { userId: peopleCacheOwner(queryClient), ids, follow };
    },
    onSuccess: (notifyGroups, variables, snapshot) => {
      const { person, change, openSettings } = variables;
      track('follow_person', { action: change.kind });
      if (!isStillTheUserOf(snapshot)) return;
      if (change.kind === 'follow' && !hasLaterMembershipChange(queryClient, variables)) {
        showFollowed(person.tmdbId, openSettings);
      }
      if (change.kind !== 'roles') {
        queryClient.setQueryData<number[]>(FOLLOWED_PERSON_IDS_KEY, (ids) =>
          ids ? withFollowedId(ids, person.tmdbId, change.kind !== 'unfollow') : ids,
        );
      } else if (notifyGroups !== undefined && isOnlyChange()) {
        queryClient.setQueryData<PersonFollow | null>(personFollowKey(person.tmdbId), (follow) =>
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
      if (isStillTheUserOf(snapshot)) {
        if (isOnlyChange()) {
          restoreQuery(queryClient, FOLLOWED_PERSON_IDS_KEY, snapshot.ids);
          restoreQuery(queryClient, personFollowKey(person.tmdbId), snapshot.follow);
        } else {
          clientsOwingReload.add(queryClient);
        }
      }
      closeUndoToast(undoKey(person.tmdbId));
      toast.danger(copy.failed);
    },
    onSettled: async (_notifyGroups, error, { change }) => {
      if (!isOnlyChange()) return;
      const owesReload = clientsOwingReload.delete(queryClient);
      const isSavedRoleChange = change.kind === 'roles' && !error;
      await queryClient.invalidateQueries({
        queryKey: MY_PEOPLE_KEY,
        refetchType: isSavedRoleChange && !owesReload ? 'none' : 'active',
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
    (person: FollowablePerson, restoreTo = notifyGroupsOf(queryClient, person.tmdbId)) => {
      closeFollowedToast(person.tmdbId);
      mutate({ person, change: { kind: 'unfollow' } });
      showUndoToast({
        key: undoKey(person.tmdbId),
        message: interpolate(copy.unfollowed, { name: person.name }),
        undoLabel: copy.undo,
        onUndo: () => mutate({ person, change: { kind: 'restore', notifyGroups: restoreTo } }),
      });
    },
    [copy, mutate, queryClient],
  );

  const setNotifyGroups = useCallback(
    (person: FollowablePerson, notifyGroups: NotifyGroups) =>
      mutate({ person, change: { kind: 'roles', notifyGroups } }),
    [mutate],
  );

  return { follow, unfollow, setNotifyGroups };
}
