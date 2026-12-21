'use client';

import { useId, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { useQueryClient } from '@tanstack/react-query';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useHoverIntent } from '@/widgets/media-reviews/lib/use-hover-intent';
import { useMountedOnceOpened } from '@/widgets/media-reviews/lib/use-mounted-once-opened';
import { personCardQuery } from '@/widgets/media-reviews/model/person-card/person-card-query';
import { useReviewsActions } from '../reviews-context';

const PersonCardOverlay = dynamic(
  () => import('./person-card-overlay').then((module) => module.PersonCardOverlay),
  { ssr: false },
);

export interface Person {
  id: string;
  username: string;
  isProfilePublic: boolean;
}

interface PersonTriggerProps {
  person: Person;
  isDecorative?: boolean;
  className?: string;
  children: ReactNode;
}

export function PersonTrigger({
  person,
  isDecorative = false,
  className,
  children,
}: PersonTriggerProps) {
  const { dict } = useTranslation();
  const { media, viewerId, isDesktop } = useReviewsActions();
  const queryClient = useQueryClient();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardId = useId();
  const { isOpen, enter, leave, set } = useHoverIntent();
  const hasOpened = useMountedOnceOpened(isOpen);

  if (!person.isProfilePublic || person.id === viewerId) {
    return <span className={className}>{children}</span>;
  }

  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || !isDesktop) return;
    void queryClient.prefetchQuery(personCardQuery(person.id, media.mediaItemId, viewerId));
    enter();
  };
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && isDesktop) leave();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    set(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={interpolate(dict.reviews.person.open, { name: person.username })}
        aria-hidden={isDecorative || undefined}
        tabIndex={isDecorative ? -1 : undefined}
        aria-expanded={isDecorative ? undefined : isOpen}
        aria-describedby={isOpen && isDesktop ? cardId : undefined}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onBlur={() => {
          if (isDesktop) leave();
        }}
        onKeyDown={onKeyDown}
        onClick={() => set(true)}
        className={cn(
          'cursor-pointer text-start outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          className,
        )}
      >
        {children}
      </button>
      {hasOpened ? (
        <PersonCardOverlay
          id={cardId}
          isOpen={isOpen}
          person={person}
          triggerRef={triggerRef}
          isDesktop={isDesktop}
          onHoverChange={(isHovered) => (isHovered ? set(true) : leave())}
          onClose={() => set(false)}
        />
      ) : null}
    </>
  );
}
