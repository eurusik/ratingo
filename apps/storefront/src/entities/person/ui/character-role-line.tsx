'use client';

import type { ReactNode } from 'react';
import { cn, pluralize } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { CharacterRole } from '../model/character-role';

interface CharacterRoleLineProps {
  role: CharacterRole;
  className?: string;
  children?: ReactNode;
}

export function CharacterRoleLine({ role, className, children }: CharacterRoleLineProps) {
  const { dict, locale } = useTranslation();

  return (
    <span className={cn('flex max-w-full min-w-0 text-muted', className)}>
      <span className="truncate">{children ?? role.role}</span>
      {role.moreCount > 0 ? (
        <>
          <span aria-hidden className="ms-1.5 shrink-0 tabular-nums">
            +{role.moreCount}
          </span>
          <span className="sr-only">
            {' '}
            {interpolate(pluralize(role.moreCount, dict.credits.moreRoles, locale), {
              count: role.moreCount,
            })}
          </span>
        </>
      ) : null}
    </span>
  );
}
