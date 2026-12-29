import { Skeleton } from '@heroui/react';

interface UserCardSkeletonProps {
  label: string;
  hasAction: boolean;
}

export function UserCardSkeleton({ label, hasAction }: UserCardSkeletonProps) {
  return (
    <div role="status" aria-label={label} className="flex flex-col">
      <Skeleton className="h-18 w-full rounded-none" />
      <div className="flex flex-col gap-4 px-5 pb-5">
        <Skeleton className="-mt-8 size-16 rounded-full ring-4 ring-overlay" />
        <div className="flex h-[49px] flex-col justify-evenly">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-4 w-44 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-[47px] w-20 rounded-xl" />
          <Skeleton className="h-[47px] w-20 rounded-xl" />
        </div>
        {hasAction ? <Skeleton className="h-11 w-full rounded-full" /> : null}
        <Skeleton className="h-11 w-full rounded-full" />
      </div>
    </div>
  );
}
