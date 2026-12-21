'use client';

import { useId, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { cn } from '@ratingo/web-core/lib';
import { interpolate, useTranslation } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { useHoverIntent } from '@/widgets/media-reviews/lib/use-hover-intent';
import { useMountedOnceOpened } from '@/widgets/media-reviews/lib/use-mounted-once-opened';
import { useReviewsActions } from '../reviews-context';

const PersonCardOverlay = dynamic(
  () => import('./person-card-overlay').then((module) => module.PersonCardOverlay),
  { ssr: false },
);

const HOVER_MEDIA_QUERY = '(hover: hover) and (pointer: fine)';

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
  const { viewerId } = useReviewsActions();
  const opensOnHover = useMediaQuery(HOVER_MEDIA_QUERY);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardId = useId();
  const { isOpen, enter, leave, set } = useHoverIntent();
  const hasOpened = useMountedOnceOpened(isOpen);

  if (!person.isProfilePublic || person.id === viewerId) {
    return <span className={className}>{children}</span>;
  }

  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && opensOnHover) enter();
  };
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && opensOnHover) leave();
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
        aria-describedby={isOpen && opensOnHover ? cardId : undefined}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onBlur={() => {
          if (opensOnHover) leave();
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
          opensOnHover={opensOnHover}
          onHoverChange={(isHovered) => (isHovered ? set(true) : leave())}
          onClose={() => set(false)}
        />
      ) : null}
    </>
  );
}
