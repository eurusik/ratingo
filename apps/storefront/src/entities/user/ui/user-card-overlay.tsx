'use client';

import type { RefObject } from 'react';
import { Popover } from 'react-aria-components';
import { Sheet } from '@/shared/ui';
import type { UserCardOwner } from '../model/user-card-owner';
import { UserCard } from './user-card';

interface UserCardOverlayProps {
  id: string;
  isOpen: boolean;
  person: UserCardOwner;
  mediaItemId?: string;
  triggerRef: RefObject<HTMLElement | null>;
  opensOnHover: boolean;
  onHoverChange: (isHovered: boolean) => void;
  onClose: () => void;
}

export function UserCardOverlay({
  id,
  isOpen,
  person,
  mediaItemId,
  triggerRef,
  opensOnHover,
  onHoverChange,
  onClose,
}: UserCardOverlayProps) {
  const changeOpen = (next: boolean) => {
    if (!next) onClose();
  };

  if (!opensOnHover) {
    return (
      <Sheet isOpen={isOpen} onOpenChange={changeOpen} title={person.username} isHeaderless>
        <div className="overflow-hidden rounded-3xl bg-overlay">
          <UserCard userId={person.id} mediaItemId={mediaItemId} />
        </div>
      </Sheet>
    );
  }
  return (
    <Popover
      isOpen={isOpen}
      isNonModal
      triggerRef={triggerRef}
      onOpenChange={changeOpen}
      placement="bottom start"
      offset={6}
      className="popover w-80 overflow-hidden rounded-[20px] p-0"
    >
      <div
        id={id}
        onPointerEnter={() => onHoverChange(true)}
        onPointerLeave={() => onHoverChange(false)}
      >
        <UserCard userId={person.id} mediaItemId={mediaItemId} onActionStart={onClose} />
      </div>
    </Popover>
  );
}
