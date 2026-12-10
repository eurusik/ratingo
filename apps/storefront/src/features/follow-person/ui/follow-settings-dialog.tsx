'use client';

import { useEffect, useMemo } from 'react';
import { Skeleton } from '@heroui/react';
import { useQueryClient } from '@tanstack/react-query';
import {
  FOLLOWED_PERSON_IDS_KEY,
  PersonAvatar,
  creditGroupHint,
  orderCreditGroups,
  usePersonFollow,
} from '@/entities/person';
import type { CreditGroup, PersonGroupSummary } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  ResponsiveDialog,
  RowTextButton,
  SWITCH_LIST,
  SectionError,
  SettingSwitch,
  SettingSwitchSkeleton,
  SheetAction,
} from '@/shared/ui';
import { formatFollowedSince } from '../model/followed-since';
import { isLastNotified, isNotified, withGroupNotified } from '../model/notify-groups';
import { usePersonFollows, type FollowablePerson } from '../model/person-follows';

interface FollowSettingsPerson extends FollowablePerson {
  profileUrl?: string | null;
}

export interface FollowSettingsDialogProps {
  person: FollowSettingsPerson;
  groups: readonly PersonGroupSummary[];
  defaultGroup: CreditGroup | null;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function FollowSettingsDialog({
  person,
  groups,
  defaultGroup,
  isOpen,
  onOpenChange,
}: FollowSettingsDialogProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.followPerson;
  const queryClient = useQueryClient();
  const followState = usePersonFollow(person.tmdbId, isOpen);
  const follow = followState.status === 'ready' ? followState.follow : null;
  const isNotFollowing = isOpen && followState.status === 'not-following';

  useEffect(() => {
    if (isNotFollowing) void queryClient.invalidateQueries({ queryKey: FOLLOWED_PERSON_IDS_KEY });
  }, [isNotFollowing, queryClient]);
  const { unfollow, setNotifyGroups } = usePersonFollows();
  const orderedGroups = useMemo(
    () => orderCreditGroups(groups, defaultGroup),
    [groups, defaultGroup],
  );
  const available = orderedGroups.map(({ group }) => group);
  const followedSince = follow ? formatFollowedSince(follow.followedAt, locale) : undefined;
  const isLoading = !follow && followState.status !== 'failed';
  const since = followedSince ? interpolate(copy.since, { date: followedSince }) : undefined;

  const close = () => onOpenChange(false);
  const stopFollowing = () => {
    if (!follow) return;
    close();
    unfollow(person, follow.notifyGroups);
  };

  return (
    <ResponsiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={person.name}
      description={
        isLoading ? <Skeleton aria-hidden className="my-0.75 h-3.5 w-28 rounded-md" /> : since
      }
      leading={
        <PersonAvatar
          name={person.name}
          photoUrl={person.profileUrl}
          pixels={48}
          className="size-12 shrink-0 text-lg font-bold"
        />
      }
      footer={
        <div className="flex w-full flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
          <RowTextButton label={copy.unfollow} onPress={stopFollowing} isDisabled={!follow}>
            {copy.unfollow}
          </RowTextButton>
          <SheetAction
            onPress={close}
            className="self-stretch md:h-11 md:w-auto md:self-auto md:px-6 md:text-[15px] md:font-semibold"
          >
            {copy.done}
          </SheetAction>
        </div>
      }
    >
      {followState.status === 'failed' ? (
        <SectionError
          title={copy.loadFailed}
          onRetry={followState.retry}
          isRetrying={followState.isRetrying}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-muted">{copy.notifyAbout}</p>
          {follow ? (
            <ul className={SWITCH_LIST}>
              {orderedGroups.map((summary) => {
                const isLastRole = isLastNotified(follow.notifyGroups, available, summary.group);
                return (
                  <li key={summary.group}>
                    <SettingSwitch
                      label={dict.person.groups[summary.group]}
                      hint={creditGroupHint(summary, dict, locale)}
                      isSelected={isNotified(follow.notifyGroups, summary.group)}
                      isDisabled={isLastRole}
                      disabledReason={isLastRole ? copy.lastRole : undefined}
                      onChange={(isOn) =>
                        setNotifyGroups(
                          person,
                          withGroupNotified(follow.notifyGroups, available, summary.group, isOn),
                        )
                      }
                    />
                  </li>
                );
              })}
            </ul>
          ) : (
            <div role="status" aria-busy>
              <span className="sr-only">{dict.common.loading}</span>
              <ul aria-hidden className={SWITCH_LIST}>
                {orderedGroups.map(({ group }) => (
                  <li key={group}>
                    <SettingSwitchSkeleton />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </ResponsiveDialog>
  );
}
