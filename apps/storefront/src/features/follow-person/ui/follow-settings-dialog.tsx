'use client';

import { useEffect, useMemo } from 'react';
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
      description={since}
      leading={
        <PersonAvatar
          name={person.name}
          photoUrl={person.profileUrl}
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
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-muted">{copy.notifyAbout}</p>
        <ul className={SWITCH_LIST} aria-busy={followState.status === 'loading'}>
          {orderedGroups.map((summary) => {
            const isLastRole =
              follow !== null && isLastNotified(follow.notifyGroups, available, summary.group);
            return (
              <li key={summary.group}>
                <SettingSwitch
                  label={dict.person.groups[summary.group]}
                  hint={creditGroupHint(summary, dict, locale)}
                  isSelected={follow ? isNotified(follow.notifyGroups, summary.group) : false}
                  isDisabled={!follow || isLastRole}
                  disabledReason={isLastRole ? copy.lastRole : undefined}
                  onChange={(isOn) => {
                    if (!follow) return;
                    setNotifyGroups(
                      person,
                      withGroupNotified(follow.notifyGroups, available, summary.group, isOn),
                    );
                  }}
                />
              </li>
            );
          })}
        </ul>
        {followState.status === 'failed' ? (
          <SectionError
            title={copy.loadFailed}
            onRetry={followState.retry}
            isRetrying={followState.isRetrying}
          />
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
