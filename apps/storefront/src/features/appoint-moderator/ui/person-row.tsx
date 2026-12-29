'use client';

import type { ReactNode } from 'react';
import { Skeleton } from '@heroui/react';
import { cn } from '@ratingo/web-core/lib';
import type { TeamCandidate } from '@/shared/api';
import { ImageAvatar } from '@/shared/ui';

const AVATAR_PIXELS = 40;

interface PersonRowProps {
  person: Pick<TeamCandidate, 'username' | 'avatarUrl'>;
  details: ReactNode;
  isWarning?: boolean;
}

export function PersonRow({ person, details, isWarning = false }: PersonRowProps) {
  return (
    <>
      <ImageAvatar
        aria-hidden
        name={person.username}
        src={person.avatarUrl}
        pixels={AVATAR_PIXELS}
        className="size-10 shrink-0"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-base font-bold">{person.username}</span>
        <span
          className={cn(
            'truncate text-sm',
            isWarning ? 'text-warning-soft-foreground' : 'text-muted',
          )}
        >
          {details}
        </span>
      </span>
    </>
  );
}

export function PersonRowSkeleton() {
  return (
    <>
      <Skeleton className="size-10 shrink-0 rounded-full" />
      <span className="flex h-11 flex-1 flex-col justify-evenly">
        <Skeleton className="h-4 w-2/5 rounded-md" />
        <Skeleton className="h-3.5 w-3/5 rounded-md" />
      </span>
    </>
  );
}
