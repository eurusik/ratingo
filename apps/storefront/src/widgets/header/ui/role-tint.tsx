'use client';

import { useState } from 'react';
import { cn } from '@ratingo/web-core/lib';
import type { TeamRole } from '@/entities/team-role';

const ROLE_COLOR: Record<TeamRole, string> = {
  admin: '[--role:var(--danger)]',
  moderator: '[--role:var(--accent)]',
};

export function RoleTint({ role }: { role: TeamRole }) {
  const [isArriving, setIsArriving] = useState(true);
  return (
    <span
      aria-hidden
      onAnimationEnd={() => setIsArriving(false)}
      className={cn(
        'pointer-events-none absolute inset-0 -z-1 bg-[radial-gradient(75%_260%_at_100%_0%,var(--role),transparent)] mask-b-from-35% opacity-42 max-md:[@media(display-mode:browser)]:mask-t-from-50% md:bg-[linear-gradient(to_left,var(--role),transparent_38%)] md:mask-none md:opacity-30',
        ROLE_COLOR[role],
        isArriving && 'animate-fade-in motion-reduce:animate-none',
      )}
    />
  );
}
