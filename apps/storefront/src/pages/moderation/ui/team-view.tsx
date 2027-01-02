'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Skeleton } from '@heroui/react';
import { ListFilter, Plus, UserMinus } from 'lucide-react';
import { useAuth } from '@ratingo/web-core/auth';
import { cn } from '@ratingo/web-core/lib';
import { AddModeratorDialog, TEAM_QUERY_KEY, useTeam } from '@/features/appoint-moderator';
import { UserCardTrigger } from '@/entities/user';
import type { TeamMember } from '@/shared/api';
import { moderationChangesRoute } from '@/shared/config';
import { formatCount, interpolate, useTranslation } from '@/shared/i18n';
import { preloadWhenIdle, useCloseOnHide } from '@/shared/lib';
import {
  ConfirmDialog,
  ImageAvatar,
  MediaRow,
  AppearingReveal,
  Reveal,
  ROW_FRAME,
  RowMenuDropdown,
  RowStatus,
  SectionError,
} from '@/shared/ui';
import { PullToRefresh } from '@/shared/ui/gestures';
import { useRemoveModerator } from '../model/team-queries';
import { ModerationShell, SectionChips, useSectionHeader } from './moderation-shell';
import { RoleHistory } from './role-history';

const AVATAR_PIXELS = 44;

const SKELETON_ROWS = 3;

function MembersSkeleton() {
  return (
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
  );
}

function TeamSkeleton() {
  const { isAdmin } = useAuth();
  return (
    <>
      <SectionChips current="team" />
      {isAdmin ? <Skeleton aria-hidden className="h-12 w-full rounded-full md:hidden" /> : null}
      <MembersSkeleton />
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
          <RowStatus>{dict.appointModerator.roles[role]}</RowStatus>
          {role === 'moderator' && onRemove ? (
            <span className="-me-2.5 flex">
              <RowMenuDropdown
                label={interpolate(copy.menuFor, { name: username })}
                items={[
                  {
                    id: 'changes',
                    label: copy.showChanges,
                    icon: ListFilter,
                    href: moderationChangesRoute(username),
                  },
                  {
                    id: 'remove',
                    label: copy.remove.action,
                    icon: UserMinus,
                    isDanger: true,
                    onAction: onRemove,
                  },
                ]}
              />
            </span>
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
            title: interpolate(copy.remove.title, { name: asked.username }),
          }}
          isOpen={isAsking}
          onKeep={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            removal.mutate(asked.id);
          }}
        />
      ) : null}
      {isAdmin ? <RoleHistory /> : null}
    </Reveal>
  );
}

function MembersSection() {
  const { dict } = useTranslation();
  const queryClient = useQueryClient();
  const team = useTeam();

  if (team.isPending) return <MembersSkeleton />;
  if (!team.data) {
    return (
      <SectionError
        title={dict.moderation.team.failed}
        onRetry={() => void team.refetch()}
        isRetrying={team.isFetching}
        className="min-h-80"
      />
    );
  }
  return (
    <PullToRefresh
      fillsHeight
      onRefresh={() => queryClient.refetchQueries({ queryKey: TEAM_QUERY_KEY, type: 'active' })}
    >
      <Members members={team.data.members} />
    </PullToRefresh>
  );
}

function AddButton({ onPress, className }: { onPress: () => void; className: string }) {
  const { dict } = useTranslation();
  return (
    <Button
      variant="tertiary"
      onPress={onPress}
      className={cn('gap-2 rounded-full font-semibold', className)}
    >
      <Plus aria-hidden className="size-4.5" />
      {dict.appointModerator.search.open}
    </Button>
  );
}

export function TeamView() {
  const { isAdmin } = useAuth();
  const header = useSectionHeader('team');
  const [formKey, setFormKey] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  useCloseOnHide(setIsAdding);
  useEffect(() => (isAdmin ? preloadWhenIdle(AddModeratorDialog.preload) : undefined), [isAdmin]);

  const add = () => {
    setFormKey((current) => current + 1);
    setIsAdding(true);
  };

  return (
    <ModerationShell
      section="team"
      header={{
        ...header,
        actions: (
          <>
            {header.actions}
            {isAdmin ? (
              <AppearingReveal className="hidden md:block">
                <AddButton onPress={add} className="min-h-tap px-4" />
              </AppearingReveal>
            ) : null}
          </>
        ),
      }}
      skeleton={<TeamSkeleton />}
    >
      <SectionChips current="team" />
      {isAdmin ? <AddButton onPress={add} className="h-12 w-full text-[15px] md:hidden" /> : null}
      <MembersSection />
      {formKey > 0 ? (
        <AddModeratorDialog key={formKey} isOpen={isAdding} onClose={() => setIsAdding(false)} />
      ) : null}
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
