'use client';

import { useCallback, useRef } from 'react';
import { Button } from '@heroui/react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { cn } from '@ratingo/web-core/lib';
import { useIsFollowingPerson } from '@/entities/person';
import { useTranslation } from '@/shared/i18n';
import { ACTION_PILL } from '@/shared/ui';
import { useFollowSettingsOpen } from '../model/follow-settings-request';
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
  const { follow } = usePersonFollows();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusButton = useCallback(() => buttonRef.current?.focus({ preventScroll: true }), []);
  const [isSettingsOpen, setSettingsOpen] = useFollowSettingsOpen(person.tmdbId, focusButton);
  const Icon = isFollowing ? Check : Plus;

  return (
    <>
      <Button
        ref={buttonRef}
        aria-haspopup={isFollowing ? 'dialog' : undefined}
        aria-expanded={isFollowing ? isSettingsOpen : undefined}
        onPress={isFollowing ? () => setSettingsOpen(true) : () => follow(person)}
        className={cn(ACTION_PILL, isFollowing && 'bg-default text-foreground', className)}
      >
        <Icon aria-hidden className="size-5 shrink-0" />
        <span className="truncate">
          {isFollowing ? dict.followPerson.following : dict.followPerson.follow}
        </span>
        {isFollowing ? <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" /> : null}
      </Button>
      <FollowSettingsDialog
        person={person}
        groups={groups}
        defaultGroup={defaultGroup}
        isOpen={isFollowing && isSettingsOpen}
        onOpenChange={setSettingsOpen}
      />
    </>
  );
}
