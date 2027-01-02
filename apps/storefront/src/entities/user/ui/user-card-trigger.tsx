'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import type { UserCardOwner } from '../model/user-card-owner';
import { useUserCard } from './use-user-card';

interface UserCardTriggerProps {
  person: UserCardOwner;
  mediaItemId?: string;
  isDecorative?: boolean;
  className?: string;
  children: ReactNode;
}

export function UserCardTrigger({
  person,
  mediaItemId,
  isDecorative = false,
  className,
  children,
}: UserCardTriggerProps) {
  const { dict } = useTranslation();
  const { id, hasCard, isOpen, opensOnHover, set, leave, hoverProps, overlay } =
    useUserCard<HTMLButtonElement>(person, mediaItemId);

  if (!hasCard) return <span className={className}>{children}</span>;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    set(false);
  };

  return (
    <>
      <button
        {...hoverProps}
        type="button"
        aria-label={interpolate(dict.userCard.open, { name: person.username })}
        aria-hidden={isDecorative || undefined}
        tabIndex={isDecorative ? -1 : undefined}
        aria-expanded={isDecorative ? undefined : isOpen}
        aria-describedby={isOpen && opensOnHover ? id : undefined}
        onBlur={() => {
          if (opensOnHover) leave();
        }}
        onKeyDown={onKeyDown}
        onClick={() => set(true)}
        className={cn(
          'cursor-pointer text-start outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-focus',
          className,
        )}
      >
        {children}
      </button>
      {overlay}
    </>
  );
}
