'use client';

import { useMemo } from 'react';
import {
  PersonAvatar,
  creditGroupHint,
  orderCreditGroups,
  useFollowedPerson,
} from '@/entities/person';
import type { CreditGroup, PersonGroupSummary } from '@/shared/api';
import { interpolate, useTranslation } from '@/shared/i18n';
import {
  ResponsiveDialog,
  RowTextButton,
  SWITCH_LIST,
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
  const { follow, isLoading } = useFollowedPerson(person.tmdbId, isOpen);
  const { unfollow, setNotifyGroups } = usePersonFollows();
  const orderedGroups = useMemo(
    () => orderCreditGroups(groups, defaultGroup),
    [groups, defaultGroup],
  );
  const available = orderedGroups.map(({ group }) => group);
  const notifyGroups = follow?.notifyGroups ?? null;
  const since = follow
    ? interpolate(copy.since, { date: formatFollowedSince(follow.followedAt, locale) })
    : undefined;

  const close = () => onOpenChange(false);
  const stopFollowing = () => {
    close();
    unfollow(person, notifyGroups);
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
          <RowTextButton label={copy.unfollow} onPress={stopFollowing} isPending={isLoading}>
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
        <ul className={SWITCH_LIST}>
          {orderedGroups.map((summary) => (
            <li key={summary.group}>
              <SettingSwitch
                label={dict.person.groups[summary.group]}
                hint={creditGroupHint(summary, dict, locale)}
                isSelected={isNotified(notifyGroups, summary.group)}
                isDisabled={isLoading || isLastNotified(notifyGroups, available, summary.group)}
                onChange={(isOn) =>
                  setNotifyGroups(
                    person,
                    withGroupNotified(notifyGroups, available, summary.group, isOn),
                  )
                }
              />
            </li>
          ))}
        </ul>
      </div>
    </ResponsiveDialog>
  );
}
