'use client';

import { useEffect, useState } from 'react';
import { Button, Skeleton } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { UserCardTrigger } from '@/entities/user';
import type { TeamMember } from '@/shared/api';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { createPreloadedComponent, preloadWhenIdle, useCloseOnHide } from '@/shared/lib';
import {
  ConfirmDialog,
  ImageAvatar,
  MediaRow,
  Reveal,
  ROW_FRAME,
  RowStatus,
  RowTextButton,
  SectionError,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { useRemoveModerator, useTeam } from '../model/team-queries';
import { ModerationShell, SectionChips, useSectionHeader } from './moderation-shell';

const AVATAR_PIXELS = 44;

const SKELETON_ROWS = 3;

const AddModeratorDialog = createPreloadedComponent(() =>
  import('./add-moderator-dialog').then((module) => module.AddModeratorDialog),
);

function TeamSkeleton() {
  return (
    <>
      <SectionChips current="team" />
      <ul aria-hidden className="flex flex-col">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <li key={index} className={ROW_FRAME}>
            <span className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4.5">
              <Skeleton className="size-11 shrink-0 rounded-full" />
              <span className="flex h-[45px] flex-1 flex-col justify-evenly md:h-[47px]">
                <Skeleton className="h-4 w-2/5 rounded-md" />
                <Skeleton className="h-3.5 w-1/4 rounded-md" />
              </span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

interface MemberRowProps {
  member: TeamMember;
  onRemove?: () => void;
}

function MemberRow({ member, onRemove }: MemberRowProps) {
  const { dict, locale } = useTranslation();
  const copy = dict.moderation.team;
  const { username, avatarUrl, role, changesCount } = member;

  return (
    <MediaRow
      title={
        <UserCardTrigger
          person={member}
          className="max-w-full rounded break-words hover:underline hover:underline-offset-3"
        >
          {username}
        </UserCardTrigger>
      }
      identity={
        changesCount > 0 ? formatCount(changesCount, copy.changeCount, locale) : copy.noChanges
      }
      art={
        <UserCardTrigger person={member} isDecorative className="shrink-0 rounded-full">
          <ImageAvatar name={username} src={avatarUrl} pixels={AVATAR_PIXELS} className="size-11" />
        </UserCardTrigger>
      }
      action={
        <>
          {role === 'admin' ? <RowStatus>{copy.admin}</RowStatus> : null}
          {role === 'moderator' && onRemove ? (
            <RowTextButton
              label={interpolate(copy.remove.label, { name: username })}
              onPress={onRemove}
            >
              {copy.remove.action}
            </RowTextButton>
          ) : null}
        </>
      }
    />
  );
}

function Members({ members }: { members: readonly TeamMember[] }) {
  const { dict } = useTranslation();
  const { isAdmin } = useAuth();
  const copy = dict.moderation.team;
  const removal = useRemoveModerator();
  const [asked, setAsked] = useState<TeamMember>();
  const [isAsking, setIsAsking] = useState(false);
  useCloseOnHide(setIsAsking);

  const ask = (member: TeamMember) => {
    setAsked(member);
    setIsAsking(true);
  };

  return (
    <Reveal className="flex flex-1 flex-col gap-3">
      <ul className="flex flex-col">
        {members.map((member) => (
          <li key={member.id}>
            <MemberRow member={member} onRemove={isAdmin ? () => ask(member) : undefined} />
          </li>
        ))}
      </ul>
      {members.every(({ role }) => role === 'admin') ? (
        <p className="text-[15px] text-muted">{copy.noModerators}</p>
      ) : null}
      {asked ? (
        <ConfirmDialog
          copy={{
            ...copy.remove,
            text: interpolate(copy.remove.text, { name: asked.username }),
          }}
          isOpen={isAsking}
          onKeep={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            removal.mutate(asked.id);
          }}
        />
      ) : null}
    </Reveal>
  );
}

function Team() {
  const { dict } = useTranslation();
  const team = useTeam();

  if (team.isPending) return <TeamSkeleton />;
  return (
    <>
      <SectionChips current="team" />
      {team.data ? (
        <PullToRefresh fillsHeight onRefresh={() => team.refetch()}>
          <Members members={team.data.members} />
        </PullToRefresh>
      ) : (
        <SectionError
          title={dict.moderation.team.failed}
          onRetry={() => void team.refetch()}
          isRetrying={team.isFetching}
          className="min-h-80"
        />
      )}
    </>
  );
}

function AddModerator() {
  const { dict } = useTranslation();
  const { action } = dict.moderation.team.add;
  const [formKey, setFormKey] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  useCloseOnHide(setIsOpen);
  useEffect(() => preloadWhenIdle(AddModeratorDialog.preload), []);

  const open = () => {
    setFormKey((current) => current + 1);
    setIsOpen(true);
  };

  return (
    <>
      <Button
        isIconOnly
        variant="ghost"
        aria-label={action}
        onPress={open}
        className="-me-2 size-11 rounded-full text-foreground md:hidden"
      >
        <Plus aria-hidden className="size-6" />
      </Button>
      <Button
        variant="secondary"
        onPress={open}
        className="hidden h-11 rounded-full text-foreground md:inline-flex"
      >
        <Plus aria-hidden className="size-4.5" />
        {action}
      </Button>
      {formKey > 0 ? (
        <AddModeratorDialog key={formKey} isOpen={isOpen} onClose={() => setIsOpen(false)} />
      ) : null}
    </>
  );
}

export function TeamView() {
  const { isAdmin } = useAuth();
  const header = useSectionHeader('team');

  return (
    <ModerationShell
      section="team"
      header={{
        ...header,
        actions: isAdmin ? (
          <Reveal>
            <AddModerator />
          </Reveal>
        ) : undefined,
      }}
      skeleton={<TeamSkeleton />}
    >
      <Team />
    </ModerationShell>
  );
}

export function TeamViewSkeleton() {
  return (
    <ModerationShell section="team" header={useSectionHeader('team')} skeleton={<TeamSkeleton />}>
      <TeamSkeleton />
    </ModerationShell>
  );
}
