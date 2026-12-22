'use client';

import type { RefObject } from 'react';
import { Popover } from 'react-aria-components';
import { Sheet } from '@/shared/ui';
import { PersonCard } from './person-card';
import type { Person } from './person-trigger';

interface PersonCardOverlayProps {
  id: string;
  isOpen: boolean;
  person: Person;
  triggerRef: RefObject<HTMLButtonElement | null>;
  opensOnHover: boolean;
  onHoverChange: (isHovered: boolean) => void;
  onClose: () => void;
}

export function PersonCardOverlay({
  id,
  isOpen,
  person,
  triggerRef,
  opensOnHover,
  onHoverChange,
  onClose,
}: PersonCardOverlayProps) {
  const changeOpen = (next: boolean) => {
    if (!next) onClose();
  };

  if (!opensOnHover) {
    return (
      <Sheet isOpen={isOpen} onOpenChange={changeOpen} title={person.username} isHeaderless>
        <div className="overflow-hidden rounded-3xl bg-overlay">
          <PersonCard userId={person.id} />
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
        <PersonCard userId={person.id} />
      </div>
    </Popover>
  );
}
