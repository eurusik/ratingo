'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { useTranslation } from '@/shared/i18n';
import { MEDIA_ROW_POSTER } from '@/shared/ui';
import type { SettingsSection } from '../model/settings-sections';
import { ImportSkeleton } from './import/import-skeleton';
import { CARD_LIST, FOLLOWED_LIST } from './settings-card';

const LIST_GROUPS = [
  { name: 'account', rows: 2 },
  { name: 'app', rows: 2 },
  { name: 'data', rows: 1 },
];
const PROVIDER_ROWS = 3;
const PRIVACY_SWITCHES = 4;
const FOLLOWED_ROWS = 5;

function Bar({ className }: { className: string }) {
  return <Skeleton className={cn('rounded-md', className)} />;
}

function GroupTitle() {
  return <Bar className="mx-1 h-3.5 w-24 md:mx-0 md:h-5 md:w-36" />;
}

function SkeletonCard({ count, Row }: { count: number; Row: () => ReactNode }) {
  return (
    <ul className={CARD_LIST}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <Row />
        </li>
      ))}
    </ul>
  );
}

function ListRowSkeleton() {
  return (
    <div className="flex min-h-13 items-center gap-3.5">
      <Skeleton className="size-7.5 shrink-0 rounded-lg" />
      <Bar className="h-4 w-28" />
      <Bar className="ms-auto h-3.5 w-16" />
    </div>
  );
}

function SettingsListSkeleton() {
  return (
    <div className="flex flex-col gap-5.5">
      <div className="flex items-center gap-3.5 rounded-[20px] bg-surface p-4">
        <Skeleton className="size-14 shrink-0 rounded-full" />
        <span className="flex flex-1 flex-col gap-2">
          <Bar className="h-4 w-28" />
          <Bar className="h-3.5 w-48" />
        </span>
      </div>
      {LIST_GROUPS.map((group) => (
        <div key={group.name} className="flex flex-col gap-2">
          <GroupTitle />
          <SkeletonCard count={group.rows} Row={ListRowSkeleton} />
        </div>
      ))}
      <Skeleton className="h-12 rounded-full" />
    </div>
  );
}

function FieldSkeleton({ hasHint = false, className }: { hasHint?: boolean; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Bar className="h-4 w-32" />
      <Skeleton className="h-12 rounded-full" />
      {hasHint ? <Bar className="h-3.5 w-3/4" /> : null}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-5.5 md:rounded-3xl md:bg-surface md:p-6">
      <div className="flex flex-col items-center gap-2.5 md:flex-row md:gap-4.5">
        <Skeleton className="size-24 shrink-0 rounded-full md:size-22" />
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Skeleton className="h-9 w-32 rounded-full" />
          <Bar className="h-3.5 w-64" />
        </div>
      </div>
      <div className="flex flex-col gap-4 md:gap-4.5 lg:grid lg:grid-cols-2">
        <FieldSkeleton hasHint />
        <FieldSkeleton hasHint />
        <div className="flex flex-col gap-2 lg:col-span-2">
          <Bar className="h-4 w-20" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
        <FieldSkeleton />
        <FieldSkeleton hasHint />
      </div>
    </div>
  );
}

function SettingsHomeSkeleton() {
  return (
    <>
      <div className="md:hidden">
        <SettingsListSkeleton />
      </div>
      <div className="max-md:hidden">
        <ProfileSkeleton />
      </div>
    </>
  );
}

function ProviderRowSkeleton() {
  return (
    <div className="flex min-h-15 items-center gap-3 py-2.5 md:min-h-18 md:gap-3.5 md:py-3">
      <Skeleton className="size-8 shrink-0 rounded-full md:size-10" />
      <span className="flex flex-1 flex-col gap-2">
        <Bar className="h-4 w-24" />
        <Bar className="h-3.5 w-36" />
      </span>
      <Skeleton className="h-9 w-28 shrink-0 rounded-full" />
    </div>
  );
}

function Footnote() {
  return (
    <div className="mx-1 flex flex-col gap-1.5 md:mx-0">
      <Bar className="h-3 w-full" />
      <Bar className="h-3 w-1/2" />
    </div>
  );
}

function SecuritySkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <GroupTitle />
      <SkeletonCard count={PROVIDER_ROWS} Row={ProviderRowSkeleton} />
      <Footnote />
    </div>
  );
}

function SwitchRowSkeleton() {
  return (
    <div className="flex min-h-16 items-center gap-3 py-2.5 md:min-h-17 md:gap-4 md:py-3">
      <span className="flex flex-1 flex-col gap-2">
        <Bar className="h-4 w-40" />
        <Bar className="h-3 w-3/4" />
      </span>
      <Skeleton className="h-7 w-12 shrink-0 rounded-full" />
    </div>
  );
}

function PrivacySkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <SkeletonCard count={PRIVACY_SWITCHES} Row={SwitchRowSkeleton} />
      <Footnote />
    </div>
  );
}

export function FollowedRowsSkeleton() {
  return (
    <div className={FOLLOWED_LIST}>
      {Array.from({ length: FOLLOWED_ROWS }, (_, index) => (
        <div key={index} className="flex items-center gap-3.5 py-1.5 md:gap-4.5 md:py-2">
          <Skeleton className={cn('shrink-0', MEDIA_ROW_POSTER)} />
          <span className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4.5 w-3/5 rounded-md" />
            <Skeleton className="h-3.5 w-1/4 rounded-md" />
            <Skeleton className="h-3.5 w-2/5 rounded-md" />
          </span>
          <Skeleton className="h-11 w-26 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function NotificationsSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Bar className="h-3.5 w-full" />
        <Bar className="h-3.5 w-full" />
        <Bar className="h-3.5 w-1/4" />
      </div>
      <div className="flex flex-col gap-2">
        <GroupTitle />
        <Skeleton className="h-11 rounded-full" />
        <FollowedRowsSkeleton />
      </div>
      <div className="flex flex-col gap-2">
        <GroupTitle />
        <SkeletonCard count={1} Row={SwitchRowSkeleton} />
      </div>
    </div>
  );
}

const SECTION_SKELETONS: Record<Exclude<SettingsSection, 'import'>, () => ReactNode> = {
  profile: ProfileSkeleton,
  security: SecuritySkeleton,
  notifications: NotificationsSkeleton,
  privacy: PrivacySkeleton,
};

export function SectionSkeleton({ section }: { section?: SettingsSection }) {
  const { dict } = useTranslation();
  if (section === 'import') return <ImportSkeleton />;
  const Content = section ? SECTION_SKELETONS[section] : SettingsHomeSkeleton;

  return (
    <div role="status" aria-busy>
      <span className="sr-only">{dict.common.loading}</span>
      <Content />
    </div>
  );
}
