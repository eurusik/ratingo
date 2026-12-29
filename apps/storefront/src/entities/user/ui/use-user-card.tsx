'use client';

import { useEffect, useId, useRef, type PointerEvent } from 'react';
import { useAuth } from '@ratingo/web-core/auth';
import {
  createPreloadedComponent,
  preloadWhenIdle,
  useMediaQuery,
  useMountedOnceOpened,
} from '@/shared/lib';
import { useHoverIntent } from '../lib/use-hover-intent';
import type { UserCardOwner } from '../model/user-card-owner';

const UserCardOverlay = createPreloadedComponent(() =>
  import('./user-card-overlay').then((module) => module.UserCardOverlay),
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
  const hasCard = owner !== null;

  useEffect(() => (hasCard ? preloadWhenIdle(UserCardOverlay.preload) : undefined), [hasCard]);

  const onMouse = (change: () => void) => (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && owner && opensOnHover) change();
  };

  return {
    id,
    hasCard,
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
