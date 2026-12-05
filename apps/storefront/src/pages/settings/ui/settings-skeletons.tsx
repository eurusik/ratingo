'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import { ListSearchSkeleton } from '@/shared/ui';
import { PRIVACY_TOGGLE_COUNT } from '../model/privacy-toggles';
import type { SettingsPage } from '../model/settings-sections';
import { FollowedRowsSkeleton } from './followed-skeleton';
import { ImportSkeletonRows } from './import/import-skeleton';
import { LoadingStatus } from './loading-status';
import { SWITCH_ROW } from './setting-switch';
import { ACCOUNT_CARD, CARD_LIST, LIST_ROW, ROW_ICON } from './settings-card';
import { SectionHeader } from './settings-headers';
import { SettingsShell, useShellHeader } from './settings-shell';

const LIST_GROUPS = [
  { name: 'account', rows: 2 },
  { name: 'app', rows: 2 },
  { name: 'data', rows: 1 },
];
const PROVIDER_ROWS = 3;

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
    <div className={LIST_ROW}>
      <Skeleton className={ROW_ICON} />
      <Bar className="h-4 w-28" />
      <Bar className="ms-auto h-3.5 w-16" />
    </div>
  );
}

function SettingsListSkeleton() {
  return (
    <div className="flex flex-col gap-5.5">
      <div className={ACCOUNT_CARD}>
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
    <div className={SWITCH_ROW}>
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
      <SkeletonCard count={PRIVACY_TOGGLE_COUNT} Row={SwitchRowSkeleton} />
      <Footnote />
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
        <ListSearchSkeleton />
        <FollowedRowsSkeleton />
      </div>
      <div className="flex flex-col gap-2">
        <GroupTitle />
        <SkeletonCard count={1} Row={SwitchRowSkeleton} />
      </div>
    </div>
  );
}

const PAGE_SKELETONS: Record<SettingsPage, () => ReactNode> = {
  home: SettingsHomeSkeleton,
  profile: ProfileSkeleton,
  security: SecuritySkeleton,
  notifications: NotificationsSkeleton,
  privacy: PrivacySkeleton,
  import: ImportSkeletonRows,
};

export function SettingsBodySkeleton({ page }: { page: SettingsPage }) {
  const Content = PAGE_SKELETONS[page];
  return (
    <LoadingStatus>
      <Content />
    </LoadingStatus>
  );
}

export function SettingsPageSkeleton({ page }: { page: SettingsPage }) {
  const header = useShellHeader(page);
  const skeleton = <SettingsBodySkeleton page={page} />;

  return (
    <SettingsShell {...header} skeleton={skeleton}>
      <SectionHeader title={header.desktopTitle} />
      {skeleton}
    </SettingsShell>
  );
}
