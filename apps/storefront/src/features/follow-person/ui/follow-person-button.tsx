'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@heroui/react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { useCloseOnHide } from '@/shared/lib';
import { cn } from '@ratingo/web-core/lib';
import { useIsFollowingPerson } from '@/entities/person';
import { useTranslation } from '@/shared/i18n';
import { ACTION_PILL } from '@/shared/ui';
import { registerSettingsOpener } from '../model/follow-settings-request';
import { usePersonFollows } from '../model/person-follows';
import { FollowSettingsDialog, type FollowSettingsDialogProps } from './follow-settings-dialog';

type FollowPersonButtonProps = Pick<
  FollowSettingsDialogProps,
  'person' | 'groups' | 'defaultGroup'
> & {
  className?: string;
};

export function FollowPersonButton({
  person,
  groups,
  defaultGroup,
  className,
}: FollowPersonButtonProps) {
  const { dict } = useTranslation();
  const isFollowing = useIsFollowingPerson(person.tmdbId);
  const hasSettings = groups.length > 0;
  const offersSettings = isFollowing && hasSettings;
  const { follow, unfollow } = usePersonFollows();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  useCloseOnHide(setSettingsOpen);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  if (isSettingsOpen && !isFollowing) setSettingsOpen(false);
  if (isSettingsOpen && !hasOpenedSettings) setHasOpenedSettings(true);
  const openSettings = useCallback(() => {
    buttonRef.current?.focus({ preventScroll: true });
    setSettingsOpen(true);
  }, []);

  useEffect(
    () => (offersSettings ? registerSettingsOpener(person.tmdbId, openSettings) : undefined),
    [offersSettings, person.tmdbId, openSettings],
  );
  const Icon = isFollowing ? Check : Plus;
  const press = () => {
    if (!isFollowing) follow(person, hasSettings ? openSettings : undefined);
    else if (hasSettings) openSettings();
    else unfollow(person);
  };

  return (
    <>
      <Button
        ref={buttonRef}
        aria-haspopup={offersSettings ? 'dialog' : undefined}
        aria-expanded={offersSettings ? isSettingsOpen : undefined}
        onPress={press}
        className={cn(
          ACTION_PILL,
          isFollowing && 'bg-default text-foreground data-[hovered=true]:bg-default-hover',
          className,
        )}
      >
        <Icon aria-hidden className="size-5 shrink-0" />
        <span className="truncate">
          {isFollowing ? dict.followPerson.following : dict.followPerson.follow}
        </span>
        {offersSettings ? <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" /> : null}
      </Button>
      {hasOpenedSettings ? (
        <FollowSettingsDialog
          person={person}
          groups={groups}
          defaultGroup={defaultGroup}
          isOpen={isSettingsOpen}
          onOpenChange={setSettingsOpen}
        />
      ) : null}
    </>
  );
}
