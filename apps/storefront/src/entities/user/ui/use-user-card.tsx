'use client';

import { useId, useRef, type PointerEvent } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@ratingo/web-core/auth';
import { useMediaQuery, useMountedOnceOpened } from '@/shared/lib';
import { useHoverIntent } from '../lib/use-hover-intent';
import type { UserCardOwner } from '../model/user-card-owner';

const UserCardOverlay = dynamic(
  () => import('./user-card-overlay').then((module) => module.UserCardOverlay),
  { ssr: false },
);

const HOVER_MEDIA_QUERY = '(hover: hover) and (pointer: fine)';

export function useUserCard<Anchor extends HTMLElement>(
  person: UserCardOwner | null,
  mediaItemId?: string,
) {
  const { user: viewer } = useAuth();
  const opensOnHover = useMediaQuery(HOVER_MEDIA_QUERY);
  const anchorRef = useRef<Anchor>(null);
  const id = useId();
  const { isOpen, enter, leave, set } = useHoverIntent();
  const hasOpened = useMountedOnceOpened(isOpen);
  const owner = person?.isProfilePublic && person.id !== viewer?.id ? person : null;

  const onMouse = (change: () => void) => (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && owner && opensOnHover) change();
  };

  return {
    id,
    hasCard: owner !== null,
    isOpen,
    opensOnHover,
    set,
    leave,
    hoverProps: {
      ref: anchorRef,
      onPointerEnter: onMouse(enter),
      onPointerLeave: onMouse(leave),
    },
    overlay:
      owner && hasOpened ? (
        <UserCardOverlay
          id={id}
          isOpen={isOpen}
          person={owner}
          mediaItemId={mediaItemId}
          triggerRef={anchorRef}
          opensOnHover={opensOnHover}
          onHoverChange={(isHovered) => (isHovered ? set(true) : leave())}
          onClose={() => set(false)}
        />
      ) : null,
  };
}
